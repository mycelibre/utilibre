# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Optional, success-only Kuma heartbeat. Never load a signing key."""
import ipaddress
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time


def fresh(properties, now_us):
    fields = dict(line.split("=", 1) for line in properties.splitlines())
    ended = int(fields.get("ExecMainExitTimestampMonotonic", "0"))
    return (fields.get("ActiveState") == "inactive" and fields.get("Result") == "success"
            and fields.get("ExecMainStatus") == "0" and ended > 0
            and 0 <= now_us - ended < 60_000_000)


def send(host, address, token):
    ip = ipaddress.IPv4Address(address)
    if not any(ip in ipaddress.ip_network(net) for net in
               ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
        raise ValueError("Expected a private receiver")
    if (len(host) > 253 or not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host)
            or not re.fullmatch(r"[A-Za-z0-9_-]{16,128}", token)):
        raise ValueError("Invalid receiver settings")
    # Keep the token out of argv, the journal, redirects and environment.
    result = subprocess.run([
        "/usr/bin/curl", "--disable", "--silent", "--fail", "--noproxy", "*",
        "--proto", "=https", "--resolve", f"{host}:443:{ip}", "--max-filesize", "1024",
        "--connect-timeout", "4", "--max-time", "10", "--write-out", "\\n%{http_code}",
        "--config", "-",
    ], input=f'url = "https://{host}/api/push/{token}?status=up"\n',
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env={}, text=True, timeout=12)
    body, _, code = result.stdout.rpartition("\n")
    return (result.returncode == 0 and code == "200"
            and json.loads(body).get("ok") is True)


def main(host, ip):
    check = subprocess.run([
        "/usr/bin/systemctl", "show", "utilibre-witness-health.service",
        "--property=ActiveState,Result,ExecMainStatus,ExecMainExitTimestampMonotonic",
    ], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, timeout=4, check=True)
    if not fresh(check.stdout, time.monotonic_ns() // 1000):
        return False
    with (Path(os.environ["CREDENTIALS_DIRECTORY"]) / "push-token").open("r", encoding="ascii") as f:
        token = f.read(130).removesuffix("\n")
    return send(host, ip, token)


if __name__ == "__main__":
    try:
        ok = main(*sys.argv[1:])
    except (OSError, KeyError, TypeError, ValueError, AttributeError, subprocess.SubprocessError):
        ok = False
    if not ok:
        sys.exit("Witness heartbeat failed or local status was stale")
