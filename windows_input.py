"""Windows-only foreground window selection and ordinary keyboard input."""
import ctypes as C
from ctypes import wintypes as W
import sys
import time

if sys.platform != "win32":
    raise ImportError("The keyboard backend requires Windows.")

user32 = C.WinDLL("user32", use_last_error=True)
user32.GetForegroundWindow.restype = W.HWND
user32.GetWindowThreadProcessId.argtypes = [W.HWND, C.POINTER(W.DWORD)]
user32.GetWindowThreadProcessId.restype = W.DWORD
user32.GetWindowTextLengthW.argtypes = [W.HWND]
user32.GetWindowTextW.argtypes = [W.HWND, W.LPWSTR, C.c_int]
user32.IsWindowVisible.argtypes = [W.HWND]
user32.IsWindow.argtypes = [W.HWND]
user32.MapVirtualKeyW.argtypes = [W.UINT, W.UINT]
user32.MapVirtualKeyW.restype = W.UINT
user32.GetAsyncKeyState.argtypes = [C.c_int]
user32.GetAsyncKeyState.restype = C.c_short
user32.PostMessageW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]
user32.PostMessageW.restype = W.BOOL
user32.IsHungAppWindow.argtypes = [W.HWND]
user32.IsHungAppWindow.restype = W.BOOL
ULONG_PTR = W.WPARAM

class KEYBDINPUT(C.Structure):
    _fields_ = [("wVk", W.WORD), ("wScan", W.WORD), ("dwFlags", W.DWORD),
                ("time", W.DWORD), ("dwExtraInfo", ULONG_PTR)]
class MOUSEINPUT(C.Structure):
    _fields_ = [("dx", W.LONG), ("dy", W.LONG), ("mouseData", W.DWORD),
                ("dwFlags", W.DWORD), ("time", W.DWORD), ("dwExtraInfo", ULONG_PTR)]
class HARDWAREINPUT(C.Structure):
    _fields_ = [("uMsg", W.DWORD), ("wParamL", W.WORD), ("wParamH", W.WORD)]
class INPUTUNION(C.Union):
    _fields_ = [("ki", KEYBDINPUT), ("mi", MOUSEINPUT), ("hi", HARDWAREINPUT)]
class INPUT(C.Structure):
    _fields_ = [("type", W.DWORD), ("union", INPUTUNION)]
user32.SendInput.argtypes = [W.UINT, C.POINTER(INPUT), C.c_int]
user32.SendInput.restype = W.UINT

def pid(hwnd):
    out = W.DWORD()
    user32.GetWindowThreadProcessId(hwnd, C.byref(out))
    return out.value

def title(hwnd):
    buf = C.create_unicode_buffer(user32.GetWindowTextLengthW(hwnd) + 1)
    user32.GetWindowTextW(hwnd, buf, len(buf))
    return buf.value

def windows():
    result = []
    callback_type = C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
    @callback_type
    def each(hwnd, _):
        if user32.IsWindowVisible(hwnd):
            name = title(hwnd)
            if name and pid(hwnd):
                result.append((hwnd, pid(hwnd), name))
        return True
    user32.EnumWindows.argtypes = [callback_type, W.LPARAM]
    user32.EnumWindows(each, 0)
    return sorted(result, key=lambda x: x[2].casefold())

def valid(target):
    return bool(target and user32.IsWindow(target[0]) and pid(target[0]) == target[1])

def focused(target):
    return valid(target) and user32.GetForegroundWindow() == target[0]

def send_key(target, key):
    if not focused(target):
        return False
    vk = ord(key)
    # Do not send while the user is holding a modifier or the same key.
    if any(user32.GetAsyncKeyState(k) & 0x8000 for k in (0x10, 0x11, 0x12, 0x5B, 0x5C, vk)):
        return False
    scan = user32.MapVirtualKeyW(vk, 0)
    if not scan:
        raise RuntimeError("Could not map the number key.")
    if not focused(target):
        return False
    pair = (INPUT * 2)()
    for i, flags in enumerate((0x0008, 0x0008 | 0x0002)):
        pair[i].type = 1
        pair[i].union.ki = KEYBDINPUT(0, scan, flags, 0, 0)
    if user32.SendInput(1, C.byref(pair[0]), C.sizeof(INPUT)) != 1:
        raise RuntimeError("Windows did not accept the keypress. Automation stopped.")
    try:
        time.sleep(0.06)
    finally:
        if user32.SendInput(1, C.byref(pair[1]), C.sizeof(INPUT)) != 1:
            # Best-effort release to avoid leaving a simulated key held down.
            user32.SendInput(1, C.byref(pair[1]), C.sizeof(INPUT))
            raise RuntimeError("Windows did not confirm key release. Automation stopped.")
    return True

def post_key(target, key):
    """Try documented, target-only window messages. Never inject global input."""
    if not valid(target):
        return False
    if len(key) != 1 or key not in "0123456789":
        raise ValueError("Only top-row number keys are supported.")
    hwnd = target[0]
    if user32.IsHungAppWindow(hwnd):
        raise RuntimeError("Selected window is not responding. Automation stopped.")
    vk = ord(key)
    scan = user32.MapVirtualKeyW(vk, 0)
    if not scan:
        raise RuntimeError("Could not map the number key.")
    down = 1 | ((scan & 0xff) << 16)
    up = down | (1 << 30) | (1 << 31)
    if not valid(target):
        return False
    if not user32.PostMessageW(hwnd, 0x0100, vk, down):
        raise RuntimeError("Window did not accept the key-down message. Automation stopped.")
    try:
        time.sleep(0.06)
    finally:
        if valid(target):
            if not user32.PostMessageW(hwnd, 0x0101, vk, up):
                raise RuntimeError("Window did not accept the key-up message. Automation stopped.")
        else:
            raise RuntimeError("Selected window closed. Automation stopped.")
    return True

def emergency_pressed():
    # Poll a dedicated combination without consuming or registering keys.
    return all(user32.GetAsyncKeyState(k) & 0x8000 for k in (0x11, 0x12, 0x79))
