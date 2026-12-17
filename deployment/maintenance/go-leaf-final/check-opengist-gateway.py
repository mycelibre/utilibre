# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Exercise delayed Docker DNS and address changes in the offline OIDC worker."""
import contextlib
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, HTTPServer
import os
from pathlib import Path
import socket
import socketserver
import struct
import subprocess
import tempfile
import threading
import time

CONFIG = Path(__file__).resolve().parents[2] / 'community/opengist/nginx.conf'
ROOT = Path('gateway-unpacked/rootfs').resolve()


class Resolver(socketserver.BaseRequestHandler):
    address = None

    def handle(self):
        data, sock = self.request
        # The fixture recognizes exactly one uncompressed IN A question.
        if data[12:] != b'\x08opengist\x00\x00\x01\x00\x01':
            return
        ip = self.address
        header = struct.pack('!HHHHH', 0x8180 if ip else 0x8183, 1, int(bool(ip)), 0, 0)
        answer = b''
        if ip:
            answer = struct.pack('!HHHIH', 0xc00c, 1, 1, 60, 4) + socket.inet_aton(ip)
        sock.sendto(data[:2] + header + data[12:] + answer, self.client_address)


class Backend(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write((self.server.server_address[0] + ' ' + self.path).encode())


def check():
    if not __debug__ or os.geteuid() == 0 or [i[1] for i in socket.if_nameindex()] != ['lo']:
        raise SystemExit('Needs unprivileged loopback-only worker and enabled assertions')
    if Path('/var/run/docker.sock').exists():
        raise SystemExit('Worker must have no Docker socket')
    nginx = ROOT / 'usr/sbin/nginx'
    ld = ROOT / 'lib/ld-musl-x86_64.so.1'
    assert hashlib.sha256(nginx.read_bytes()).hexdigest() == '38def96541864f39bb345f5485c318e5a12254a21c914496d674a81d38742895'
    assert hashlib.sha256(ld.read_bytes()).hexdigest() == '095b047c631447e4fa50401fa7ffce01f678587040d65ba18c574981dc630de5'
    config = CONFIG.read_text()
    assert config.count('resolver 127.0.0.11 valid=10s ipv6=off;') == 1
    with contextlib.ExitStack() as stack:
        temp = Path(stack.enter_context(tempfile.TemporaryDirectory(dir='/var/tmp/codex')))
        dns = stack.enter_context(socketserver.UDPServer(('127.0.0.11', 0), Resolver))
        for server in [dns] + [stack.enter_context(HTTPServer((ip, 6157), Backend))
                               for ip in ('127.0.0.2', '127.0.0.3')]:
            threading.Thread(target=server.serve_forever, args=(.05,), daemon=True).start()
            stack.callback(server.shutdown)
        conf = temp / 'nginx.conf'
        conf.write_text(config.replace('/etc/nginx/mime.types', str(ROOT / 'etc/nginx/mime.types'))
                        .replace('/dev/stderr', 'stderr').replace('/tmp/', str(temp) + '/')
                        .replace('worker_processes auto;', 'worker_processes 1;')
                        .replace('127.0.0.11 valid=', f'127.0.0.11:{dns.server_address[1]} valid='))
        cmd = [ld, '--library-path', f'{ROOT}/lib:{ROOT}/usr/lib', nginx, '-p', temp,
               '-c', conf, '-g', 'daemon off;', '-e', 'stderr']
        subprocess.run(cmd + ['-t'], check=True, timeout=5)
        with subprocess.Popen(cmd) as proc:
            try:
                def fetch():
                    assert proc.poll() is None
                    with contextlib.closing(http.client.HTTPConnection('127.0.0.1', 8080, timeout=4)) as c:
                        c.request('GET', '/-/login?next=%2Fexample')
                        res = c.getresponse()
                        return res.status, res.read(4096)

                for _ in range(50):
                    try:
                        assert fetch()[0] == 502
                        break
                    except ConnectionRefusedError:
                        time.sleep(.05)
                else:
                    raise RuntimeError('Gateway did not start without DNS')
                for address in ('127.0.0.2', '127.0.0.3'):
                    Resolver.address = address
                    for _ in range(27):
                        if fetch() == (200, (address + ' /-/login?next=%2Fexample').encode()):
                            break
                        time.sleep(.5)
                    else:
                        raise AssertionError('New backend address was not used')
                assert proc.poll() is None
            finally:
                proc.terminate()
                proc.wait(timeout=5)
    print('Passed missing DNS at startup, recovery, address change and request URI preservation')


if __name__ == '__main__':
    check()
