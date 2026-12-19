import sys
import unittest

@unittest.skipUnless(sys.platform == "win32", "Windows API only")
class WindowsTests(unittest.TestCase):
    def test_native_input_structure(self):
        import ctypes
        import windows_input as w
        self.assertEqual(ctypes.sizeof(w.INPUT), 40 if ctypes.sizeof(ctypes.c_void_p)==8 else 28)
        self.assertFalse(w.valid(None))
        self.assertFalse(w.focused(None))
        self.assertFalse(w.send_key(None, "1"))

    def test_gui_constructs(self):
        import tkinter as tk
        from app import App
        from unittest.mock import patch
        from pathlib import Path
        import tempfile
        class Fake:
            def windows(self): return []
        with tempfile.TemporaryDirectory() as d:
            root = tk.Tk()
            root.withdraw()
            try:
                with patch("app.config_path", return_value=Path(d)/"settings.json"):
                    app = App(root, Fake())
                    root.update_idletasks()
                    self.assertEqual(len(app.rows), 3)
                    self.assertEqual(app.buffs()[0].name, "Gift Box")
            finally:
                root.destroy()

    def test_background_posts_only_target_messages(self):
        from unittest.mock import patch
        import windows_input as w
        from types import SimpleNamespace
        from unittest.mock import Mock
        native = SimpleNamespace(IsHungAppWindow=Mock(return_value=False),
            MapVirtualKeyW=Mock(return_value=2), PostMessageW=Mock(return_value=True),
            SendInput=Mock(side_effect=AssertionError("Global input is forbidden")),
            GetForegroundWindow=Mock(side_effect=AssertionError("Focus not needed")))
        target = (1234, 56, "Test")
        with patch.object(w, "user32", native), patch.object(w, "valid", return_value=True), patch.object(w.time, "sleep"):
            self.assertTrue(w.post_key(target, "1"))
        calls = native.PostMessageW.call_args_list
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0].args, (1234, 0x100, 49, 1 | (2 << 16)))
        self.assertEqual(calls[1].args, (1234, 0x101, 49, 1 | (2 << 16) | (3 << 30)))
        native.SendInput.assert_not_called()
        native.GetForegroundWindow.assert_not_called()

    def test_background_invalid_target(self):
        from unittest.mock import patch
        import windows_input as w
        with patch.object(w, "valid", return_value=False):
            self.assertFalse(w.post_key(None, "1"))

    def test_background_rejected_message_stops(self):
        from unittest.mock import patch, Mock
        from types import SimpleNamespace
        import windows_input as w
        native = SimpleNamespace(IsHungAppWindow=Mock(return_value=False),
            MapVirtualKeyW=Mock(return_value=2), PostMessageW=Mock(return_value=False))
        with patch.object(w, "user32", native), patch.object(w, "valid", return_value=True):
            with self.assertRaises(RuntimeError):
                w.post_key((1234,56,"Test"), "1")
        self.assertEqual(native.PostMessageW.call_count, 1)
