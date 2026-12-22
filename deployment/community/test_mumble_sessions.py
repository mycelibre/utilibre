# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Offline regression checks for the optional pre-maintenance roster count."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('diagnostic', Path(__file__).with_name('check-mumble-udp.py'))
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)


class RosterTests(unittest.TestCase):
    def setUp(self):
        self.seen = set()
        self.me = probe.field(1, 21)

    def test_self_only(self):
        probe.observe_sessions(self.seen, 9, self.me)
        self.assertEqual(probe.observe_sessions(self.seen, 5, self.me), 0)
        self.assertFalse(self.seen)

    def test_only_unique_current_sessions_are_counted(self):
        other = probe.field(1, 155)
        state = other + probe.field(3, 'ignored-name') + probe.field(4, 33)
        for body in (state, self.me, other, probe.field(1, 29)):
            self.assertIsNone(probe.observe_sessions(self.seen, 9, body))
        self.assertEqual(self.seen, {21, 29, 155})
        self.assertEqual(probe.fields(state, session_only=True), {1: 155})
        self.assertIsNone(probe.observe_sessions(self.seen, 8, other))
        self.assertIsNone(probe.observe_sessions(self.seen, 11, b'ignored'))
        self.assertEqual(probe.observe_sessions(self.seen, 5, self.me), 1)
        self.assertFalse(self.seen)

    def test_incomplete_sync_fails_closed(self):
        probe.observe_sessions(self.seen, 9, probe.field(1, 25))
        with self.assertRaises(RuntimeError):
            probe.observe_sessions(self.seen, 5, self.me)

    def test_invalid_fields_never_count_as_an_empty_roster(self):
        for body in (b'', b'\x08\x80', b'\x00\x01', b'\x08\x00', probe.field(1, 2**32),
                     self.me + self.me, probe.field(1, 'ignored'), self.me + b'\x12\x04a',
                     self.me + b'\x15\x00', self.me + b'\x11\x00'):
            with self.subTest(length=len(body)), self.assertRaises(RuntimeError):
                probe.observe_sessions(self.seen, 9, body)

    def test_ordinary_setup_still_reads_bytes(self):
        self.assertEqual(probe.fields(probe.field(1, b'fixture')), {1: b'fixture'})


if __name__ == '__main__':
    unittest.main()
