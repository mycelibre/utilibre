"""Native consistent Vikunja dump plus private config; only this service is paused."""

import hashlib
import os
import shutil
import stat
import subprocess
import tarfile
import zipfile
from datetime import UTC, datetime
from pathlib import Path


def transfer_dump(native, target):
    # The unit exposes two separate writable mounts. Rename can fail with
    # EXDEV even when both directories use the same underlying filesystem.
    descriptor = os.open(native, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(descriptor, "rb") as src:
        before = os.fstat(descriptor)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
            raise ValueError("Unexpected native dump")
        with target.open("xb") as dst:
            os.fchmod(dst.fileno(), 0o600)
            shutil.copyfileobj(src, dst)
            dst.flush()
            os.fsync(dst.fileno())
        with zipfile.ZipFile(target) as archive:
            if not archive.infolist() or archive.testzip() is not None:
                raise ValueError("Invalid native dump")
        after = native.lstat()
        if (
            not os.path.samestat(before, after)
            or before.st_ctime_ns != after.st_ctime_ns
            or target.stat().st_size != before.st_size
        ):
            raise ValueError("Native dump changed")
        native.unlink()


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    compose = [
        "docker",
        "compose",
        "-f",
        str(root / "deployment/community/compose.vikunja.yaml"),
    ]
    target = Path("/opt/utilibre/community-backups") / (
        "vikunja-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    )
    target.mkdir(parents=True, mode=0o700)
    running = (
        "vikunja"
        in subprocess.check_output(
            compose + ["ps", "--status", "running", "--services"], text=True
        ).split()
    )
    native = Path("/opt/utilibre/community-data/vikunja/deployment-native-backup.zip")
    if os.path.lexists(native):
        raise RuntimeError("Review previous native dump before retrying")
    try:
        if running:
            subprocess.run(
                compose + ["stop", "-t", "30", "vikunja"],
                check=True,
                stdout=subprocess.DEVNULL,
            )
        subprocess.run(
            compose
            + [
                "run",
                "--rm",
                "--no-deps",
                "-T",
                "vikunja",
                "dump",
                "--path",
                "/data",
                "--filename",
                native.name,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
        transfer_dump(native, target / "native-dump.zip")
        with tarfile.open(target / "config-private.tar.gz", "w:gz") as t:
            for path, name in [
                (
                    root / "deployment/community/compose.vikunja.yaml",
                    "compose.vikunja.yaml",
                ),
                (root / "deployment/community/vikunja", "vikunja-config"),
                (
                    Path("/opt/utilibre/community-private/vikunja-session-secret"),
                    "session-secret",
                ),
                (
                    Path("/opt/utilibre/community-private/vikunja-oidc-secret"),
                    "oidc-secret",
                ),
            ]:
                t.add(path, arcname=name)
        (target / "config-private.tar.gz").chmod(0o600)
        (target / "SHA256SUMS").write_text(
            "".join(
                hashlib.sha256(p.read_bytes()).hexdigest() + "  " + p.name + "\n"
                for p in [target / "native-dump.zip", target / "config-private.tar.gz"]
            )
        )
        print(target)
    finally:
        if running:
            subprocess.run(
                compose + ["start", "vikunja"], check=True, stdout=subprocess.DEVNULL
            )
