// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Run from the pinned Torchwood module in an isolated loopback namespace.
// Uses upstream note and Torchwood APIs, disposable keys and synthetic logs.
package main

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"filippo.io/torchwood"
	"golang.org/x/crypto/ssh"
	"golang.org/x/mod/sumdb/note"
	"golang.org/x/mod/sumdb/tlog"
)

func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func TestOfflineStaging(t *testing.T) {
	const origins, requests = 4096, 120
	const name = "witness.example.org/test"
	const addr = "127.0.0.1:7380"
	interfaces, err := net.Interfaces()
	check(t, err)
	tmp, err := filepath.EvalSymlinks(os.TempDir())
	check(t, err)
	bin := os.Getenv("WITNESS_BIN")
	if os.Geteuid() == 0 || len(interfaces) != 1 || interfaces[0].Name != "lo" ||
		interfaces[0].Flags&net.FlagUp == 0 || !strings.HasPrefix(tmp, "/var/tmp/codex/") || !filepath.IsAbs(bin) {
		t.Fatal("need unprivileged user, loopback-only namespace, disk scratch and WITNESS_BIN")
	}
	dir := t.TempDir()
	cmd := func(tool string, args ...string) *exec.Cmd {
		c := exec.CommandContext(t.Context(), filepath.Join(bin, tool), args...)
		c.Dir = dir
		c.Env = []string{"GOMAXPROCS=1"}
		c.SysProcAttr = &syscall.SysProcAttr{Pdeathsig: syscall.SIGKILL}
		return c
	}
	// No material from a configured signer, SSH agent, log or bastion.
	key := func(file string) (ed25519.PublicKey, string) {
		pub, priv, err := ed25519.GenerateKey(rand.Reader)
		check(t, err)
		encoded, err := x509.MarshalPKCS8PrivateKey(priv)
		check(t, err)
		check(t, os.WriteFile(filepath.Join(dir, file), pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: encoded}), 0600))
		k, err := ssh.NewPublicKey(pub)
		check(t, err)
		return pub, ssh.FingerprintSHA256(k)
	}
	pub, id := key("test.pem")
	verifier, err := torchwood.NewCosignatureVerifierFromKey(name, pub)
	check(t, err)
	// Render the public key for the documented operator name using the adapter.
	published, err := torchwood.NewCosignatureVerifierFromKey("utilibre.org/witness", pub)
	check(t, err)
	sshPub, err := ssh.NewPublicKey(pub)
	check(t, err)
	render := cmd("render-vkey")
	render.Stdin = bytes.NewReader(ssh.MarshalAuthorizedKey(sshPub))
	output, err := render.Output()
	check(t, err)
	if string(output) != published.String()+"\n" {
		t.Fatal("unexpected vkey")
	}
	for _, bad := range []string{"invalid", "ssh-ed25519 invalid", strings.Repeat(string(ssh.MarshalAuthorizedKey(sshPub)), 2)} {
		c := cmd("render-vkey")
		c.Stdin = strings.NewReader(bad)
		if c.Run() == nil {
			t.Fatal("accepted invalid public key input")
		}
	}
	var list strings.Builder
	list.WriteString("logs/v0\n")
	var inputs [][]byte
	for i := range origins {
		origin := fmt.Sprintf("logs.example.org/%04d", i)
		sk, vk, err := note.GenerateKey(rand.Reader, origin)
		check(t, err)
		fmt.Fprintf(&list, "vkey %s\nqpd 24\ncontact test@example.org\n", vk)
		if i >= requests {
			continue
		}
		signer, err := note.NewSigner(sk)
		check(t, err)
		data, err := note.Sign(&note.Note{Text: fmt.Sprintf("%s\n1\n%s\n", origin, tlog.RecordHash([]byte(origin)))}, signer)
		check(t, err)
		inputs = append(inputs, data)
	}
	check(t, os.WriteFile(filepath.Join(dir, "logs"), []byte(list.String()), 0600))
	check(t, cmd("witnessctl", "pull-logs", "-db", "trial.db", "-source", "logs").Run())
	start := func(c *exec.Cmd) func() {
		check(t, c.Start())
		t.Cleanup(func() {
			if c.ProcessState == nil {
				c.Process.Kill()
				c.Wait()
			}
		})
		return func() {
			check(t, c.Process.Signal(os.Interrupt))
			timer := time.AfterFunc(7*time.Second, func() { c.Process.Kill() })
			defer timer.Stop()
			check(t, c.Wait())
		}
	}
	wait := func(network, address string) {
		for range 120 {
			conn, err := net.DialTimeout(network, address, 100*time.Millisecond)
			if err == nil {
				conn.Close()
				return
			}
			time.Sleep(25 * time.Millisecond)
		}
		t.Fatal("fixture listener did not start")
	}
	stopAgent := start(cmd("liteagent", "-listen", "keys.sock", "-key-file", "test.pem"))
	wait("unix", filepath.Join(dir, "keys.sock"))
	client := http.Client{Timeout: 2 * time.Second, Transport: &http.Transport{}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	launch := func() func() {
		stop := start(cmd("litewitness", "-name", name, "-db", "trial.db", "-ssh-agent", "keys.sock", "-key", id, "-obscurity", "-listen", addr))
		wait("tcp", addr)
		return func() { client.CloseIdleConnections(); stop() }
	}
	target := "http://" + addr
	if path := os.Getenv("WITNESS_EDGE"); path != "" {
		block, err := os.ReadFile(path)
		check(t, err)
		const site = "witness.utilibre.org {"
		if strings.Count(string(block), site) != 1 {
			t.Fatal("expected exactly one Witness site")
		}
		const edge = "127.0.0.1:17381"
		target = "http://" + edge
		config := "{\n admin off\n auto_https off\n}\n" + strings.Replace(string(block), site, target+" {", 1)
		check(t, os.WriteFile(filepath.Join(dir, "Caddyfile"), []byte(config), 0600))
		proxy := exec.CommandContext(t.Context(), "caddy", "run", "--config", "Caddyfile", "--adapter", "caddyfile")
		proxy.Dir = dir
		proxy.Env = []string{"HOME=" + dir, "TMPDIR=" + dir, "WITNESS_PRIVATE_IPV4=127.0.0.1"}
		proxy.SysProcAttr = &syscall.SysProcAttr{Pdeathsig: syscall.SIGKILL}
		stopProxy := start(proxy)
		defer stopProxy()
		wait("tcp", edge)
		// With the origin still down, a request sent upstream would fail with 502.
		for _, route := range [][2]string{{"GET", "/"}, {"GET", "/add-checkpoint"}, {"POST", "/other"}, {"POST", "/add-checkpoint/"}} {
			req, err := http.NewRequest(route[0], target+route[1], nil)
			check(t, err)
			res, err := client.Do(req)
			check(t, err)
			res.Body.Close()
			if res.StatusCode != 404 {
				t.Fatalf("unexpected status for %v: %d", route, res.StatusCode)
			}
		}
		t.Log("using the isolated Caddy edge")
	}
	post := func(data []byte, want int) {
		t.Helper()
		res, err := client.Post(target+"/add-checkpoint", "text/plain", io.MultiReader(strings.NewReader("old 0\n\n"), bytes.NewReader(data)))
		check(t, err)
		defer res.Body.Close()
		body, err := io.ReadAll(io.LimitReader(res.Body, 4096))
		check(t, err)
		if res.StatusCode != want {
			t.Fatalf("expected %d, got %d", want, res.StatusCode)
		}
		if want == 200 {
			opened, err := note.Open(append(bytes.Clone(data), body...), note.VerifierList(verifier))
			check(t, err)
			if len(opened.Sigs) != 1 || opened.Sigs[0].Name != name {
				t.Fatal("missing cosignature")
			}
		} else if want == 409 && (string(body) != "1\n" || res.Header.Get("Content-Type") != "text/x.tlog.size") {
			t.Fatal("lost the prior checkpoint")
		}
	}
	stop := launch()
	post(bytes.Replace(inputs[0], []byte("\n1\n"), []byte("\n2\n"), 1), 403)
	begin := time.Now()
	for i, data := range inputs {
		time.Sleep(time.Until(begin.Add(time.Duration(i) * time.Second / 12)))
		post(data, 200)
	}
	elapsed := time.Since(begin)
	stop()
	if elapsed > 12*time.Second {
		t.Fatal("below 10 requests/second")
	}
	// After reopening, every accepted log must reject a stale previous size.
	stop = launch()
	for _, data := range inputs {
		post(data, 409)
	}
	stop()
	stopAgent()
	entries, err := cmd("witnessctl", "list-logs", "-db", "trial.db").Output()
	check(t, err)
	rows := bytes.Split(bytes.TrimSpace(entries), []byte("\n"))
	if len(rows) != origins {
		t.Fatal("wrong origin count")
	}
	for i, row := range rows {
		var r struct {
			Origin string
			Size   int
		}
		check(t, json.Unmarshal(row, &r))
		if r.Origin != fmt.Sprintf("logs.example.org/%04d", i) || (i < requests && r.Size != 1) || (i >= requests && r.Size != 0) {
			t.Fatalf("unexpected state at row %d", i)
		}
	}
	t.Logf("%d origins, %d verified responses in %v, %d stale updates rejected after restart", origins, requests, elapsed, requests)
}
