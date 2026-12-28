package broker

import (
	"context"
	"fmt"
	"net"
	"path/filepath"
	"testing"
	"time"

	mqtt "github.com/eclipse/paho.mqtt.golang"
	"github.com/eclipse/paho.mqtt.golang/packets"
	"sacmanager/internal/config"
	"sacmanager/internal/state"
)

func TestPersistentSessionUnsubscribesRemovedFiltersAndWaitsForGrant(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	endpoint := "tcp://" + listener.Addr().String()
	db, err := state.Open(filepath.Join(t.TempDir(), "manager.db"), `CREATE TABLE mqtt_subscriptions(broker TEXT,client TEXT,topic TEXT,PRIMARY KEY(broker,client,topic))`)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`INSERT INTO mqtt_subscriptions VALUES(?,'test-direct','0/0/+/U')`, endpoint); err != nil {
		t.Fatal(err)
	}
	requested, grant := make(chan struct{}), make(chan struct{})
	result := make(chan error, 1)
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	go func() { result <- serveSubscriptionTest(ctx, listener, requested, grant) }()
	client, err := New(ctx, db, config.MQTT{Broker: endpoint}, "test-direct", map[string]byte{"F0/F0/+/U": 1}, func(mqtt.Client, mqtt.Message) {})
	if err != nil {
		t.Fatal(err)
	}
	defer client.Disconnect(100)
	select {
	case <-requested:
	case err := <-result:
		t.Fatal(err)
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	if !client.IsConnectionOpen() || client.Subscribed() {
		t.Fatal("session must be connected but not ready before SUBACK")
	}
	close(grant)
	for !client.Subscribed() {
		select {
		case err := <-result:
			t.Fatal(err)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-time.After(10 * time.Millisecond):
		}
	}
	var filter string
	if err := db.QueryRow(`SELECT topic FROM mqtt_subscriptions`).Scan(&filter); err != nil || filter != "F0/F0/+/U" {
		t.Fatalf("persisted filter=%q, error=%v", filter, err)
	}
}

func serveSubscriptionTest(ctx context.Context, listener net.Listener, requested chan<- struct{}, grant <-chan struct{}) error {
	conn, err := listener.Accept()
	if err != nil {
		return err
	}
	defer conn.Close()
	if deadline, ok := ctx.Deadline(); ok {
		_ = conn.SetDeadline(deadline)
	}
	packet, err := packets.ReadPacket(conn)
	if err != nil {
		return err
	}
	if connect, ok := packet.(*packets.ConnectPacket); !ok || connect.CleanSession {
		return fmt.Errorf("expected persistent CONNECT, got %T", packet)
	}
	ack := packets.NewControlPacket(packets.Connack).(*packets.ConnackPacket)
	ack.SessionPresent = true
	if err := ack.Write(conn); err != nil {
		return err
	}
	packet, err = packets.ReadPacket(conn)
	if err != nil {
		return err
	}
	unsubscribe, ok := packet.(*packets.UnsubscribePacket)
	if !ok || len(unsubscribe.Topics) != 1 || unsubscribe.Topics[0] != "0/0/+/U" {
		return fmt.Errorf("expected old filter to be removed, got %v", packet)
	}
	removed := packets.NewControlPacket(packets.Unsuback).(*packets.UnsubackPacket)
	removed.MessageID = unsubscribe.MessageID
	if err := removed.Write(conn); err != nil {
		return err
	}
	packet, err = packets.ReadPacket(conn)
	if err != nil {
		return err
	}
	subscribe, ok := packet.(*packets.SubscribePacket)
	if !ok || len(subscribe.Topics) != 1 || subscribe.Topics[0] != "F0/F0/+/U" {
		return fmt.Errorf("expected new filter, got %v", packet)
	}
	close(requested)
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-grant:
	}
	accepted := packets.NewControlPacket(packets.Suback).(*packets.SubackPacket)
	accepted.MessageID, accepted.ReturnCodes = subscribe.MessageID, []byte{1}
	if err := accepted.Write(conn); err != nil {
		return err
	}
	_, err = packets.ReadPacket(conn)
	return err
}

