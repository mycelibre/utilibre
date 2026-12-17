#!/bin/bash
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# Extends the offline packaging pattern in gothub-20261216/package-trial.sh.
set -euo pipefail
export LC_ALL=C
unset TAR_OPTIONS
umask 022
# Use only the three reviewed private OCI layouts and disposable APK trial roots.
# No image pull, push, registry login or live engine access.
[[ $# == 4 && $EUID != 0 && ! -S /var/run/docker.sock ]]
app=$1
created=2026-12-17T14:00:00Z
history="Utilibre $app offline package trial"
layout=$(realpath -e -- "$2")
root=$(realpath -e -- "$3")
dest=$(realpath -m -- "$4")
[[ "$dest" == /var/tmp/codex/* && ! -e "$dest" && ! -L "$4" ]]
[[ -d "$root" && -d "$layout" && $(df -k --output=avail "$(dirname "$dest")"|tail -1) -gt 2097152 ]]
case "$app" in
  opengist-account-cleanup)
    app=opengist
    created=2026-12-17T18:00:00Z
    history="Utilibre opengist 1.16.0 account cleanup trial"
    parent=bb04543edfbe1710848b0983679059c0babdab3ba4c8a1f9cc02b0726b86e914
    pin=d82b4c2375c24adda8f46099462a19037dff4d65c6d4604d9cd5dd22dfc2c267
    expected=5ba99661b5026d653da393eaa51f33a7b457eb0e3a53d7d7ee7f1882a44f1767
    ;;
  opengist)
    parent=bb04543edfbe1710848b0983679059c0babdab3ba4c8a1f9cc02b0726b86e914
    pin=de6f7c8009ae65431c60daff0e64d51ce751c35ad3834901c673946bbaef46ee
    expected=b8646df5adfbe3ff11cafea8f030bebff3326ec1ca6928585b0dee33714cf657
    ;;
  gathio)
    parent=94cfd6030463df31f7187c1c69c48928a5bfd37ed0cd706e07600a39d40b4f31
    pin=e21a13077811cb212a362294d5d66cc14fd46bd1e7fdb62238d3444a0bcf1bc3
    expected=1cc4d65eacc54b1ef9a4ad2280d8310ea00161c9cb34d0897bc0fb943086afc2
    ;;
  gothub)
    parent=12e9d3da2dc58d34c757c62908f48803b9e91a82f6b7a975c97874332f20d6a9
    pin=7d5380986f049b30b28fca158f1863a33a1726303bc3d85b16f95558be295300
    expected=6cb2a1270221e2de595aae14322e4b88d3e97192602faa72c07e3b90c0edcfa3
    ;;
 *) exit 2;;
esac
verify_layout() {
python3 -I - "$1" "$2" <<'PY'
import hashlib, json, pathlib, re, sys
layout=pathlib.Path(sys.argv[1])
base=layout/'blobs'/'sha256'
if any(p.is_symlink() for p in layout.rglob('*')):
    sys.exit('Links are not accepted in an OCI layout')
manifest,=json.loads((layout/'index.json').read_bytes())['manifests']
if manifest['digest']!='sha256:'+sys.argv[2] or manifest['annotations']['org.opencontainers.image.ref.name']!='candidate':
    sys.exit('Unexpected image')
def checked(descriptor):
    name=descriptor['digest']
    if not re.fullmatch(r'sha256:[a-f0-9]{64}',name):
        sys.exit('Expected SHA-256 descriptor')
    path=base/name[7:]
    if not path.is_file() or path.stat().st_size!=descriptor['size']:
        sys.exit('Unexpected blob size or type')
    with path.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=path.name:
            sys.exit('Unexpected blob bytes')
    return path
image=json.loads(checked(manifest).read_bytes())
for descriptor in [image['config'], *image['layers']]:
    checked(descriptor)
PY
}
verify_layout "$layout" "$parent"
mkdir -m 700 -- "$dest"
cd "$dest"
files=(bin/busybox usr/bin/ssl_client lib/apk/db/installed lib/apk/db/scripts.tar.gz lib/apk/db/triggers)
if [[ "$app" == opengist ]]; then files+=(app/opengist/opengist); fi
for f in "${files[@]}"; do
 [[ $(realpath -e -- "$root/$f") == "$root/$f" && -f "$root/$f" ]]
done
archive() {
 tar --format=gnu --sort=name --numeric-owner --owner=0 --group=0 --mtime=@0 -cf "$@"
}
archive layer.tar -C "$root" "${files[@]}"
sha256sum layer.tar
[[ $(sha256sum <layer.tar | cut -d' ' -f1) == "$pin" ]]
cp -R -- "$layout" new
timeout 60 umoci raw add-layer --history.created "$created" \
 --history.created_by "$history" --compress gzip --image new:candidate layer.tar
# umoci drops Docker's Healthcheck extension on this OCI parent. Restore the
# entire pinned runtime configuration before collecting unreferenced blobs.
if [[ "$app" == opengist ]]; then
    python3 -I - "$parent" <<'PY'
import hashlib, json, pathlib, sys
layout = pathlib.Path('new')
blobs = layout / 'blobs' / 'sha256'
index = json.loads((layout / 'index.json').read_bytes())

def read(descriptor):
    return json.loads((blobs / descriptor['digest'].removeprefix('sha256:')).read_bytes())

def serialize(data):
    return json.dumps(data, sort_keys=True, separators=(',', ':')).encode()

def save(descriptor, data):
    raw = serialize(data)
    digest = hashlib.sha256(raw).hexdigest()
    with (blobs / digest).open('xb') as f:
        f.write(raw)
    descriptor.update(digest='sha256:' + digest, size=len(raw))

before = json.loads((blobs / sys.argv[1]).read_bytes())
original = read(before['config'])
descriptor, = index['manifests']
after = read(descriptor)
updated = read(after['config'])
if not original['config'].get('Healthcheck') or before['layers'] != after['layers'][:-1]:
    sys.exit('Unexpected parent or layers')
updated['config'] = original['config']
save(after['config'], updated)
save(descriptor, after)
(layout / 'index.json').write_bytes(serialize(index))
print(descriptor['digest'])
PY
fi
timeout 30 umoci gc --layout new
verify_layout new "$expected"
archive candidate.oci.tar -C new blobs index.json oci-layout
sha256sum candidate.oci.tar
