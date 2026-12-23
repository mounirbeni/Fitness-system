package main

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net"
	"strings"
	"time"
)

// The local ZKTeco protocol (port 4370, TCP or UDP). Read-only: nothing is ever written to the terminal.
const (
	cmdConnect    = 1000
	cmdExit       = 1001
	cmdAuth       = 1102
	cmdOption     = 11
	cmdSizes      = 50
	cmdUsers      = 9
	cmdAttlog     = 13
	cmdReadBuffer = 1503
	cmdReadChunk  = 1504
	cmdFreeData   = 1502
	cmdPrepare    = 1500
	cmdData       = 1501
	cmdAckOK      = 2000
	cmdAckUnauth  = 2005
	cmdEvent      = 500

	maxPacket = 1 << 20
	maxData   = 64 << 20
)

var errKey = errors.New("comm key")

type terminal struct {
	conn    net.Conn
	tcp     bool
	session uint16
	reply   uint16
}

type record struct {
	pin    string
	at     time.Time // the terminal's wall-clock time, kept as UTC
	verify byte
}

func checksum(p []byte) uint16 {
	sum := 0
	for i := 0; i+1 < len(p); i += 2 {
		sum += int(binary.LittleEndian.Uint16(p[i:]))
	}
	if len(p)%2 == 1 {
		sum += int(p[len(p)-1])
	}
	for sum > 0xffff {
		sum -= 0xffff
	}
	sum = ^sum
	for sum < 0 {
		sum += 0xffff
	}
	return uint16(sum)
}

func packet(cmd, session, reply uint16, data []byte) []byte {
	b := make([]byte, 8+len(data))
	binary.LittleEndian.PutUint16(b, cmd)
	binary.LittleEndian.PutUint16(b[4:], session)
	binary.LittleEndian.PutUint16(b[6:], reply)
	copy(b[8:], data)
	// The terminals expect the sum of the header as it was before the reply number moves on.
	sum := checksum(b)
	next := int(reply) + 1
	if next >= 0xffff {
		next -= 0xffff
	}
	binary.LittleEndian.PutUint16(b[2:], sum)
	binary.LittleEndian.PutUint16(b[6:], uint16(next))
	return b
}

func (t *terminal) send(cmd uint16, data []byte) error {
	p := packet(cmd, t.session, t.reply, data)
	if t.tcp {
		top := make([]byte, 8, 8+len(p))
		copy(top, "PP\x82\x7d")
		binary.LittleEndian.PutUint32(top[4:], uint32(len(p)))
		p = append(top, p...)
	}
	_ = t.conn.SetDeadline(time.Now().Add(10 * time.Second))
	_, err := t.conn.Write(p)
	return err
}

func (t *terminal) receive() (uint16, []byte, error) {
	for {
		_ = t.conn.SetDeadline(time.Now().Add(10 * time.Second))
		var p []byte
		if t.tcp {
			top := make([]byte, 8)
			if _, err := io.ReadFull(t.conn, top); err != nil {
				return 0, nil, err
			}
			n := binary.LittleEndian.Uint32(top[4:])
			if string(top[:4]) != "PP\x82\x7d" || n < 8 || n > maxPacket {
				return 0, nil, errors.New("réponse illisible")
			}
			p = make([]byte, n)
			if _, err := io.ReadFull(t.conn, p); err != nil {
				return 0, nil, err
			}
		} else {
			p = make([]byte, 65535)
			n, err := t.conn.Read(p)
			if err != nil {
				return 0, nil, err
			}
			if p = p[:n]; n < 8 {
				return 0, nil, errors.New("réponse illisible")
			}
		}
		cmd := binary.LittleEndian.Uint16(p)
		if cmd == cmdEvent {
			continue
		}
		t.reply = binary.LittleEndian.Uint16(p[6:])
		if t.session == 0 {
			t.session = binary.LittleEndian.Uint16(p[4:])
		}
		return cmd, p[8:], nil
	}
}

func (t *terminal) ask(cmd uint16, data []byte) (uint16, []byte, error) {
	if err := t.send(cmd, data); err != nil {
		return 0, nil, err
	}
	return t.receive()
}

