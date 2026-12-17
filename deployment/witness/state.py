"""Offline gate for Torchwood v0.11.0. All writes use the upstream witnessctl."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
LIMIT = 4096


def require(ok):
    if not ok:
        raise ValueError("state or approval mismatch")


def read(db, bastion):
    # witnessctl opens a missing database with CREATE even for list-logs.
    require(db.is_file() and not db.is_symlink() and 0 < db.stat().st_size <= 268435456)
    conn = sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True)
    try:
        conn.execute("BEGIN")
        require(conn.execute("PRAGMA quick_check(1)").fetchone() == ("ok",))
        rows = list(conn.execute("SELECT origin, tree_size, tree_hash FROM log ORDER BY origin"))
        require(0 < len(rows) <= LIMIT)
        result = {o: [n, root, [], []] for o, n, root in rows}
        for origin, key in conn.execute("SELECT origin, key FROM key ORDER BY key"):
            result[origin][2].append(key)
        for origin, addr in conn.execute("SELECT origin, bastion FROM bastion"):
            result[origin][3].append(addr)
        for size, root, keys, hosts in result.values():
            require(isinstance(size, int) and size >= 0 and len(base64.b64decode(root, validate=True)) == 32)
            require(len(keys) <= 1 and hosts == ([bastion] if bastion else []))
        return result
    finally:
        conn.close()


def digest(state):
    return hashlib.sha256(json.dumps(state, sort_keys=True).encode()).hexdigest()


def ctl(exe, db, command, *args):
    subprocess.run([exe, command, "-db", db, *args], check=True, timeout=40,
                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def list_entries(raw):
    """Validate logs/v0 framing. witnessctl validates the actual log verifier keys."""
    require(raw.endswith(b"\n") and b"\0" not in raw)
    lines = [line.strip() for line in raw.decode("utf8").split("\n")]
    lines = iter(line for line in lines if line and not line.startswith("#"))
    require(next(lines, None) == "logs/v0")
    entries = {}
    for line in lines:
        require(line.startswith("vkey "))
        key = line[5:]
        origin = key.partition("+")[0]
        quota = next(lines, "")
        if quota.startswith("origin "):
            origin = quota[7:]
            quota = next(lines, "")
        require(origin and origin == origin.strip() and origin.isprintable())
        require(re.fullmatch(r"qpd [1-9][0-9]{0,9}", quota) and int(quota[4:]) < 2**31)
        require(next(lines, "").startswith("contact "))
        require(origin not in entries and len(entries) < LIMIT)
        entries[origin] = key
    require(entries)
    return entries


def refresh(exe, db, bastion, source):
    old = read(db, bastion)
    require(source.is_file() and not source.is_symlink() and 0 < source.stat().st_size <= 2097152)
    raw = source.read_bytes()
    entries = list_entries(raw)
    with tempfile.TemporaryDirectory(dir=source.parent) as temp:
        path, candidate = Path(temp) / "list", Path(temp) / "trial.db"
        path.write_bytes(raw)
        ctl(exe, candidate, "pull-logs", "-source", path)
        logs = read(candidate, None)
        require(logs.keys() == entries.keys() and len(entries.keys() | old.keys()) <= LIMIT)
        require(all(logs[o][2] == [entries[o]] for o in entries))
        # A changed or disabled origin must never interfere with unrelated additions.
        # Keep existing trust decisions, then flag discrepancies for operator review.
        conflicts = [o for o in logs.keys() & old.keys() if logs[o][2] != old[o][2]]
        additions = sorted(logs.keys() - old.keys())
        if additions:
            path.write_text("logs/v0\n" + "".join(
                f"vkey {entries[o]}\norigin {o}\n" for o in additions), encoding="utf8")
            ctl(exe, db, "pull-logs", "-source", path)
            if bastion:
                ctl(exe, db, "set-bastions", "-bastion", bastion)
    new = read(db, bastion)
    require(new.keys() == old.keys() | logs.keys())
    for origin in new:
        require(new[origin][2] == (old.get(origin) or logs[origin])[2])
        if origin in old:
            require(new[origin][0] > old[origin][0] or new[origin] == old[origin])
    require(not conflicts)


def approve(db, config, *, direct=False):
    keys = [config["WITNESS_KEY"]]
    if direct:
        require("BASTION" not in config and "BASTION_KEY" not in config)
    else:
        keys.append(config["BASTION_KEY"])
        require(keys[0] != keys[1])
    require(all(re.fullmatch(r"SHA256:[A-Za-z0-9+/]{43}", key) for key in keys))
    state = read(db, None if direct else config["BASTION"])
    require(any(row[2] for row in state.values()) and digest(state) == config["STATE_SHA256"])


if __name__ == "__main__":
    try:
        state_db = Path("/var/lib/utilibre-witness/state.db")
        direct = sys.argv[1:] in (["approve-direct"], ["refresh-direct"])
        addr = None if direct else os.environ["BASTION"]
        if not direct:
            require(re.fullmatch(r"[a-z0-9.-]{3,253}:443", addr))
        if sys.argv[1:] in (["approve"], ["approve-direct"]):
            approve(state_db, os.environ, direct=direct)
        elif sys.argv[1:] in (["refresh"], ["refresh-direct"]):
            refresh(ROOT / "witnessctl", state_db, addr, Path("/run/utilibre-witness-list/list"))
        else:
            raise ValueError()
    except Exception:
        sys.exit("Witness precondition failed. Keep signing stopped until reviewed.")
