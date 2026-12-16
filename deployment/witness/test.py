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


class WitnessState(unittest.TestCase):
    def setUp(self):
        scratch = Path(os.environ["TMPDIR"]).resolve()
        self.assertTrue(scratch.is_relative_to("/var/tmp/codex"))
        temp = tempfile.TemporaryDirectory(dir=scratch)
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "trial.db"
        self.path = Path(temp.name) / "logs"
        self.path.write_text(f"logs/v0\nvkey {A}\norigin example.org/a\n")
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
        self.path.write_text(f"logs/v0\nvkey {B}\n")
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
        for bad in [f"vkey {B}\norigin example.org/a", f"vkey {A}\nvkey {A}", "vkey invalid", ""]:
            self.path.write_text(f"logs/v0\n{bad}\n")
            with self.assertRaises((ValueError, state.subprocess.CalledProcessError)):
                state.refresh(EXE, self.db, BASTION, self.path)
            self.assertEqual(old, state.read(self.db, BASTION))
        state.ctl(EXE, self.db, "del-key", "-origin", "example.org/a", "-key", A)
        self.path.write_text(f"logs/v0\nvkey {A}\norigin example.org/a\n")
        with self.assertRaises(ValueError):
            state.refresh(EXE, self.db, BASTION, self.path)
        self.assertFalse(state.read(self.db, BASTION)["example.org/a"][2])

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
