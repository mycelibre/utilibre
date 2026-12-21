#!/bin/sh
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
set -eu
image=$(docker image inspect -f '{{.Id}}' "${1:?Supply the local image}")
root=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
# The deployment command is a JSON array, never a shell expression.
docker image inspect -f '{{json .Config.Cmd}}' "$image" |
    python3 -IB -c '
import json, subprocess, sys
root, image = sys.argv[1:]
cmd = json.load(sys.stdin)
assert isinstance(cmd, list) and all(isinstance(s, str) for s in cmd)
subprocess.run(["docker", "run", "--rm", "--pull=never", "--network=none",
                "--user=65532:65532", "--read-only", "--cap-drop=ALL",
                "--security-opt=no-new-privileges", "--pids-limit=64",
                "--memory=384m", "--cpus=1", "--log-driver=none",
                "--tmpfs=/tmp:rw,nosuid,nodev,noexec,size=32m,mode=1777",
                "-e", "STRUCTABLES_CACHE_ENABLED=false",
                "-v", root+"/test_capacity.py:/app/test_capacity.py:ro",
                "--entrypoint=python", image, "/app/test_capacity.py", *cmd],
                check=True, timeout=45)
' "$root" "$image"
