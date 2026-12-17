# Keyoxide publication rehearsal, 16 December 2026

**Private evaluation remains disabled.** The [recipe](../../deployment/keyoxide/README.md)
has no public binding. This follow-up to the [first rehearsal](keyoxide-2026-12-16.md)
used local fixtures. There were no live profile or provider requests.

## Upstream and scope

The [upstream README](https://codeberg.org/keyoxide/keyoxide-web/src/commit/3f51dc5c8cd53af0a3f123856620fad3c02c07fb/README.md)
identifies this client as powering keyoxide.org. The project’s
[self-hosting guide](https://docs.keyoxide.org/guides/self-hosting/)
describes Node and Docker and explains why some checks require a proxy.
We have no independent usage counts. The newest
[tag returned by Codeberg](https://codeberg.org/api/v1/repos/keyoxide/keyoxide-web/tags?limit=2)
was 5.1.0, dated 3 December 2024. Main has since received
[a discovery-profile change](https://codeberg.org/keyoxide/keyoxide-web/commit/b95841126b2644352ea1027cc87c82eae14d1a7a)
and [an npm configuration change](https://codeberg.org/keyoxide/keyoxide-web/commit/dfb7bca4fe5838663fbf7c4b25b29bad7682e832)
in October and November 2026. Neither is included in this pinned release.

The supported question is whether a public OpenPGP fingerprint matches
the key returned by keys.openpgp.org and appears in a linked GitHub
Gist. The check cannot establish a person’s legal identity. A failure
or skipped claim is inconclusive. Keep the general proxy disabled.

The [gateway](../../deployment/keyoxide/nginx.conf) accepts only a fixed
Gist URL pattern, then sends its identifier to the internal app. The
[adapter](../../deployment/keyoxide/limited-providers.patch) accepts
at most 256 KiB within eight seconds and returns only complete
`proof.md` and `openpgp.md` contents to the browser. The app can reach
only the private network in Compose. The gateway still needs a separate
outbound policy. The size cap limits accepted bodies, and additional
bytes may already be in flight.

## Offline evidence

The input stage verified the pinned archive, npm lock and both Linux
amd64 image manifests, configs and layers by digest. The offline build
and tests used a disposable, unprivileged workspace with loopback only
and no container socket. The pinned Alpine executables and shared
libraries were extracted from the base image layers. The [Compose
file](../../deployment/keyoxide/compose.yaml) rendered with a disabled
daemon endpoint.

| Rehearsal input or output | SHA-256 |
| --- | --- |
| Node 24.22.3 amd64 image manifest | `d8d97e479cdc64f052f81f129362168717c59783ade8dcc1abd22e1cca8dbd7c` |
| nginx 1.30.5 amd64 image manifest | `4483b2e4c12fe77211e051cd0546ee79770d5174535c961b04ac918ebb75b469` |
| Provider patch | `38c8484abfd19e14e78b729e7797537070c2fbddb4643ca099a8763f00696c8e` |
| Server bundle | `e65e3df3c5f558f50f610085787301bdb9483b984fb0d177e75b03aa37681bc2` |
| Source archive | `a2bb25a44b2f17ef6485827ada57f8eaa7e14cdc115fa4cbea8a00227c54ba77` |
| Runtime and source checksum list | `7e445dd7491069fe17db3a4532b7425730f9b10c1f7ceccb2af61e19f74c5f27` |

- All 56 candidate checksums matched. The [HTTP tests](../../deployment/keyoxide/test.py)
  passed the public key and mismatch cases, filtered unrelated fields and
  truncated files, rejected a valid 262,145-byte Gist body and enforced
  the rate limit. Direct public access to the adapter paths returned 404.
- [Chromium](../../deployment/keyoxide/browser.cjs) passed both 390 and
  1280 pixel workflows. Each checked matching and mismatched Gists, the
  skipped DNS claim and the QR code. There were no external browser
  requests or content policy violations. The source archive matched
  the prepared tree. All 66,734,340 downloaded bytes matched its digest.
- A separate run used read-only roots assembled from the selected
  binaries, libraries, accounts, CA bundle and prepared files. The app
  ran as UID 1000 and nginx as UID 101 with an 8 MiB nginx work area.
  Both Compose health commands passed against the local search form,
  as did a source HEAD request. This exercised the actual nginx config
  with local hosts entries. Docker DNS, live TLS and container resource
  enforcement remain unverified.

The initial private package inherited mode 0600 for nginx.conf.
Replaying Docker COPY file ownership on a read-only root made nginx
fail to start as UID 101 with permission denied. Setting the copy to
0644 and repackaging the unchanged compiled app fixed startup. Both
health checks passed again. The source test now checks the copied
file modes. The build reported deprecated npm dependencies and large
webpack assets. Node warned about punycode.

## Isolated OCI containers

The two candidate images used the Linux amd64 base layers above,
the reviewed Dockerfile settings and a single added layer per image.
Debian umoci 0.6.0 assembled each image offline. Each OCI archive
contains one tag, `candidate`. The table identifies the tested build.
Independent byte reproduction has not been demonstrated.

| Candidate | OCI manifest digest | SHA-256 of OCI archive |
| --- | --- | --- |
| App | `5d2da5717dca91d076f3c58cde0fe264a22e0bc168efc96a327c31868690329c` | `e8838a76b1362da4f9cb657999138c1dd2a7a6bcb1a5d35f25c0bae5cfccfb6f` |
| Gateway | `3223921c0326e56cf4c4e89979882aaf182c2ef672a93afe08910de884ee2773` | `5297c3756b548a8460a72ffab70d4670e1389cb8f6ee3ed2d666053f5d5bba57` |

Both archives passed manifest, layer and config digest checks. Standalone
runc 1.5.3 ran the corresponding unpacked images together under a
subordinate user namespace. Both roots were read-only, with no added
capabilities or host sockets. A disposable loopback network connected
the app, gateway and fixture. The gateway used the [test-only
substitutions](../../deployment/keyoxide/README.md#isolated-container-acceptance).
Both Compose health commands passed inside their respective containers.
The `--attached` test passed the application workflow, provider limits
and full source download against this pair. Neither image was installed
in a production runtime.

A first rehearsal with Node as PID 1 required a forced stop after a
ten-second wait. The private Compose profile now enables init for the
app. With the runtime’s static docker-init as PID 1, SIGTERM stopped
both containers within ten seconds. nginx exited with status 0 and
the app with status 143. This checks process termination only. We did
not test draining a pending request.

The private handoff consists of both OCI archives, the matching source
tarball and its candidate checksum list. On an authorized isolated
worker, check the hashes above before importing the `candidate` tags.
Confirm the installed config IDs against the app
`83862c50b3021abdd32913e84c0f08bd8a6ee53b2dc00b02d6170d4e74220167`
and gateway
`ba79f9cc394bbbbb3ea9dcd7d86af955abc381cc411d792bbe9a78b0ebcb7229`.
Do not substitute a registry tag. Keep the fixture overrides out of
the published image and any live configuration.

## Source distribution review

There were 877 dependency entries in the lock, 870 installed paths with
matching versions and seven omitted optional packages for other
platforms. The installed `valid-url@1.0.9` had no license metadata and
included an MIT grant in LICENSE. Among all installed packages, 51
lacked a top-level filename beginning with LICENSE, LICENCE, COPYING or
NOTICE. At least three of those packages have grant language in their
READMEs. Treat that list as a review queue. License files alone cannot
establish redistribution rights. Check the shipped build tools and
native binaries as well as runtime and browser dependency notices.

To repeat the inventory on the prepared candidate in the offline worker,
run this from `$OUT/app`. The output contains only lockfile paths and
package metadata.

```sh
python3 -IB - <<'PY'
from pathlib import Path
import json
lock = json.loads(Path("package-lock.json").read_text())["packages"]
installed = omitted = review = 0
for path, item in sorted(lock.items()):
    if not path:
        continue
    root = Path(path)
    manifest = root / "package.json"
    if not manifest.is_file():
        assert item.get("optional"), path
        omitted += 1
        continue
    data = json.loads(manifest.read_text())
    assert data["version"] == item["version"], path
    installed += 1
    prefixes = ("license", "licence", "copying", "notice")
    if not any(f.name.lower().startswith(prefixes) for f in root.iterdir()):
        review += 1
        print("Review notices", path, data.get("license", data.get("licenses")))
    if not (data.get("license") or data.get("licenses")):
        print("Review declaration", path)
print(dict(installed=installed, omitted=omitted, review=review))
PY
```

## Remaining release decisions

1. Review the dated release against the current upstream code, exact
   dependency set, corresponding source and redistribution obligations.
   Approve and retain matching image IDs, source archive and checksums.
2. On a separate evaluation worker, verify real Docker networking, DNS,
   resource ceilings and host outbound controls. Restrict outbound HTTPS
   to keys.openpgp.org and api.github.com, with an approved resolver
   and aggregate traffic budget. The gateway’s own rules enforce paths.
3. For an explicitly authorized interoperability trial, select an
   operator-owned public key containing exactly one supported Gist claim.
   Budget one key request and one Gist request, no retries. Confirm the
   result, disclosure, provider TLS and source digest. Avoid sending any
   additional identifiers. The routine health checks require no lookups.
4. Only after approval, arrange a separate edge-only binding, HTTPS
   origin settings, portal disclosures, source offer, maintenance coverage
   and rollback following the [publication checklist](../../deployment/keyoxide/README.md#publication-and-remaining-gates).

### Supplemental notice candidate

The retained source archive is unchanged. For the 51 installed entries with
no standalone notice, five READMEs contain grant text and 24 members of
xmpp.js share the ISC notice in @xmpp/jid. The remaining 22 releases were
checked against their exact npm version documents and all 22 SHA-512
integrity values matched the original lock. The
[reviewed inventory](../../deployment/keyoxide/notice-evidence.json)
records package names, versions, original license declarations, source
credits and evidence paths. It includes a component credit for chokidar
and the Unicode terms for the generated tr46 mapping table. Author and
repository credits make no claims about copyright ownership.

The [offline checker](../../scripts/keyoxide-notices.py) validates the exact
archive, lock, inventory and standard MIT and Apache texts. From a non-root
isolated Linux worker with Python 3.13, use a fresh OUT under the task's
disk scratch and a read-only copy of the original archive. Allow 1 GiB
of temporary space. Write REPORT outside the input tree.

```sh
python3 -IB scripts/tests/keyoxide-notices.test.py
timeout 90 python3 -IB scripts/keyoxide-notices.py "$ARCHIVE" --stage "$OUT" >"$REPORT"
```

All 24,019 existing archive entries retained their order, names, modes,
owners, timestamps, link targets and file contents. The only addition is
`source/SUPPLEMENTAL-NOTICES.txt`. Two independent staging runs produced
identical gzip bytes with SHA-256
`59ea9cfa6183b62c921f3dfdd17ea2473429d4ceec0f92ad3b22def7208a70c5`.
The original archive has SHA-256
`a2bb25a44b2f17ef6485827ada57f8eaa7e14cdc115fa4cbea8a00227c54ba77`.

There are zero unmatched **package notice entries** in this candidate.
A local filename or package declaration alone cannot establish that the
distribution includes every required third-party attribution, particularly
for native and bundled components.

## Gateway rehearsal with supplemental notices

The original gateway is preserved. An offline candidate added a single
layer to its ten verified layers. The only replacement file was
`/srv/utilibre-source.tar.gz`, mode 0644. The runtime configuration and the
application image were unchanged. The retained gateway archive is
`gateway-reviewed.oci.tar` under the operator's `closeout-20261216` evidence
directory. Verify both identities before reusing it.

| Object | SHA-256 |
| --- | --- |
| Gateway OCI archive | `481729035752ca10b043039ac3727adf1d8dcdfad59633f08ede0468c8572113` |
| Gateway manifest | `421ed6fec7d866abaf29201eb5b3473a15ae12f6211c3a86edadabb78738b45d` |
| Application manifest | `5d2da5717dca91d076f3c58cde0fe264a22e0bc168efc96a327c31868690329c` |

The unpacked images ran as unprivileged processes on isolated loopback.
Only the fixture gateway configuration routed the two provider paths to a
local responder. The review copy of the test checked the pinned archive,
its 24,020 entries and the bytes served to Chromium at 390 and 1280 pixels.
Key matching, mismatch handling, Gist results, skipped claims, QR display
and rate limiting passed. Node emitted a `punycode` deprecation warning.
Retain the original integration files inside the source archive.

No public key was sent to an upstream provider. The Docker network, resource
limits, live provider behavior, rights review and release approval above
remain open. Never deploy the fixture configuration.
