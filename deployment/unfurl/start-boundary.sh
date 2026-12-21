#!/bin/sh
set -eu
cd /home/ubuntu/freetools/deployment/unfurl
# Stop this stateless project first: no request can race a newly created namespace.
docker compose stop
./firewall.sh
docker compose up -d --no-deps proxy
namespace_pid() {
  docker inspect "$(docker compose ps -q "$1")" --format '{{.State.Pid}}'
}
proxy_pid=$(namespace_pid proxy)
proxy_rule() { nsenter -t "$proxy_pid" -n iptables -w "$@"; }
app_rule() { nsenter -t "$app_pid" -n iptables -w "$@"; }
proxy_rule -N UTILIBRE-PROXY-OUT 2>/dev/null || true
proxy_rule -F UTILIBRE-PROXY-OUT
proxy_rule -A UTILIBRE-PROXY-OUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
for range in 0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.0.2.0/24 192.88.99.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/3; do
 proxy_rule -A UTILIBRE-PROXY-OUT -d "$range" -j REJECT
done
for resolver in 1.1.1.1 9.9.9.9; do
 proxy_rule -A UTILIBRE-PROXY-OUT -d "$resolver" -p udp --dport 53 -j ACCEPT
 proxy_rule -A UTILIBRE-PROXY-OUT -d "$resolver" -p tcp --dport 53 -j ACCEPT
done
proxy_rule -A UTILIBRE-PROXY-OUT -p tcp -m multiport --dports 80,443 -j ACCEPT
proxy_rule -A UTILIBRE-PROXY-OUT -j REJECT
proxy_rule -C OUTPUT -j UTILIBRE-PROXY-OUT 2>/dev/null || proxy_rule -I OUTPUT 1 -j UTILIBRE-PROXY-OUT
docker compose up -d --no-deps app
app_pid=$(namespace_pid app)
app_rule -N UTILIBRE-APP-OUT 2>/dev/null || true
app_rule -F UTILIBRE-APP-OUT
app_rule -A UTILIBRE-APP-OUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
app_rule -A UTILIBRE-APP-OUT -d 127.0.0.1 -p tcp --dport 5000 -j ACCEPT
app_rule -A UTILIBRE-APP-OUT -d 172.29.122.20 -p tcp --dport 3128 -j ACCEPT
app_rule -A UTILIBRE-APP-OUT -j REJECT
app_rule -C OUTPUT -j UTILIBRE-APP-OUT 2>/dev/null || app_rule -I OUTPUT 1 -j UTILIBRE-APP-OUT
# Wait in the app namespace. Only make one request and never follow a redirect.
docker compose exec -T app python - <<'PY'
import http.client
import time
from pathlib import Path

for attempt in range(15):
    rows = Path("/proc/net/tcp").read_text().splitlines()[1:]
    if any(row.split()[1].endswith(":1388") and row.split()[3] == "0A" for row in rows):
        break
    time.sleep(1)
else:
    raise SystemExit("Unfurl did not listen on TCP 5000")

connection = http.client.HTTPConnection("127.0.0.1", 5000, timeout=5)
try:
    connection.request("GET", "/")
    if connection.getresponse().status != 200:
        raise SystemExit("Unfurl readiness check failed")
finally:
    connection.close()
PY
# The gateway starts only after both network boundaries are present.
docker compose up -d --no-deps gateway
gateway_pid=$(namespace_pid gateway)
gateway_rule() { nsenter -t "$gateway_pid" -n iptables -w "$@"; }
gateway_rule -N UTILIBRE-GATEWAY-OUT 2>/dev/null || true
gateway_rule -F UTILIBRE-GATEWAY-OUT
gateway_rule -A UTILIBRE-GATEWAY-OUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
gateway_rule -A UTILIBRE-GATEWAY-OUT -d 127.0.0.1 -p tcp --dport 8080 -j ACCEPT
gateway_rule -A UTILIBRE-GATEWAY-OUT -d 172.29.122.10 -p tcp --dport 5000 -j ACCEPT
gateway_rule -A UTILIBRE-GATEWAY-OUT -j REJECT
gateway_rule -C OUTPUT -j UTILIBRE-GATEWAY-OUT 2>/dev/null || gateway_rule -I OUTPUT 1 -j UTILIBRE-GATEWAY-OUT
