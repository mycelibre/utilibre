"""Offline regression using public Torchwood log-list fixtures. No signing keys."""
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import state

EXE = Path(sys.argv.pop(1)).absolute() / "witnessctl"
BASTION = "bastion.example.org:443"
# Public verifier keys only, from v0.11.0 cmd/litewitness/testdata/loglist.txt
A = "sigsum.org/v1/tree/2ef59132082631d13e353b5ae49b22bc51a9bd59f41a2d570960a9658c1ed151+e2137795+ATp+37IPHc3SbPGzFMyZmPTOUlClk6PYPH+Ce5JiCb/h"
B = "sigsum.org/v1/tree/fae7fd8f084f9e7a1482162da8a3e52b08e6c1bac74ab831d00eb5c983b84120+7f693d84+AUlxeri80AO7/4j/+OGo+5M2Sud0ktFg34uZl2fZnjJT"


def entry(key, origin=None):
    line = f"origin {origin}\n" if origin else ""
    return f"vkey {key}\n{line}qpd 24\ncontact https://example.org/about\n"


class WitnessState(unittest.TestCase):
    def setUp(self):
        scratch = Path(os.environ["TMPDIR"]).resolve()
        self.assertTrue(scratch.is_relative_to("/var/tmp/codex"))
        temp = tempfile.TemporaryDirectory(dir=scratch)
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "trial.db"
        self.path = Path(temp.name) / "logs"
        self.path.write_text("logs/v0\n" + entry(A, "example.org/a"))
        state.ctl(EXE, self.db, "pull-logs", "-source", self.path)
        state.ctl(EXE, self.db, "set-bastions", "-bastion", BASTION)
        self.cfg = dict(WITNESS_KEY="SHA256:"+"A"*43, BASTION_KEY="SHA256:"+"B"*43,
                        BASTION=BASTION, STATE_SHA256=state.digest(state.read(self.db, BASTION)))

    def test_require_approved_continuity(self):
        state.approve(self.db, self.cfg)
        for override in [dict(STATE_SHA256="0"*64), dict(BASTION="other.example.org:443"),
                         dict(WITNESS_KEY=self.cfg["BASTION_KEY"])]:
            with self.assertRaises(ValueError):
                state.approve(self.db, self.cfg | override)
        self.db.unlink()
        with self.assertRaises(ValueError):
            state.refresh(EXE, self.db, BASTION, self.path)
        self.assertFalse(self.db.exists())
        self.db.touch()
        with self.assertRaises(ValueError):
            state.approve(self.db, self.cfg)

    def test_append_and_repeat(self):
        self.path.write_text("logs/v0\n" + entry(B))
        state.refresh(EXE, self.db, BASTION, self.path)
        after = state.read(self.db, BASTION)
        self.assertEqual(len(after), 2)
        self.assertEqual(after["example.org/a"][2], [A])
        state.refresh(EXE, self.db, BASTION, self.path)
        self.assertEqual(after, state.read(self.db, BASTION))
        with self.assertRaises(ValueError):
            state.approve(self.db, self.cfg)

    def test_refuse_conflict_invalid_or_disabled(self):
        old = state.read(self.db, BASTION)
        for bad in [entry(B, "example.org/a"), entry(A)*2, entry("invalid"), ""]:
            self.path.write_text("logs/v0\n" + bad)
            with self.assertRaises((ValueError, state.subprocess.CalledProcessError)):
                state.refresh(EXE, self.db, BASTION, self.path)
            self.assertEqual(old, state.read(self.db, BASTION))
        state.ctl(EXE, self.db, "del-key", "-origin", "example.org/a", "-key", A)
        self.path.write_text("logs/v0\n" + entry(A, "example.org/a"))
        with self.assertRaises(ValueError):
            state.refresh(EXE, self.db, BASTION, self.path)
        self.assertFalse(state.read(self.db, BASTION)["example.org/a"][2])

    def test_conflict_does_not_block_independent_discovery(self):
        self.path.write_text("logs/v0\n" + entry(B, "example.org/a") + entry(A, "example.org/c"))
        with self.assertRaises(ValueError):
            state.refresh(EXE, self.db, BASTION, self.path)
        logs = state.read(self.db, BASTION)
        self.assertEqual(logs["example.org/a"][2], [A])
        self.assertEqual(logs["example.org/c"][2], [A])

    def test_direct_mode_and_list_format(self):
        db = self.db.with_name("direct.db")
        state.ctl(EXE, db, "pull-logs", "-source", self.path)
        cfg = dict(WITNESS_KEY=self.cfg["WITNESS_KEY"], STATE_SHA256=state.digest(state.read(db, None)))
        state.approve(db, cfg, direct=True)
        with self.assertRaises(ValueError):
            state.approve(db, cfg | dict(BASTION=BASTION), direct=True)
        with self.assertRaises(ValueError):
            state.approve(self.db, cfg, direct=True)
        valid = "# staging\n logs/v0 \n\n  " + entry(B)
        for malformed in [valid[:-1], valid.replace("contact ", ""), valid.replace("qpd", "unknown"),
                          *(valid.replace("24", n) for n in ["0", "02", "2147483648", "1.5"])]:
            with self.assertRaises(ValueError):
                state.list_entries(malformed.encode())
        self.path.write_text(valid)
        state.refresh(EXE, db, None, self.path)
        self.assertEqual(len(state.read(db, None)), 2)
        with self.assertRaises(ValueError):
            state.approve(db, cfg, direct=True)

    def test_reject_older_checkpoint(self):
        # Synthetic state in a disposable fixture, no real signatures.
        db = sqlite3.connect(self.db)
        db.execute("UPDATE log SET tree_size=4")
        db.commit()
        self.cfg["STATE_SHA256"] = state.digest(state.read(self.db, BASTION))
        db.execute("UPDATE log SET tree_size=0")
        db.commit()
        db.close()
        with self.assertRaises(ValueError):
            state.approve(self.db, self.cfg)


if __name__ == "__main__":
    unittest.main()