func TestRejectedOrMissingSubscriptionIsNotReady(t *testing.T) {
	const a, b = "+/+/+/U", "AA/+/+/U"
	for _, tc := range []struct {
		name    string
		request byte
		grants  map[string]byte
		ready   bool
	}{
		{"missing", 1, map[string]byte{a: 1}, false},
		{"rejected", 1, map[string]byte{a: 1, b: 128}, false},
		{"reserved", 2, map[string]byte{a: 1, b: 3}, false},
		{"exact", 1, map[string]byte{a: 1, b: 1}, true},
		{"downgrade", 1, map[string]byte{a: 1, b: 0}, true},
		{"upgrade", 0, map[string]byte{a: 1, b: 1}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			err := validateSubscriptions(map[string]byte{a: 1, b: tc.request}, tc.grants)
			if (err == nil) != tc.ready {
				t.Fatalf("grants %v, ready=%v, err=%v", tc.grants, tc.ready, err)
			}
		})
	}
}

func TestSessionRetriesRejectedSubscriptionOnSameConnection(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	op := make(chan error, 1)
	go func() { op <- serveRetryTest(ctx, listener) }()
	client := NewTransient(ctx, config.MQTT{Broker: "tcp://" + listener.Addr().String()}, "test-retry",
		map[string]byte{"+/+/+/U": 0}, func(mqtt.Client, mqtt.Message) {})
	defer client.Disconnect(100)
	for !client.Subscribed() {
		select {
		case err := <-op:
			t.Fatalf("mock broker stopped before subscription was ready: %v", err)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-time.After(10 * time.Millisecond):
		}
	}
}

func TestIngressSampleTracksActiveAndCompletedCallback(t *testing.T) {
	session := &Session{clockStart: time.Now().Add(-time.Second)}
	start := (time.Since(session.clockStart) - 50*time.Millisecond).Nanoseconds() + 1
	session.callbackStart.Store(start)
	running := session.SampleIngress()
	if running.CallbackActive < 50*time.Millisecond || running.CallbackPeak != 0 {
		t.Fatalf("active callback reading: %+v", running)
	}
	session.finishCallback(start)
	completed := session.SampleIngress()
	if completed.CallbackPeak < running.CallbackActive || completed.CallbackActive != 0 {
		t.Fatalf("completed callback reading: %+v", completed)
	}
	if reading := session.SampleIngress(); reading.CallbackPeak != 0 {
		t.Fatalf("callback peak was not reset: %+v", reading)
	}
}

func serveRetryTest(ctx context.Context, listener net.Listener) error {
	conn, err := listener.Accept()
	if err != nil {
		return err
	}
	defer conn.Close()
	if deadline, ok := ctx.Deadline(); ok {
		_ = conn.SetDeadline(deadline)
	}
	packet, err := packets.ReadPacket(conn)
	if err != nil {
		return err
	}
	if _, ok := packet.(*packets.ConnectPacket); !ok {
		return fmt.Errorf("expected MQTT CONNECT, got %T", packet)
	}
	if err := packets.NewControlPacket(packets.Connack).Write(conn); err != nil {
		return err
	}
	for _, qos := range []byte{128, 0} {
		packet, err := packets.ReadPacket(conn)
		if err != nil {
			return err
		}
		subscription, ok := packet.(*packets.SubscribePacket)
		if !ok || len(subscription.Topics) != 1 || subscription.Topics[0] != "+/+/+/U" {
			return fmt.Errorf("expected MQTT subscription request, got %v", packet)
		}
		ack := packets.NewControlPacket(packets.Suback).(*packets.SubackPacket)
		ack.MessageID, ack.ReturnCodes = subscription.MessageID, []byte{qos}
		if err := ack.Write(conn); err != nil {
			return err
		}
	}
	_, err = packets.ReadPacket(conn)
	return err
}
