package broker

import (
	"bufio"
	"crypto/tls"
	"errors"
	"io"
	"net"
	"net/url"
	"os"

	mqtt "github.com/eclipse/paho.mqtt.golang"
	"github.com/eclipse/paho.mqtt.golang/packets"
	"golang.org/x/net/proxy"
	"sacmanager/internal/protocol"
)

// Allow any MQTT topic (including its length field) and a QoS packet ID.
const maxMQTTPacketBody = protocol.MaxWavePayload + protocol.MaxMQTTTopicBytes + 2 + 2

// mqttReadBufferBytes is the socket receive buffer. A larger window lets the
// broker's outgoing buffer drain without queueing or dropping QoS 0 messages
// while this process is briefly not reading.
const mqttReadBufferBytes = 4 << 20

type socketBufferSetter interface {
	SetReadBuffer(int) error
}

var errMQTTPacketTooLarge = errors.New("MQTT packet exceeds receive limit")

func openLimitedConnection(uri *url.URL, opts mqtt.ClientOptions, onPublish func(), onBytes func(int)) (net.Conn, error) {
	dialer := opts.Dialer
	if dialer == nil {
		dialer = &net.Dialer{Timeout: opts.ConnectTimeout}
	}
	var conn net.Conn
	var err error
	switch uri.Scheme {
	case "ws", "wss":
		endpoint := *uri
		endpoint.User = nil
		var tlsConfig *tls.Config
		if uri.Scheme == "wss" {
			tlsConfig = opts.TLSConfig
		}
		conn, err = mqtt.NewWebsocket(endpoint.String(), tlsConfig, opts.ConnectTimeout, opts.HTTPHeaders, opts.WebsocketOptions)
	case "mqtt", "tcp":
		conn, err = proxy.FromEnvironmentUsing(dialer).Dial("tcp", uri.Host)
	case "unix":
		address := uri.Host
		if address == "" {
			address = uri.Path
		}
		conn, err = dialer.Dial("unix", address)
	case "ssl", "tls", "mqtts", "mqtt+ssl", "tcps":
		if os.Getenv("all_proxy") == "" {
			conn, err = tls.DialWithDialer(dialer, "tcp", uri.Host, opts.TLSConfig)
		} else {
			conn, err = proxy.FromEnvironmentUsing(dialer).Dial("tcp", uri.Host)
			if err == nil {
				tlsConfig := opts.TLSConfig
				if tlsConfig == nil {
					tlsConfig = &tls.Config{}
				} else {
					tlsConfig = tlsConfig.Clone()
				}
				if tlsConfig.ServerName == "" {
					tlsConfig.ServerName = uri.Hostname()
				}
				conn = tls.Client(conn, tlsConfig)
			}
		}
	default:
		return nil, errors.New("unknown MQTT transport")
	}
	if err != nil {
		return nil, err
	}
	setReadBuffer(conn)
	reader := mqttTransportReader{Reader: conn, onBytes: onBytes}
	return &limitedMQTTConn{Conn: conn, reader: bufio.NewReaderSize(reader, 64*1024), onPublish: onPublish}, nil
}

type mqttTransportReader struct {
	io.Reader
	onBytes func(int)
}

func (r mqttTransportReader) Read(p []byte) (int, error) {
	n, err := r.Reader.Read(p)
	if n > 0 {
		r.onBytes(n)
	}
	return n, err
}

// setReadBuffer enlarges the socket receive window so a briefly busy process
// does not make the broker queue (and drop) QoS 0 messages. TLS connections are
// unwrapped to reach the TCP socket.
func setReadBuffer(conn net.Conn) {
	setter, ok := conn.(socketBufferSetter)
	if !ok {
		if tlsConn, isTLS := conn.(*tls.Conn); isTLS {
			setter, ok = tlsConn.NetConn().(socketBufferSetter)
		}
	}
	if ok {
		_ = setter.SetReadBuffer(mqttReadBufferBytes)
	}
}

// Read the fixed header before exposing it to Paho, which allocates the
// entire body as soon as it decodes the MQTT remaining length.
type limitedMQTTConn struct {
	net.Conn
	reader        *bufio.Reader
	header        [5]byte
	headerPos     int
	headerLen     int
	bodyRemaining int
	readErr       error
	onPublish     func()
}

func (c *limitedMQTTConn) Read(p []byte) (int, error) {
	if len(p) == 0 {
		return 0, nil
	}
	if c.readErr != nil {
		return 0, c.readErr
	}
	if c.headerPos == c.headerLen && c.bodyRemaining == 0 {
		if err := c.readHeader(); err != nil {
			c.readErr = err
			return 0, err
		}
	}
	if c.headerPos < c.headerLen {
		n := copy(p, c.header[c.headerPos:c.headerLen])
		c.headerPos += n
		return n, nil
	}
	n, err := c.reader.Read(p[:min(len(p), c.bodyRemaining)])
	c.bodyRemaining -= n
	if n > 0 && c.bodyRemaining == 0 && c.header[0]>>4 == packets.Publish && c.onPublish != nil {
		c.onPublish()
	}
	return n, err
}

func (c *limitedMQTTConn) readHeader() error {
	if _, err := io.ReadFull(c.reader, c.header[:1]); err != nil {
		return err
	}
	remaining := 0
	for i := 1; i < len(c.header); i++ {
		if _, err := io.ReadFull(c.reader, c.header[i:i+1]); err != nil {
			return err
		}
		digit := c.header[i]
		remaining |= int(digit&127) << (7 * (i - 1))
		if remaining > maxMQTTPacketBody {
			return errMQTTPacketTooLarge
		}
		if digit&128 == 0 {
			c.headerPos, c.headerLen, c.bodyRemaining = 0, i+1, remaining
			return nil
		}
	}
	return errors.New("invalid MQTT packet length")
}
