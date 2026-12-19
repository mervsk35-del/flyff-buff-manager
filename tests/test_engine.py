import tempfile
import unittest
from pathlib import Path
from engine import Buff, DEFAULTS, Scheduler, load_settings, save_settings, validate_buffs

class EngineTests(unittest.TestCase):
    def setUp(self):
        self.s = Scheduler()
        self.keys = []
        self.send = lambda key: not self.keys.append(key)

    def test_defaults(self):
        self.assertEqual([b.interval for b in DEFAULTS], [310,312,315])

    def test_start_grace_stagger_and_independent_intervals(self):
        self.s.start(DEFAULTS, 0)
        self.assertIsNone(self.s.tick(2.9, True, self.send))
        self.s.tick(3, True, self.send)
        self.assertIsNone(self.s.tick(3.2, True, self.send))
        self.s.tick(3.7, True, self.send)
        self.s.tick(4.4, True, self.send)
        self.assertEqual(self.keys, ["1","2","3"])
        self.assertIsNone(self.s.tick(312.9, True, self.send))
        self.s.tick(313, True, self.send)
        self.s.tick(315.7, True, self.send)
        self.s.tick(319.4, True, self.send)
        self.assertEqual(self.keys, ["1","2","3","1","2","3"])

    def test_wait_full_interval(self):
        self.s.start(DEFAULTS, 0, False)
        self.assertIsNone(self.s.tick(312.9, True, self.send))
        self.s.tick(313, True, self.send)
        self.assertEqual(self.keys, ["1"])

    def test_focus_loss_no_catchup(self):
        self.s.start(DEFAULTS, 0)
        for t in (3, 400, 1000):
            self.assertIsNone(self.s.tick(t, False, self.send))
        self.s.tick(1000, True, self.send)
        self.s.tick(1001, True, self.send)
        self.s.tick(1002, True, self.send)
        self.assertIsNone(self.s.tick(1003, True, self.send))
        self.assertEqual(self.keys, ["1","2","3"])
        self.assertEqual(self.s.deadlines[0], 1310)

    def test_stop(self):
        self.s.start(DEFAULTS, 0)
        self.s.stop()
        self.assertIsNone(self.s.tick(1000, True, self.send))
        self.assertEqual(self.keys, [])

    def test_disabled(self):
        self.s.start([Buff("Off","1",5,0,10,False),DEFAULTS[1]], 0)
        self.assertIsNone(self.s.remaining(0, 1))
        self.s.tick(3, True, self.send)
        self.assertEqual(self.keys, ["2"])

    def test_retry_when_input_not_sent(self):
        self.s.start(DEFAULTS, 0)
        self.assertIsNone(self.s.tick(3, True, lambda key: False))
        self.assertEqual(self.s.deadlines[0], 3)
        self.s.tick(4, True, self.send)
        self.assertEqual(self.s.deadlines[0], 314)

    def test_duplicate_keys(self):
        with self.assertRaises(ValueError):
            validate_buffs([DEFAULTS[0], DEFAULTS[0]])

    def test_invalid_values(self):
        for b in [Buff("a","F1",5,0,10), Buff("a","1",-1,0,0),
                  Buff("a","1",0,0,10), Buff("a","1",0,1,0),
                  Buff("a","1",5,60,10)]:
            with self.subTest(b=b), self.assertRaises(ValueError):
                b.validate()

    def test_empty_enabled(self):
        with self.assertRaises(ValueError):
            self.s.start([Buff("Off","1",5,0,10,False)], 0)

    def test_settings_round_trip(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/"settings.json"
            save_settings(p, DEFAULTS, False)
            self.assertEqual(load_settings(p), (DEFAULTS,False,""))

    def test_corrupt_settings(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/"settings.json"
            p.write_text("not valid json")
            buffs, immediate, warning = load_settings(p)
            self.assertEqual(buffs, DEFAULTS)
            self.assertTrue(immediate)
            self.assertTrue(warning)

if __name__ == "__main__":
    unittest.main()
