# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Prepare a fresh, offline Ubuntu build context from pinned local archives."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile


HERE = Path(__file__).resolve().parent
RECIPE = HERE.parent / "Dockerfile.debian-runtime-refresh"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def prepare(entry, pool, output):
    """Only copy regular files from the exact list for this parent."""
    if output.exists() or output.is_symlink():
        raise FileExistsError(output)
    if entry["suite"] not in ("jammy", "noble") or not entry["packages"]:
        raise ValueError("Invalid Ubuntu input set")
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        packaging = Path(temp) / "packages"
        packaging.mkdir()
        checksums = []
        for name, spec in sorted(entry["packages"].items()):
            if not re.fullmatch(r"[a-z0-9][a-z0-9.+-]+", name):
                raise ValueError("Invalid package name")
            source = pool / f"{entry['suite']}-{name}.deb"
            if source.is_symlink() or not source.is_file():
                raise ValueError(f"Missing regular file for {name}")
            archive = packaging / f"{name}.deb"
            shutil.copyfile(source, archive)
            if (archive.stat().st_size != int(spec["Size"])
                    or digest(archive) != spec["SHA256"]):
                raise ValueError(f"Archive mismatch for {name}")
            for key, expected in (("Package", name), ("Version", spec["Version"]),
                                  ("Architecture", spec["Architecture"])):
                field = subprocess.check_output(
                    ["dpkg-deb", "-f", archive, key], text=True, timeout=30
                ).strip()
                if field != expected:
                    raise ValueError(f"{key} mismatch for {name}")
            checksums.append(f"{spec['SHA256']}  {archive.name}\n")
        (packaging / "SHA256SUMS").write_text("".join(checksums), encoding="ascii")
        output.mkdir(mode=0o700)
        packaging.rename(output / "packages")


def main():
    inputs = json.loads((HERE / "inputs.json").read_text(encoding="utf-8"))
    ubuntu = {key: value for key, value in inputs["images"].items()
              if "suite" in value}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("service", choices=sorted(ubuntu))
    parser.add_argument("pool", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    entry = ubuntu[args.service]
    if digest(RECIPE) != entry["dockerfileSha256"]:
        parser.error("Review the changed Ubuntu Dockerfile before replay")
    prepare(entry, args.pool, args.output)
    print(json.dumps({key: entry[key] for key in ("baseTag", "base", "user")}))


if __name__ == "__main__":
    main()
