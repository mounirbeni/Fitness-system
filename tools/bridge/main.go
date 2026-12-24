// MBNFit bridge: a small program for a PC of the gym, for ZKTeco terminals that cannot reach MBNFit themselves.
//   - Terminals with ADMS but no HTTPS send to this PC (port 8081), which passes it on over HTTPS.
//   - Terminals without ADMS are found on the local network and read on their port 4370.
//
// Build (Windows): see README.md in this folder.
package main

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	defaultServer = "https://mbnfit.vercel.app"
	batchSize     = 100
	stampLayout   = "2006-01-02 15:04:05"
)

var (
	serialRe = regexp.MustCompile(`^[\w-]{4,40}$`)
	pinRe    = regexp.MustCompile(`^\d{1,9}$`)
	client   = &http.Client{Timeout: 45 * time.Second}

	server = defaultServer
	folder = "."
	keys   = map[string]uint32{} // addresses written in the settings file, with their comm key

	mu    sync.Mutex
	state = map[string]string{} // serial -> time of the last entry accepted by MBNFit
	said  = map[string]string{} // last message per terminal, so that it is not repeated
)

func say(id, format string, args ...any) {
	m := fmt.Sprintf(format, args...)
	mu.Lock()
	same := said[id] == m
	said[id] = m
	mu.Unlock()
	if !same {
		log.Print(m)
	}
}

/* ---------- Terminals with ADMS ---------- */

func relay(w http.ResponseWriter, r *http.Request) {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	ip := net.ParseIP(host)
	serial := strings.TrimSpace(r.URL.Query().Get("SN"))
	if ip == nil || !(ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast()) || !serialRe.MatchString(serial) {
		http.Error(w, "ERROR", http.StatusForbidden)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		http.Error(w, "ERROR", http.StatusRequestEntityTooLarge)
		return
	}
	req, err := http.NewRequest(r.Method, server+r.URL.EscapedPath()+"?"+r.URL.RawQuery, bytes.NewReader(body))
	if err != nil {
		http.Error(w, "ERROR", http.StatusBadRequest)
		return
	}
	req.Header.Set("Content-Type", "text/plain")
	status, answer, err := do(req)
	if err != nil {
		say(serial, "%s : MBNFit est injoignable, l'appareil réessaiera.", serial)
		http.Error(w, "ERROR", http.StatusBadGateway)
		return
	}
	report(serial, status)
	w.Header().Set("Content-Type", "text/plain")
	w.Header().Set("Content-Length", strconv.Itoa(len(answer)))
	w.WriteHeader(status)
	_, _ = w.Write(answer)
}

func do(req *http.Request) (int, []byte, error) {
	res, err := client.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	return res.StatusCode, b, err
}

func report(serial string, status int) {
	switch {
	case status == http.StatusOK:
		say(serial, "%s : relié à MBNFit.", serial)
	case status == http.StatusForbidden:
		say(serial, "%s : inconnu de MBNFit. Ajoutez cet appareil avec ce numéro de série (page « Visage & empreinte »).", serial)
	default:
		say(serial, "%s : MBNFit a répondu %d, nouvel essai plus tard.", serial, status)
	}
}

/* ---------- Terminals read on port 4370 ---------- */

func push(serial string, records []record) error {
	mu.Lock()
	last, known := state[serial]
	mu.Unlock()
	since := time.Now().Add(-24 * time.Hour).Format(stampLayout)
	if known {
		since = last
	}
	limit := time.Now().Add(26 * time.Hour).Format(stampLayout)
	sort.SliceStable(records, func(i, j int) bool { return records[i].at.Before(records[j].at) })
	var lines []string
	stamp := ""
	flush := func() error {
		if len(lines) == 0 {
			return nil
		}
		status, _, err := post(serial, strings.Join(lines, "\n")+"\n")
		if err != nil {
			return err
		}
		report(serial, status)
		if status != http.StatusOK {
			return fmt.Errorf("MBNFit : %d", status)
		}
		log.Printf("%s : %d passage(s) envoyé(s).", serial, len(lines))
		lines = nil
		mu.Lock()
		state[serial] = stamp
		b, _ := json.Marshal(state)
		mu.Unlock()
		return os.WriteFile(filepath.Join(folder, "mbnfit-bridge.json"), b, 0o600)
	}
	for _, r := range records {
		at := r.at.Format(stampLayout)
		// The last entry sent goes again (MBNFit ignores repeats): two may share the same second.
		if at < since || at > limit {
			continue
		}
		lines = append(lines, fmt.Sprintf("%s\t%s\t0\t%d", r.pin, at, r.verify))
		stamp = at
		if len(lines) == batchSize {
			if err := flush(); err != nil {
				return err
			}
		}
	}
	return flush()
}

func post(serial, body string) (int, []byte, error) {
	req, err := http.NewRequest("POST", server+"/iclock/cdata?SN="+serial+"&table=ATTLOG", strings.NewReader(body))
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "text/plain")
	return do(req)
}

// visit reads what is new. count is the number of records already handled (-1: none yet).
func visit(ip string, tcp bool, count int, hello bool) (int, error) {
	t, err := dial(ip, tcp, keys[ip])
	if err != nil {
		return count, err
	}
	defer t.close()
	serial, err := t.serial()
	if err != nil {
		return count, err
	}
	if hello {
		// Shows the terminal as connected in MBNFit, and tells whether it has been added there.
		if req, err := http.NewRequest("GET", server+"/iclock/getrequest?SN="+serial, nil); err == nil {
			if status, _, err := do(req); err == nil {
				report(serial, status)
			}
		}
	}
	users, records, err := t.sizes()
	if err != nil || records == count {
		return count, err
	}
	list, err := t.attendance(users, records)
	if err != nil {
		return count, err
	}
	if err := push(serial, list); err != nil {
		return count, err
	}
	return records, nil
}

