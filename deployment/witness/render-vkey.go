// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Convert one public SSH Ed25519 key into the Witness Network's vkey using
// Torchwood. Accept no filesystem path, private material or arbitrary name.
package main

import (
	"bytes"
	"fmt"
	"io"
	"os"

	"filippo.io/torchwood"
	"golang.org/x/crypto/ssh"
)

func main() {
	raw, err := io.ReadAll(io.LimitReader(os.Stdin, 4097))
	if err != nil || len(raw) > 4096 || !bytes.HasPrefix(raw, []byte("ssh-ed25519 ")) || bytes.Contains(bytes.TrimSpace(raw), []byte("\n")) {
		fmt.Fprintln(os.Stderr, "Expected one OpenSSH Ed25519 public key on stdin")
		os.Exit(2)
	}
	pub, _, opts, rest, err := ssh.ParseAuthorizedKey(raw)
	if err != nil || len(rest) != 0 || len(opts) != 0 || pub.Type() != ssh.KeyAlgoED25519 {
		fmt.Fprintln(os.Stderr, "Invalid Ed25519 public key")
		os.Exit(2)
	}
	verifier, err := torchwood.NewCosignatureVerifierFromKey("utilibre.org/witness", pub.(ssh.CryptoPublicKey).CryptoPublicKey())
	if err != nil {
		fmt.Fprintln(os.Stderr, "Cannot encode witness key")
		os.Exit(1)
	}
	fmt.Println(verifier.String())
}
