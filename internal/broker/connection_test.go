package broker

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"testing"
	"testing/iotest"

	"github.com/eclipse/paho.mqtt.golang/packets"
	"sacmanager/internal/protocol"
)

func TestMQTTConnectionReadsPacketsAcrossBoundaries(t *testing.T) {
	for _, size := range []int{0, 1, 127, 128, 16383, 16384, protocol.MaxWavePayload} {
		t.Run(fmt.Sprintf("payload_%d", size), func(t *testing.T) {
			var stream bytes.Buffer
			publish := packets.NewControlPacket(packets.Publish).(*packets.PublishPacket)
			publish.Qos, publish.MessageID = 1, 17
			publish.TopicName = "AA/11/22/U"
			publish.Payload = bytes.Repeat([]byte{0x55}, size)
			for _, packet := range []packets.ControlPacket{packets.NewControlPacket(packets.Pingresp), publish, packets.NewControlPacket(packets.Pingresp)} {
				if err := packet.Write(&stream); err != nil {
					t.Fatal(err)
				}
			}
			wantTransportBytes := stream.Len()
			transportBytes := 0
			transport := mqttTransportReader{Reader: iotest.HalfReader(&stream), onBytes: func(n int) { transportBytes += n }}
			publishes := 0
			conn := &limitedMQTTConn{reader: bufio.NewReaderSize(transport, 16), onPublish: func() { publishes++ }}
			if _, err := packets.ReadPacket(conn); err != nil {
				t.Fatal(err)
			}
			if publishes != 0 {
				t.Fatalf("ping was counted as a publish: %d", publishes)
			}
			packet, err := packets.ReadPacket(conn)
			if err != nil {
				t.Fatal(err)
			}
			received, ok := packet.(*packets.PublishPacket)
			if !ok || received.TopicName != publish.TopicName || received.MessageID != publish.MessageID || !bytes.Equal(received.Payload, publish.Payload) {
				t.Fatal("MQTT publish changed in transit")
			}
			if packet, err := packets.ReadPacket(conn); err != nil {
				t.Fatalf("trailing ping response: %v, %v", packet, err)
			} else if _, ok := packet.(*packets.PingrespPacket); !ok {
				t.Fatalf("trailing packet is %T", packet)
			}
			if publishes != 1 {
				t.Fatalf("publish count = %d, want 1", publishes)
			}
			if transportBytes != wantTransportBytes {
				t.Fatalf("transport bytes read = %d, want %d", transportBytes, wantTransportBytes)
			}
		})
	}
}

func TestMQTTConnectionRejectsOversizeBeforeReadingBody(t *testing.T) {
	length := maxMQTTPacketBody + 1
	header := []byte{0x30, byte(length&127) | 128, byte(length>>7&127) | 128, byte(length >> 14)}
	conn := &limitedMQTTConn{reader: bufio.NewReader(bytes.NewReader(header))}
	if _, err := packets.ReadPacket(conn); !errors.Is(err, errMQTTPacketTooLarge) {
		t.Fatalf("oversize header error=%v, want %v", err, errMQTTPacketTooLarge)
	}
}
