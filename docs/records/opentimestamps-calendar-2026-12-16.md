# OpenTimestamps calendar rehearsal, 16 December 2026

**Decision.** Keep the browser tool independent of calendar operations.
The [OpenTimestamps website](https://opentimestamps.org/) identifies Alice,
Bob, Finney and Catallaxy as its free default calendars. The
[Members procedure](https://github.com/opentimestamps/opentimestamps.org/blob/master/MEMBERS.md)
accepts a pull request describing actual proof creation or verification,
with a live link, logo and site entry. The calendar daemon's
[instructions](https://github.com/opentimestamps/opentimestamps-server/tree/1e955ea3b036453bf795505d923f2643f773810c)
explain how to opt into a new server. I found no equivalent application
process guaranteeing default status. A Members listing, a calendar URL and
selection by client software are three separate decisions.

This rehearsal ran in a disposable local sandbox. No public listener, DNS
change, real coins, client default change or calendar listing request.
`calendar.utilibre.org` already serves Calino and Radicale, as documented in
[the monitoring inventory](../../deployment/community/external-kuma/targets.json).
Keep that address intact. A future calendar would need a separate stable URI.

## What ran

| Input | Tested identity |
| --- | --- |
| [Bitcoin Core](https://bitcoincore.org/en/releases/32.1/) | Linux x86_64 32.1, MIT. Archive SHA-256 `61545c17c3120fb7412f896d248b11993af04ec8817aad3649c55b2afb044963`. Checked [SHA256SUMS](https://bitcoincore.org/bin/bitcoin-core-32.1/SHA256SUMS) and [signature](https://bitcoincore.org/bin/bitcoin-core-32.1/SHA256SUMS.asc) against the [achow101 builder key](https://github.com/bitcoin-core/guix.sigs/blob/main/builder-keys/achow101.gpg) with sqv. One matching signer, no separate identity verification. |
| [Calendar daemon](https://github.com/opentimestamps/opentimestamps-server/tree/1e955ea3b036453bf795505d923f2643f773810c) | Unmodified Git revision `1e955ea3b036453bf795505d923f2643f773810c`, LGPL-3.0-or-later. GitHub codeload tarball SHA-256 `8e8b1d8d62cb87167ff6c7337a89bd0a3a0ee638ae4802d32e6da42f0111d0d7`. The reported 0.7.1 version alone is ambiguous. The tag uses a different database binding. |
| [Client](https://pypi.org/project/opentimestamps-client/0.8.0/) | Python client 0.8.0, LGPL-3.0-or-later, wheel SHA-256 `dff3e7a0a6c22ce9ef841a51edc9251580c0c829aee4581c43107f4e428a8154`. Its Python OpenTimestamps library was 0.5.0. |
| Sandbox | Debian 13, Python 3.13.18, bubblewrap 0.12.0. Read-only binaries and source, unprivileged user, private PID and network namespaces with loopback only, empty home on disk, no host service sockets, a 205-second timeout per run. |

Use separate Python environments. Both used python-bitcoinlib 0.12.2 and
pycryptodomex 3.24.2. The daemon used opentimestamps 0.4.5, plyvel 1.5.1
with LevelDB 1.23, pystache 0.6.8, requests 2.34.2 and qrcode 6.1.
Two differences from [the daemon requirements](https://github.com/opentimestamps/opentimestamps-server/blob/1e955ea3b036453bf795505d923f2643f773810c/requirements.txt)
were Debian simplejson 3.20.1 in place of 3.16.0 and Pillow 13.0.0 for QR
images without the old `image` wrapper. This establishes compatibility for
the exercised paths only. Review and lock the complete environment before
considering any public build.

## Results

- The new regtest chain had zero peers and networking disabled. A 33-byte
  fictional file produced a 152-byte pending receipt. Its calendar request
  contained a 32-byte randomized commitment. An instrumented client run
  captured binary protocol fixtures for tests. The later lookup used a
  44-byte commitment encoded in the URL. The two reply bodies were 68 and
  147 bytes. Treat these sizes as fixture observations, never protocol limits.
- One transaction entered block 102. The unmodified client verified the
  upgraded 300-byte receipt against the isolated node. A one-byte change
  failed with "File does not match original!".
- With the daemon stopped, a cold archive of the calendar directory restored
  into a fresh path. A fresh copy of the pending receipt upgraded to exactly
  the original completed bytes and verified using the same node. This covered
  calendar state only. It did not rehearse node, wallet or whole-VM recovery.
- The transaction status marker disappeared after the configured ten-block
  window. The status marker can precede availability of a completed proof.
  Treat pending replies as pending. The client also refuses to overwrite an
  existing `.ots.bak`. Keep every attempt's files separate.
- The repeat with `-q` left the daemon's file and console logs empty during
  this successful synthetic journey. The [aggregator](https://github.com/opentimestamps/opentimestamps-server/blob/1e955ea3b036453bf795505d923f2643f773810c/otsserver/calendar.py)
  records digest counts and commitments at INFO. The [request handler](https://github.com/opentimestamps/opentimestamps-server/blob/1e955ea3b036453bf795505d923f2643f773810c/otsserver/rpc.py)
  can log addresses and paths in DEBUG. A public deployment needs separate
  error-path and proxy privacy tests, including browser CORS.

## Rehearsal recipe

Run only in an empty, disposable Linux sandbox as described above, with
`bitcoind`, `bitcoin-cli`, the daemon's `otsd` and the client's `ots` on
PATH. Stage all dependencies before disconnecting. Use a fresh, writable
disk directory as HOME with no host accounts, wallets or configuration
mounted. The following Bash procedure runs only against regtest. The proof
format itself lacks a network identifier. Never mix these files with mainnet
evidence. The sandbox supervisor must enforce the timeout and remove its
entire disposable filesystem on exit.

```bash
set -euo pipefail
umask 077
test "$(id -u)" -ne 0
test "$(ip -o link | wc -l)" -eq 1
ip link show lo >/dev/null
cd "$HOME"
mkdir .bitcoin .otsd
mkdir .otsd/calendar
url=http://127.0.0.1:14788
cli() { bitcoin-cli -datadir="$HOME/.bitcoin" -regtest "$@"; }
proof() { ots --btc-regtest --no-cache --no-default-whitelist -l "$url" "$@"; }
cleanup() {
  if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; fi
  cli stop >/dev/null 2>&1 || true
  wait || true
}
trap cleanup EXIT
bitcoind -regtest -datadir="$HOME/.bitcoin" -server=1 -daemonwait \
  -connect=0 -listen=0 -dnsseed=0 -discover=0 -networkactive=0 \
  -dbcache=64 -par=1 -maxconnections=0 -fallbackfee=0.0001
cli -rpcwait -rpcwaittimeout=15 getblockchaininfo |
  python3 -c 'import json,sys; assert json.load(sys.stdin)["chain"] == "regtest"'
cli getnetworkinfo |
  python3 -c 'import json,sys; j=json.load(sys.stdin); assert not j["networkactive"] and not j["connections"]'
cli createwallet pilot >/dev/null
cli -rpcwallet=pilot -generate 101 >/dev/null
echo "$url" > .otsd/calendar/uri
cli -rpcwallet=pilot getnewaddress > .otsd/calendar/donation_addr
head -c 32 /dev/urandom > .otsd/calendar/hmac-key
start_calendar() {
  otsd -q --btc-regtest --btc-wallet pilot --rpc-address 127.0.0.1 \
    --btc-min-tx-interval 10 --btc-max-fee 0.0001 --max-mined-tx-age-blocks 10 &
  pid=$!
  for _ in {1..15}; do
    curl -fs --max-time 1 -o /dev/null "$url/" && return 0
    sleep 1
  done
  return 1
}
complete_receipt() {
  for _ in {1..35}; do
    if proof upgrade sample.txt.ots; then
      proof verify sample.txt.ots
      return 0
    fi
    sleep 1
  done
  return 1
}
start_calendar
printf 'Utilibre synthetic regtest only.\n' > sample.txt
proof stamp -m 1 -c "$url" sample.txt
proof info sample.txt.ots | grep PendingAttestation
cp sample.txt.ots sample.pending
for _ in {1..32}; do
  count=$(cli getmempoolinfo | python3 -c 'import json,sys; print(json.load(sys.stdin)["size"])')
  if [[ "$count" = 1 ]]; then break; fi
  sleep 1
done
test "$count" = 1
cli -rpcwallet=pilot -generate 8 >/dev/null
complete_receipt
mv sample.txt original
printf 'Utilibre synthetic regtest only!\n' > sample.txt
if proof verify sample.txt.ots >negative.log 2>&1; then exit 1; fi
grep -F 'File does not match original' negative.log
mv original sample.txt
kill "$pid"
wait "$pid" || true
unset pid
tar -cf calendar.tar .otsd/calendar
mv .otsd/calendar .otsd/before
tar -xf calendar.tar
start_calendar
mv sample.txt.ots completed
mv sample.txt.ots.bak first-backup
cp sample.pending sample.txt.ots
complete_receipt
cmp completed sample.txt.ots
```

## Before any mainnet decision

1. Use a dedicated VM for isolation from the public tools. The daemon supports
   a pruned Bitcoin node and requires an exclusive funded wallet for live
   timestamping. Budget for initial synchronization, chain state, growing
   journal and proof database, and protected off-host recovery. The short
   test chain gives no mainnet sizing, latency or throughput estimate.
2. Obtain explicit budget approval. One synthetic transaction measured
   153 virtual bytes at 1 sat/vB for 153 valueless regtest satoshis. Estimate
   live costs from actual transaction sizes, fee rates, batching and
   replacements. The [daemon options](https://github.com/opentimestamps/opentimestamps-server/blob/1e955ea3b036453bf795505d923f2643f773810c/otsd)
   include a per-transaction limit. Enforce a separate total spending budget
   and a low-balance procedure. Never carry the accelerated lab settings
   into production.
3. Keep Core RPC and the wallet private. Serve the calendar through HTTPS
   with no visitor logging. Verify CORS and load limits. Prove that pending
   receipts remain upgradable after a documented restore. Monitor actual
   confirmation progress as well as availability.
4. Only after a stable, funded service exists, separately consider asking the
   project about its default calendar criteria. Hosting a verifier requires
   none of these operational commitments.
