<!-- SPDX-FileCopyrightText: 2026 Mycelibre contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# ntfy web notice for 23 December 2026

The public portal and the ntfy web client use the same bilingual text and UTC interval.
The browser formats dates with its local time zone. The script makes no requests,
writes no browser storage and sends no notifications.

To build and test from the repository root, use Python 3 and Node 24.

```sh
python3 -B deployment/community/ntfy-notice/test_notice.py
python3 -B deployment/community/ntfy-notice/package.py > ntfy-notice.py
sha256sum ntfy-notice.py
```

Transfer the generated file to the Caddy host and verify its checksum independently.
Review the script, then run `sudo python3 ntfy-notice.py --apply`. For an imported
site, include `--site-file /path/to/the/site`. The installer expects the main
configuration at `/etc/caddy/Caddyfile` and a systemd unit named `caddy`.
It saves a private backup under `/root`, validates the configuration and reloads
Caddy. A reload can reconnect long-lived streams. It does not restart ntfy.

The override serves only GET and HEAD for the public `/config.js` asset on
`notify.utilibre.org`. It appends the notice to the exact reviewed configuration.
Changes to the upstream configuration abort installation. Leave that configuration
unchanged during the window. After 08:10 UTC the time matcher falls through to the
original proxy. Open clients also remove their notice on a timer.

To remove the inactive block or roll back early, run
`sudo python3 ntfy-notice.py --remove` with the same site file. Once the reload
succeeds, delete the unused public copy in
`/etc/caddy/utilibre-ntfy-20261223/config.js`. The ntfy application and the
external monitor require no installation.
