#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Restore the Docker Healthcheck extension omitted by umoci 0.6.0 on Candlr."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys


PARENT = "sha256:64014ef97f636cb7168445b452a2478f4b7e37d90bf61a27e96e79c03d4427e2"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def finalize(layout, tag, output):
    require(os.geteuid() and not Path("/var/run/docker.sock").exists(), "isolated worker required")
    index = layout / "index.json"
    blobs = layout / "blobs/sha256"
    require(not index.is_symlink() and index.is_file(), "invalid OCI index")
    root = json.loads(index.read_bytes())
    ref = "org.opencontainers.image.ref.name"
    tags = [d.get("annotations", {}).get(ref) for d in root["manifests"]]
    require(tags.count(tag) == 1 and output not in tags, "expected one input and a new output tag")
    require(re.fullmatch(r"[a-z0-9-]+", output), "invalid output tag")

    def read(desc):
        require(re.fullmatch(r"sha256:[0-9a-f]{64}", desc["digest"]), "invalid descriptor")
        path = blobs / desc["digest"][7:]
        require(path.is_file() and not path.is_symlink(), "invalid blob")
        data = path.read_bytes()
        require(digest(data) == desc["digest"] and len(data) == desc["size"], "blob mismatch")
        return json.loads(data)

    def write(desc, value):
        data = encode(value)
        name = digest(data)
        path = blobs / name[7:]
        if not path.exists():
            with path.open("xb") as target:
                target.write(data)
        result = dict(desc, digest=name, size=len(data))
        require(read(result) == value, "failed to verify new blob")
        return result

    parent, = (d for d in root["manifests"] if d["digest"] == PARENT)
    trial = root["manifests"][tags.index(tag)]
    base, candidate = read(parent), read(trial)
    original, built = read(base["config"]), read(candidate["config"])
    require([d["digest"] for d in candidate["layers"][:-1]] ==
            [d["digest"] for d in base["layers"]], "expected one appended layer")
    require(built["rootfs"]["diff_ids"][:-1] == original["rootfs"]["diff_ids"] and
            built["history"][:-1] == original["history"], "changed parent history")
    expected = original["config"]
    require(expected.get("Healthcheck"), "source health check missing")
    require(built["config"] in (expected, {k: v for k, v in expected.items() if k != "Healthcheck"}),
            "unexpected runtime change")
    built["config"] = expected
    require(built == dict(original, history=built["history"], rootfs=built["rootfs"]),
            "unexpected image metadata change")
    candidate["config"] = write(candidate["config"], built)
    descriptor = write(trial, candidate)
    descriptor["annotations"] = {ref: output}
    root["manifests"].append(descriptor)
    pending = layout / "index.candlr-new"
    with pending.open("xb") as target:
        target.write(encode(root))
    pending.replace(index)
    print(descriptor["digest"])


if __name__ == "__main__":
    finalize(Path(sys.argv[1]), *sys.argv[2:])
