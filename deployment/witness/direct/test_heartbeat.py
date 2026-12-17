# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import heartbeat


class HeartbeatTests(unittest.TestCase):
    status = ("ActiveState=inactive\nResult=success\nExecMainStatus=0\n"
              "ExecMainExitTimestampMonotonic=5000000\n")

    def test_only_recent_success(self):
        self.assertTrue(heartbeat.fresh(self.status, 5000001))
        for now in (4999999, 65000000):
            self.assertFalse(heartbeat.fresh(self.status, now))
        for old, new in (("inactive", "failed"), ("success", "exit-code"), ("Status=0", "Status=1")):
            self.assertFalse(heartbeat.fresh(self.status.replace(old, new), 5000001))

    @patch("heartbeat.subprocess.run")
    def test_fixed_receiver_and_positive_acknowledgement(self, run):
        token = "synthetic_test_value"
        def send():
            return heartbeat.send("monitor.example.org", "10.1.1.1", token)
        run.return_value = subprocess.CompletedProcess([], 0, '{"ok":true}\n200')
        self.assertTrue(send())
        args, opts = run.call_args
        self.assertNotIn(token, repr(args))
        self.assertIn("monitor.example.org:443:10.1.1.1", args[0])
        self.assertEqual(opts["env"], {})
        self.assertIn("/api/push/" + token + "?status=up", opts["input"])
        for result in ('{"ok":false}\n200', '{"ok":true}\n302', '{}\n200'):
            run.return_value.stdout = result
            self.assertFalse(send())
        run.return_value.stdout = 'malformed\n200'
        with self.assertRaises(ValueError):
            send()
        run.side_effect = subprocess.TimeoutExpired("curl", 12)
        with self.assertRaises(subprocess.TimeoutExpired):
            send()

    @patch("heartbeat.subprocess.run")
    def test_inactive_failures_never_load_or_send_a_token(self, run):
        with patch("heartbeat.time.monotonic_ns", return_value=65000000000), \
                patch.dict(heartbeat.os.environ, {}, clear=True):
            run.return_value = subprocess.CompletedProcess([], 0, self.status)
            self.assertFalse(heartbeat.main("monitor.example.org", "10.1.1.1"))
            self.assertEqual(run.call_count, 1)
            self.assertEqual(run.call_args.args[0][:2], ["/usr/bin/systemctl", "show"])

    @patch("heartbeat.subprocess.run")
    def test_fresh_health_uses_only_the_push_credential(self, run):
        with tempfile.TemporaryDirectory() as directory, \
                patch("heartbeat.time.monotonic_ns", return_value=5000001000), \
                patch.dict(heartbeat.os.environ, {"CREDENTIALS_DIRECTORY": directory}, clear=True):
            run.side_effect = [subprocess.CompletedProcess([], 0, self.status),
                               subprocess.CompletedProcess([], 0, '{"ok":true}\n200')]
            Path(directory, "push-token").write_text("synthetic_test_value\n", encoding="ascii")
            self.assertTrue(heartbeat.main("monitor.example.org", "10.1.1.1"))
            self.assertEqual(run.call_count, 2)
            self.assertIn("/api/push/synthetic_test_value?status=up", run.call_args.kwargs["input"])

    @patch("heartbeat.subprocess.run")
    def test_no_contact_for_invalid_input(self, run):
        for args in (("monitor.example.org", "127.0.0.1", "x"*32),
                     ("monitor-.example.org", "10.1.1.1", "x"*32),
                     ("monitor.example.org", "192.0.2.1", "x"*32),
                     ("other.example.org/path", "10.0.0.8", "x"*32),
                     ("monitor.example.org", "10.0.0.8", "x"*32+"\n")):
            with self.assertRaises(ValueError):
                heartbeat.send(*args)
        run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