func commKey(key uint32, session uint16) []byte {
	var k uint32
	for i := 0; i < 32; i++ {
		k <<= 1
		if key&(1<<i) != 0 {
			k |= 1
		}
	}
	k += uint32(session)
	b := make([]byte, 4)
	binary.LittleEndian.PutUint32(b, k)
	b[0], b[1], b[2], b[3] = b[0]^'Z', b[1]^'K', b[2]^'S', b[3]^'O'
	b[0], b[1], b[2], b[3] = b[2], b[3], b[0], b[1]
	const ticks = 50
	return []byte{b[0] ^ ticks, b[1] ^ ticks, ticks, b[3] ^ ticks}
}

func dial(ip string, tcp bool, key uint32) (*terminal, error) {
	network := "udp"
	if tcp {
		network = "tcp"
	}
	conn, err := net.DialTimeout(network, net.JoinHostPort(ip, "4370"), 3*time.Second)
	if err != nil {
		return nil, err
	}
	t := &terminal{conn: conn, tcp: tcp, reply: 0xfffe}
	cmd, _, err := t.ask(cmdConnect, nil)
	if err == nil && cmd == cmdAckUnauth {
		cmd, _, err = t.ask(cmdAuth, commKey(key, t.session))
		if err == nil && cmd != cmdAckOK {
			err = errKey
		}
	}
	if err == nil && cmd != cmdAckOK {
		err = fmt.Errorf("connexion refusée (%d)", cmd)
	}
	if err != nil {
		conn.Close()
		return nil, err
	}
	return t, nil
}

func (t *terminal) close() {
	_, _, _ = t.ask(cmdExit, nil)
	t.conn.Close()
}

func (t *terminal) serial() (string, error) {
	cmd, data, err := t.ask(cmdOption, []byte("~SerialNumber\x00"))
	if err != nil {
		return "", err
	}
	v := cString(data)
	// "~SerialNumber=ABC123", or the number alone.
	if _, after, ok := strings.Cut(v, "="); ok {
		v = after
	}
	if v = strings.Trim(v, "= "); cmd != cmdAckOK || !serialRe.MatchString(v) {
		return "", errors.New("numéro de série illisible")
	}
	return v, nil
}

// sizes gives the number of users and of attendance records stored in the terminal.
func (t *terminal) sizes() (users, records int, err error) {
	cmd, d, err := t.ask(cmdSizes, nil)
	if err != nil {
		return 0, 0, err
	}
	if (cmd != cmdAckOK && cmd != cmdData) || len(d) < 36 {
		return 0, 0, errors.New("compteurs illisibles")
	}
	return int(int32(binary.LittleEndian.Uint32(d[16:]))), int(int32(binary.LittleEndian.Uint32(d[32:]))), nil
}

// payload completes an answer that is sent as one block or announced and then sent in pieces.
func (t *terminal) payload(cmd uint16, data []byte) ([]byte, error) {
	if cmd == cmdData {
		return data, nil
	}
	if cmd != cmdPrepare || len(data) < 4 {
		return nil, fmt.Errorf("lecture refusée (%d)", cmd)
	}
	size := int(binary.LittleEndian.Uint32(data))
	if size > maxData {
		return nil, errors.New("données trop grandes")
	}
	var out []byte
	for {
		c, d, err := t.receive()
		if err != nil {
			return nil, err
		}
		if c == cmdAckOK {
			break
		}
		if c != cmdData || len(out)+len(d) > size {
			return nil, errors.New("données illisibles")
		}
		out = append(out, d...)
	}
	if len(out) != size {
		return nil, errors.New("données incomplètes")
	}
	return out, nil
}

