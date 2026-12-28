package broker

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"net"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	mqtt "github.com/eclipse/paho.mqtt.golang"
	"sacmanager/internal/config"
	"sacmanager/internal/protocol"
)

type Session struct {
	failed  atomic.Bool
	initial chan error
	mqtt.Client
	generation       atomic.Uint64
	ready            atomic.Uint64
	transportBytes   atomic.Uint64
	publishRead      atomic.Uint64
	publishCallbacks atomic.Uint64
	clockStart       time.Time
	callbackStart    atomic.Int64
	callbackPeak     atomic.Int64
}

type IngressStats struct {
	TransportBytes uint64
	Publishes      uint64
	Callbacks      uint64
	CallbackPeak   time.Duration
	CallbackActive time.Duration
}

// SampleIngress takes the peak completed callback duration since the previous
// sample and measures the elapsed time of a callback still in progress.
func (s *Session) SampleIngress() IngressStats {
	result := IngressStats{
		TransportBytes: s.transportBytes.Load(), Publishes: s.publishRead.Load(),
		Callbacks: s.publishCallbacks.Load(), CallbackPeak: time.Duration(s.callbackPeak.Swap(0)),
	}
	if start := s.callbackStart.Load(); start != 0 {
		result.CallbackActive = max(0, time.Since(s.clockStart)-time.Duration(start)+1)
	}
	return result
}

func (s *Session) finishCallback(start int64) {
	elapsed := time.Since(s.clockStart).Nanoseconds() - start + 1
	for peak := s.callbackPeak.Load(); elapsed > peak; peak = s.callbackPeak.Load() {
		if s.callbackPeak.CompareAndSwap(peak, elapsed) {
			break
		}
	}
	s.callbackStart.Store(0)
}

func (s *Session) Subscribed() bool {
	ready := s.ready.Load()
	return ready != 0 && s.IsConnectionOpen() && ready == s.generation.Load()
}

func (s *Session) Phase() string {
	if s.Subscribed() {
		return "subscribed"
	}
	if s.failed.Load() {
		return "failed"
	}
	return "connecting"
}
func (s *Session) report(err error) {
	s.failed.Store(err != nil)
	select {
	case s.initial <- err:
	default:
	}
}
func (s *Session) WaitReady() error {
	select {
	case err := <-s.initial:
		if err == nil && !s.Subscribed() {
			return errors.New("MQTT 连接已断开")
		}
		return err
	case <-time.After(12 * time.Second):
		return errors.New("MQTT 连接或订阅超时")
	}
}
func connectionFailure(err error) error {
	reason := strings.ToLower(err.Error())
	if strings.Contains(reason, "authoriz") || strings.Contains(reason, "username") || strings.Contains(reason, "password") {
		return errors.New("MQTT 认证失败，请检查用户名和密码")
	}
	return errors.New("MQTT 连接失败，请检查地址、网络和 TLS 设置")
}

