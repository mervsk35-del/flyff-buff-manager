"""Platform-independent scheduling and settings."""
from dataclasses import dataclass, asdict
import json
from pathlib import Path
import os
import tempfile

@dataclass(frozen=True)
class Buff:
    name: str
    key: str
    minutes: int
    seconds: int
    delay: int
    enabled: bool = True

    @property
    def interval(self):
        return self.minutes * 60 + self.seconds + self.delay

    def validate(self):
        if not isinstance(self.name, str) or not self.name.strip() or len(self.name) > 60:
            raise ValueError("Enter a buff name (1–60 characters).")
        if not isinstance(self.key, str) or self.key not in "0123456789" or len(self.key) != 1:
            raise ValueError("Use a number key from 0 to 9.")
        for n, maximum in ((self.minutes, 1440), (self.seconds, 59), (self.delay, 3600)):
            if type(n) is not int or not 0 <= n <= maximum:
                raise ValueError("Duration: 0–1440 min, 0–59 sec; delay: 0–3600 sec.")
        if self.minutes * 60 + self.seconds < 1 or self.interval < 2:
            raise ValueError("Duration must be positive and total interval at least 2 seconds.")
        if type(self.enabled) is not bool:
            raise ValueError("Invalid enabled setting.")
        return self

DEFAULTS = [Buff("Gift Box", "1", 5, 0, 10), Buff("Lucky Drop", "2", 5, 0, 12),
            Buff("Linked Attack", "3", 5, 0, 15)]

def validate_buffs(buffs):
    if not 1 <= len(buffs) <= 10:
        raise ValueError("Configure between 1 and 10 buffs.")
    for b in buffs:
        b.validate()
    keys = [b.key for b in buffs if b.enabled]
    if len(set(keys)) != len(keys):
        raise ValueError("Enabled buffs must use different keys.")
    return buffs

def config_path():
    return Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "FlyffBuffManager" / "settings.json"

def load_settings(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        buffs = validate_buffs([Buff(**b) for b in data["buffs"]])
        immediate = data["immediate"]
        if type(immediate) is not bool:
            raise ValueError("Invalid start mode.")
        return buffs, immediate, ""
    except FileNotFoundError:
        return list(DEFAULTS), True, ""
    except (OSError, ValueError, TypeError, KeyError) as exc:
        return list(DEFAULTS), True, f"Settings could not be loaded: {exc}"

def save_settings(path, buffs, immediate):
    validate_buffs(buffs)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as f:
            tmp = Path(f.name)
            json.dump({"buffs": [asdict(b) for b in buffs], "immediate": immediate}, f, indent=2)
        os.replace(tmp, path)
    finally:
        if tmp is not None:
            tmp.unlink(missing_ok=True)

class Scheduler:
    """One send per tick, no catch-up bursts, monotonic deadlines."""
    def __init__(self, gap=0.6):
        self.gap = gap
        self.stop()

    def start(self, buffs, now, immediate=True, arm_delay=3):
        validate_buffs(buffs)
        if not any(b.enabled for b in buffs):
            raise ValueError("Enable at least one buff.")
        self.buffs = list(buffs)
        self.deadlines = [now + arm_delay + (0 if immediate else b.interval)
                          if b.enabled else None for b in buffs]
        self.next_send = now + arm_delay
        self.running = True

    def stop(self):
        self.running = False
        self.buffs = []
        self.deadlines = []
        self.next_send = 0

    def remaining(self, index, now):
        if not self.running or self.deadlines[index] is None:
            return None
        return max(0, self.deadlines[index] - now)

    def tick(self, now, focused, send):
        if not self.running or not focused or now < self.next_send:
            return None
        due = [(d, i) for i, d in enumerate(self.deadlines) if d is not None and d <= now]
        if not due:
            return None
        _, index = min(due)
        buff = self.buffs[index]
        if not send(buff.key):
            return None
        self.deadlines[index] = now + buff.interval
        self.next_send = now + self.gap
        return index, buff