// table reads a whole table of the terminal and removes its leading length.
func (t *terminal) table(table, fct uint16) ([]byte, error) {
	q := make([]byte, 11)
	q[0] = 1
	binary.LittleEndian.PutUint16(q[1:], table)
	binary.LittleEndian.PutUint32(q[3:], uint32(fct))
	cmd, data, err := t.ask(cmdReadBuffer, q)
	if err != nil {
		return nil, err
	}
	var out []byte
	switch {
	case cmd == cmdData:
		out = data
	case (cmd == cmdAckOK || cmd == cmdPrepare) && len(data) >= 5:
		size := int(binary.LittleEndian.Uint32(data[1:]))
		if size > maxData {
			return nil, errors.New("données trop grandes")
		}
		chunk := 16 * 1024
		if t.tcp {
			chunk = 0xffc0
		}
		for len(out) < size {
			n := min(chunk, size-len(out))
			c := make([]byte, 8)
			binary.LittleEndian.PutUint32(c, uint32(len(out)))
			binary.LittleEndian.PutUint32(c[4:], uint32(n))
			rc, rd, err := t.ask(cmdReadChunk, c)
			if err != nil {
				return nil, err
			}
			part, err := t.payload(rc, rd)
			if err != nil {
				return nil, err
			}
			// Some senders put the size of the piece (8 bytes) before it.
			if len(part) == n+8 && int(binary.LittleEndian.Uint32(part)) == n {
				part = part[8:]
			}
			if len(part) != n {
				return nil, errors.New("données incomplètes")
			}
			out = append(out, part...)
		}
		if _, _, err := t.ask(cmdFreeData, nil); err != nil {
			return nil, err
		}
	default:
		// Older firmware does not know the buffered read: the table is asked for directly.
		var arg []byte
		if fct != 0 {
			arg = []byte{byte(fct)}
		}
		if cmd, data, err = t.ask(table, arg); err != nil {
			return nil, err
		}
		if out, err = t.payload(cmd, data); err != nil {
			return nil, err
		}
	}
	if len(out) < 4 {
		return nil, nil
	}
	total := int(binary.LittleEndian.Uint32(out))
	if out = out[4:]; total > len(out) {
		return nil, errors.New("données incomplètes")
	}
	return out[:total], nil
}

func unpackTime(v uint32) time.Time {
	d := v / 86400
	return time.Date(2000+int(d/372), time.Month(d/31%12+1), int(d%31+1), int(v/3600%24), int(v/60%60), int(v%60), 0, time.UTC)
}

func cString(b []byte) string {
	s, _, _ := strings.Cut(string(b), "\x00")
	return strings.TrimSpace(s)
}

// rowSize finds the layout of a table. A few rows may have been added since they were counted.
func rowSize(total, rows int, sizes ...int) int {
	for _, s := range sizes {
		if rows > 0 && total%s == 0 && total/s >= rows && total/s <= rows+20 {
			return s
		}
	}
	return 0
}

// userIDs links the internal slot of each user to the ID typed on the terminal. Names and codes are not kept.
func (t *terminal) userIDs(users int) (map[uint16]string, error) {
	d, err := t.table(cmdUsers, 5)
	if err != nil {
		return nil, err
	}
	size := rowSize(len(d), users, 28, 72)
	if size == 0 {
		return nil, errors.New("format des utilisateurs inconnu")
	}
	ids := map[uint16]string{}
	for ; len(d) >= size; d = d[size:] {
		id := cString(d[size-24 : size])
		if size == 28 {
			id = fmt.Sprint(binary.LittleEndian.Uint32(d[24:]))
		}
		ids[binary.LittleEndian.Uint16(d)] = id
	}
	return ids, nil
}

func (t *terminal) attendance(users, records int) ([]record, error) {
	if records <= 0 {
		return nil, nil
	}
	d, err := t.table(cmdAttlog, 0)
	if err != nil {
		return nil, err
	}
	size := rowSize(len(d), records, 40, 16, 8)
	var ids map[uint16]string
	switch size {
	case 0:
		return nil, errors.New("format des passages inconnu")
	case 8:
		// Only the slot is stored: without the ID the entry could go to the wrong member.
		if ids, err = t.userIDs(users); err != nil {
			return nil, err
		}
	}
	out := make([]record, 0, len(d)/size)
	for ; len(d) >= size; d = d[size:] {
		var r record
		switch size {
		case 40:
			r = record{cString(d[2:26]), unpackTime(binary.LittleEndian.Uint32(d[27:])), d[26]}
		case 16:
			r = record{fmt.Sprint(binary.LittleEndian.Uint32(d)), unpackTime(binary.LittleEndian.Uint32(d[4:])), d[8]}
		case 8:
			r = record{ids[binary.LittleEndian.Uint16(d)], unpackTime(binary.LittleEndian.Uint32(d[3:])), d[2]}
		}
		if pinRe.MatchString(r.pin) {
			out = append(out, r)
		}
	}
	return out, nil
}