func New(ctx context.Context, db *sql.DB, cfg config.MQTT, id string, subscriptions map[string]byte, handler mqtt.MessageHandler) (*Session, error) {
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS mqtt_subscriptions(broker TEXT,client TEXT,topic TEXT,PRIMARY KEY(broker,client,topic))`); err != nil {
		return nil, err
	}
	return connect(ctx, cfg, id, subscriptions, handler, func(ctx context.Context, client mqtt.Client) error {
		return reconcile(ctx, db, client, cfg.Broker, id, subscriptions)
	}, false), nil
}

func NewTransient(ctx context.Context, cfg config.MQTT, id string, subscriptions map[string]byte, handler mqtt.MessageHandler) *Session {
	return connect(ctx, cfg, id, subscriptions, handler, func(ctx context.Context, client mqtt.Client) error {
		return subscribe(ctx, client, subscriptions)
	}, true)
}

func connect(ctx context.Context, cfg config.MQTT, id string, subscriptions map[string]byte, handler mqtt.MessageHandler, setSubscriptions func(context.Context, mqtt.Client) error, cleanSession bool) *Session {
	session := &Session{clockStart: time.Now(), initial: make(chan error, 1)}

	var reconcileMu sync.Mutex
	opts := mqtt.NewClientOptions().AddBroker(cfg.Broker).SetClientID(id).SetProtocolVersion(4)
	opts.SetConnectTimeout(5 * time.Second)
	opts.SetConnectionNotificationHandler(func(_ mqtt.Client, n mqtt.ConnectionNotification) {
		if failure, ok := n.(mqtt.ConnectionNotificationFailed); ok && failure.Reason != nil {
			session.report(connectionFailure(failure.Reason))
		}
	})
	opts.SetCustomOpenConnectionFn(func(uri *url.URL, options mqtt.ClientOptions) (net.Conn, error) {
		return openLimitedConnection(uri, options, func() { session.publishRead.Add(1) },
			func(bytes int) { session.transportBytes.Add(uint64(bytes)) })
	})
	// A fixed subscriber ID lets the broker redeliver outstanding QoS 1 data.
	// The collector acknowledges valid messages after the SAC write is issued
	// (the page cache is flushed at most liveSyncInterval later).
	opts.SetUsername(cfg.Username).SetPassword(cfg.Password).SetCleanSession(cleanSession).SetAutoAckDisabled(true)
	// Blocking submissions must not spawn an unbounded goroutine per MQTT message.
	opts.SetOrderMatters(true)
	cfg = cfg.WithDefaults()
	retry := time.Duration(cfg.ReconnectSeconds) * time.Second
	opts.SetAutoReconnect(true).SetConnectRetry(true).SetConnectRetryInterval(retry).SetMaxReconnectInterval(retry)
	opts.SetKeepAlive(time.Duration(cfg.KeepAliveSeconds) * time.Second).SetPingTimeout(2 * time.Minute)
	opts.SetWriteTimeout(10 * time.Second)
	opts.SetDefaultPublishHandler(func(client mqtt.Client, message mqtt.Message) {
		start := time.Since(session.clockStart).Nanoseconds() + 1
		session.callbackStart.Store(start)
		defer session.finishCallback(start)
		session.publishCallbacks.Add(1)
		for filter := range subscriptions {
			if protocol.MatchesMQTTTopic(filter, message.Topic()) {
				handler(client, message)
				return
			}
		}
		if message.Qos() > 0 {
			message.Ack()
		}
	})
	opts.SetReconnectingHandler(func(_ mqtt.Client, _ *mqtt.ClientOptions) {
		session.failed.Store(false)
		session.generation.Add(1)
	})
	opts.SetConnectionLostHandler(func(_ mqtt.Client, err error) {
		session.failed.Store(false)
		log.Printf("MQTT disconnected: %v", err)
	})
	opts.SetOnConnectHandler(func(client mqtt.Client) {
		session.failed.Store(false)
		connection := session.generation.Add(1)
		for {
			reconcileMu.Lock()
			if ctx.Err() != nil || connection != session.generation.Load() || !client.IsConnectionOpen() {
				reconcileMu.Unlock()
				return
			}
			err := setSubscriptions(ctx, client)
			if err == nil && connection == session.generation.Load() && client.IsConnectionOpen() {
				session.ready.Store(connection)
				session.report(nil)
				log.Printf("MQTT subscribed as %s", id)
			}
			reconcileMu.Unlock()
			if err == nil || ctx.Err() != nil || connection != session.generation.Load() || !client.IsConnectionOpen() {
				return
			}
			session.report(errors.New("MQTT 订阅失败，请检查主题权限与 QoS"))
			log.Printf("MQTT subscriptions for %s: %v; retrying", id, err)
			select {
			case <-ctx.Done():
				return
			case <-time.After(retry):
			}
		}
	})
	session.Client = mqtt.NewClient(opts)
	session.Connect()
	return session
}

func reconcile(ctx context.Context, db *sql.DB, client mqtt.Client, endpoint, id string, desired map[string]byte) error {
	rows, err := db.QueryContext(ctx, `SELECT topic FROM mqtt_subscriptions WHERE broker=? AND client=?`, endpoint, id)
	if err != nil {
		return err
	}
	var known []string
	for rows.Next() {
		var topic string
		if err := rows.Scan(&topic); err != nil {
			rows.Close()
			return err
		}
		known = append(known, topic)
	}
	if err = errors.Join(rows.Err(), rows.Close()); err != nil {
		return err
	}
	var removed []string
	for _, topic := range known {
		if _, ok := desired[topic]; !ok {
			removed = append(removed, topic)
		}
	}
	if len(removed) > 0 {
		if err := waitToken(ctx, client.Unsubscribe(removed...)); err != nil {
			return err
		}
	}
	// Record the attempted filters before SUBSCRIBE, so a crash cannot lose the inventory.
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, `DELETE FROM mqtt_subscriptions WHERE broker=? AND client=?`, endpoint, id); err != nil {
		return err
	}
	for topic := range desired {
		if _, err := tx.ExecContext(ctx, `INSERT INTO mqtt_subscriptions VALUES(?,?,?)`, endpoint, id, topic); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return subscribe(ctx, client, desired)
}

func subscribe(ctx context.Context, client mqtt.Client, desired map[string]byte) error {
	token := client.SubscribeMultiple(desired, nil)
	if err := waitToken(ctx, token); err != nil {
		return err
	}
	return validateSubscriptions(desired, token.(*mqtt.SubscribeToken).Result())
}

func validateSubscriptions(desired, granted map[string]byte) error {
	for topic, requested := range desired {
		if qos, ok := granted[topic]; !ok || qos > 2 {
			return fmt.Errorf("subscription rejected for %s", topic)
		} else if qos > requested {
			// MQTT allows a broker to grant a lower QoS than requested, but a
			// higher grant is invalid and would change delivery semantics.
			return fmt.Errorf("subscription for %s granted QoS %d above requested %d", topic, qos, requested)
		}
	}
	return nil
}

func waitToken(ctx context.Context, token mqtt.Token) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(10 * time.Second):
		return errors.New("broker acknowledgement timed out")
	case <-token.Done():
		return token.Error()
	}
}

// TestConnection uses a disposable session so the active collector retains
// its client ID, subscriptions and outstanding acknowledgments.
func TestConnection(ctx context.Context, cfg config.MQTT) error {
	opts := mqtt.NewClientOptions().AddBroker(cfg.Broker).SetProtocolVersion(4).
		SetKeepAlive(time.Duration(cfg.WithDefaults().KeepAliveSeconds) * time.Second).
		SetClientID("sac-test-" + rand.Text()[:14]).SetCleanSession(true).
		SetAutoReconnect(false).SetConnectRetry(false).SetConnectTimeout(5 * time.Second).
		SetUsername(cfg.Username).SetPassword(cfg.Password)
	opts.SetCustomOpenConnectionFn(func(uri *url.URL, options mqtt.ClientOptions) (net.Conn, error) {
		return openLimitedConnection(uri, options, func() {}, func(int) {})
	})
	client := mqtt.NewClient(opts)
	token := client.Connect()
	defer client.Disconnect(100)
	if err := waitToken(ctx, token); err != nil {
		reason := connectionFailure(err)
		return reason
	}
	return nil
}
