# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Back up retired community data without starting, stopping or changing a writer."""
from datetime import datetime, timezone
import hashlib
from pathlib import Path
import subprocess
import tarfile


DATABASES = {
    "opengist": ("opengist.db", "opengist-secrets"),
    "linkding": ("db.sqlite3", "linkding.env"),
    "bytestash": ("snippets.db", "bytestash.env"),
}


def snapshot(name, *, base=Path("/opt/utilibre"), source=Path(__file__).resolve().parent):
    db, private = DATABASES[name]
    data = base / "community-data" / name
    control = data / db

    def idle():
        if control.resolve() != control or not control.is_file() or not control.stat().st_size:
            raise RuntimeError("Missing or redirected database")
        if subprocess.check_output(
            ["docker", "ps", "--quiet", "--filter", "volume=" + str(data)], text=True, timeout=30
        ).strip():
            raise RuntimeError("Retained database has an active mount")
        st = control.stat()
        return st.st_dev, st.st_ino, st.st_size, st.st_ctime_ns

    before = idle()
    folder = base / "community-backups"
    if folder.resolve() != folder:
        raise RuntimeError("Redirected backup root")
    target = folder / (name + "-" + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"))
    target.mkdir(mode=0o700, parents=True)
    compose = f"compose.{name}.yaml"
    files = {
        "data.tar.gz": [(data, name)],
        "config-private.tar.gz": [
            (source / compose, compose),
            (source / name, name + "-config"),
            (base / "community-private" / private, private),
        ],
    }
    hashes = []
    for filename, members in files.items():
        path = target / filename
        with tarfile.open(path, "x:gz") as archive:
            for src, arcname in members:
                if src.resolve() != src:
                    raise RuntimeError("Redirected input")
                archive.add(src, arcname=arcname)
        path.chmod(0o600)
        with path.open("rb") as stream:
            hashes.append(hashlib.file_digest(stream, "sha256").hexdigest() + "  " + filename + "\n")
    if idle() != before:
        raise RuntimeError("Retained database changed during backup")
    pending = target / ".checksums.pending"
    pending.write_text("".join(sorted(hashes, key=lambda row: row.split()[1])), encoding="ascii")
    pending.rename(target / "SHA256SUMS")
    return target
