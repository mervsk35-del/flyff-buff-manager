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
