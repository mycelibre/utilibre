# MicroStudio on Utilibre

The release builds the pinned upstream revision with the reviewed dependency,
account, project access and preview changes in `upstream.patch`. The app and
gateway share a network namespace. The app binds to loopback inside that
namespace. The gateway publishes port 3251 at `127.0.0.1` for local checks
and at `10.10.1.43` for the Caddy edge. The firewall admits that private
listener from `10.10.1.3` on the LAN and allows outbound connections from the
container network to the transactional SMTP relay only.

`prepare.sh` builds the image. Install and start
`utilibre-microstudio-firewall.service` before starting the Compose project.
It loads `egress.nft` from `/etc/utilibre/microstudio-egress.nft`. The app
needs a dedicated `/var/lib/utilibre-microstudio` directory owned by UID and
GID 1000 with mode 0700. This directory holds user and project records. Keep
the directory private when taking or restoring snapshots.

The public editor and game runtime require both hostnames in
`Caddyfile.microstudio`. The runtime host serves an opaque browser sandbox
that blocks access to shared site cookies and permits asset and WebSocket
requests to its own host. It accepts only GET and HEAD. The editor sends
verification and recovery mail through the existing relay with mandatory,
verified STARTTLS. MicroStudio expires guest accounts after 15 days of
inactivity and checks for expiry daily.

On the Caddy host, replace the reserved editor route with the combined block,
preserve the existing TLS policy and upstream Host, and validate the complete
configuration before reloading. Keep the two hosts outside any policy that
injects scripts into HTML or forbids the editor from framing the runtime.
Avoid recording request paths that carry account tokens or private game links.
Verify both public HTTPS endpoints and a browser project run before adding the
app to the catalogue.
