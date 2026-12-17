// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Prepare one disposable operator-owned log checkpoint, or verify its returned
// cosignature offline. No network access or production private keys required.
package main

import (
	"bytes"
	"crypto/rand"
	"filippo.io/torchwood"
	"fmt"
	"golang.org/x/crypto/ssh"
	"golang.org/x/mod/sumdb/note"
	"golang.org/x/mod/sumdb/tlog"
	"os"
	"strings"
)

func must(err error) {
	if err != nil {
		panic(err)
	}
}
func read(name string) []byte {
	b, err := os.ReadFile(name)
	must(err)
	if len(b) > 8192 {
		panic("oversized input")
	}
	return b
}
func create(name string, data []byte) {
	f, err := os.OpenFile(name, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
	must(err)
	_, err = f.Write(data)
	must(err)
	must(f.Close())
}
func main() {
	if len(os.Args) != 2 {
		panic("expected prepare or verify")
	}
	pub, _, opts, rest, err := ssh.ParseAuthorizedKey(read("witness.pub"))
	must(err)
	if len(opts) != 0 || len(rest) != 0 || pub.Type() != ssh.KeyAlgoED25519 {
		panic("expected a single public key")
	}
	w, err := torchwood.NewCosignatureVerifierFromKey("utilibre.org/witness", pub.(ssh.CryptoPublicKey).CryptoPublicKey())
	must(err)
	if w.String() != strings.TrimSpace(string(read("witness.vkey"))) {
		panic("vkey mismatch")
	}
	const origin = "utilibre.org/witness/staging-20261216"
	expected := fmt.Sprintf("%s\n1\n%s\n", origin, tlog.RecordHash([]byte("Utilibre public staging rehearsal")))
	switch os.Args[1] {
	case "prepare":
		secret, vkey, err := note.GenerateKey(rand.Reader, origin)
		must(err)
		signer, err := note.NewSigner(secret)
		must(err)
		signed, err := note.Sign(&note.Note{Text: expected}, signer)
		must(err)
		create("test.list", []byte("logs/v0\nvkey "+vkey+"\nqpd 6\ncontact admin@utilibre.org\n"))
		create("test.request", append([]byte("old 0\n\n"), signed...))
		fmt.Println("Prepared public fixture. No private material persisted.")
	case "verify":
		fields := strings.Fields(string(read("test.list")))
		if len(fields) != 7 || fields[1] != "vkey" {
			panic("invalid list")
		}
		log, err := note.NewVerifier(fields[2])
		must(err)
		signed, ok := bytes.CutPrefix(read("test.request"), []byte("old 0\n\n"))
		if !ok || log.Name() != origin {
			panic("wrong log")
		}
		n, err := note.Open(append(signed, read("test.response")...), note.VerifierList(log, w))
		must(err)
		if n.Text != expected || len(n.Sigs) != 2 || len(n.UnverifiedSigs) != 0 ||
			n.Sigs[0].Name != origin || n.Sigs[1].Name != w.Name() {
			panic("unexpected signatures")
		}
		fmt.Println("Verified the synthetic log checkpoint and witness cosignature")
	default:
		panic("unknown mode")
	}
}