func follow(ip string, tcp bool, done func()) {
	defer done()
	log.Printf("Appareil trouvé : %s", ip)
	count, failures := -1, 0
	for i := 0; ; i++ {
		n, err := visit(ip, tcp, count, i%20 == 0)
		count = n
		switch {
		case errors.Is(err, errKey):
			say(ip, "%s : cet appareil a un mot de passe de communication (Comm Key). Écrivez dans mbnfit-bridge.txt : %s MOTDEPASSE, puis relancez.", ip, ip)
		case err != nil:
			say(ip, "%s : %v", ip, err)
		default:
			say(ip, "%s : lecture en cours.", ip)
		}
		if err == nil {
			failures = 0
		} else if failures++; failures == 20 {
			return // Found again by the next search if it comes back.
		}
		time.Sleep(15 * time.Second)
	}
}

func localNetworks() (ips []net.IP) {
	addrs, _ := net.InterfaceAddrs()
	for _, a := range addrs {
		if n, ok := a.(*net.IPNet); ok {
			if ip := n.IP.To4(); ip != nil && ip.IsPrivate() {
				ips = append(ips, ip)
			}
		}
	}
	return ips
}

// search looks for terminals on the local networks (the 254 addresses around this PC) and in the settings file.
func search() map[string]bool {
	targets := map[string]bool{}
	for ip := range keys {
		targets[ip] = true
	}
	for _, own := range localNetworks() {
		for i := 1; i < 255; i++ {
			if ip := net.IPv4(own[0], own[1], own[2], byte(i)); !ip.Equal(own) {
				targets[ip.String()] = true
			}
		}
	}
	found := map[string]bool{} // address -> speaks TCP
	var wg sync.WaitGroup
	var lock sync.Mutex
	slots := make(chan struct{}, 64)
	for ip := range targets {
		wg.Add(1)
		slots <- struct{}{}
		go func(ip string) {
			defer func() { <-slots; wg.Done() }()
			if c, err := net.DialTimeout("tcp", net.JoinHostPort(ip, "4370"), 1200*time.Millisecond); err == nil {
				c.Close()
				lock.Lock()
				found[ip] = true
				lock.Unlock()
				return
			}
			// Older terminals only answer over UDP.
			c, err := net.Dial("udp", net.JoinHostPort(ip, "4370"))
			if err != nil {
				return
			}
			defer c.Close()
			_, _ = c.Write(packet(cmdConnect, 0, 0xfffe, nil))
			_ = c.SetReadDeadline(time.Now().Add(1200 * time.Millisecond))
			b := make([]byte, 1024)
			n, err := c.Read(b)
			if err != nil || n < 8 {
				return
			}
			if cmd := binary.LittleEndian.Uint16(b); cmd != cmdAckOK && cmd != cmdAckUnauth {
				return
			}
			_, _ = c.Write(packet(cmdExit, binary.LittleEndian.Uint16(b[4:]), binary.LittleEndian.Uint16(b[6:]), nil))
			lock.Lock()
			found[ip] = false
			lock.Unlock()
		}(ip)
	}
	wg.Wait()
	return found
}

func readSettings() {
	f, err := os.Open(filepath.Join(folder, "mbnfit-bridge.txt"))
	if err != nil {
		return
	}
	defer f.Close()
	for s := bufio.NewScanner(f); s.Scan(); {
		p := strings.Fields(s.Text())
		if len(p) == 0 || net.ParseIP(p[0]) == nil {
			continue
		}
		var key uint64
		if len(p) > 1 {
			key, _ = strconv.ParseUint(p[1], 10, 32)
		}
		keys[p[0]] = uint32(key)
	}
}

func main() {
	log.SetFlags(log.Ltime)
	if exe, err := os.Executable(); err == nil {
		folder = filepath.Dir(exe)
	}
	if v := os.Getenv("MBNFIT_SERVER"); v != "" {
		server = strings.TrimRight(v, "/")
	}
	readSettings()
	if b, err := os.ReadFile(filepath.Join(folder, "mbnfit-bridge.json")); err == nil {
		_ = json.Unmarshal(b, &state)
	}

	fmt.Println("MBNFit - liaison des appareils ZKTeco. Laissez cette fenêtre ouverte.")
	for _, ip := range localNetworks() {
		fmt.Printf("Appareil avec ADMS : adresse du serveur %s, port 8081, sans HTTPS.\n", ip)
	}
	fmt.Println("Appareil sans ADMS : rien à régler, il est cherché sur le réseau.")
	fmt.Println("Pare-feu Windows : si une fenêtre s'affiche, cochez réseaux privés et publics, puis « Autoriser l'accès ».")
	fmt.Println("Sinon, les messages des appareils avec ADMS n'arrivent pas.")

	mux := http.NewServeMux()
	mux.HandleFunc("/iclock/", relay)
	go func() {
		s := &http.Server{Addr: ":8081", Handler: mux, ReadHeaderTimeout: 15 * time.Second, ReadTimeout: 60 * time.Second}
		log.Printf("Port 8081 indisponible : %v. Le programme est peut-être déjà ouvert.", s.ListenAndServe())
	}()

	active := map[string]bool{}
	var lock sync.Mutex
	for {
		for ip, tcp := range search() {
			lock.Lock()
			if !active[ip] {
				active[ip] = true
				go follow(ip, tcp, func() { lock.Lock(); delete(active, ip); lock.Unlock() })
			}
			lock.Unlock()
		}
		time.Sleep(5 * time.Minute)
	}
}
