"""Flyff Buff Manager desktop application."""
import math
import sys
import time
import tkinter as tk
from tkinter import ttk, messagebox
from datetime import datetime
from engine import Buff, Scheduler, load_settings, save_settings, config_path, validate_buffs

BG = "#101722"
PANEL = "#192331"
TEXT = "#e9eff6"
MUTED = "#a9b9c9"
ACCENT = "#53cba4"

class App:
    def __init__(self, root, backend):
        self.root, self.backend = root, backend
        self.scheduler = Scheduler()
        self.target = None
        self.candidates = []
        self.rows = []
        self.path = config_path()
        buffs, immediate, warning = load_settings(self.path)
        self.immediate = tk.BooleanVar(value=immediate)
        # Deliberately not saved; background operation must be opted into each launch.
        self.background_mode = tk.BooleanVar(value=False)
        self.selection = tk.StringVar()
        self.status = tk.StringVar(value="Stopped")
        root.title("Flyff Buff Manager — v1.1 Background Beta")
        root.geometry("900x760")
        root.minsize(800, 680)
        root.configure(bg=BG)
        self.style = ttk.Style(root)
        self.style.theme_use("clam")
        self.style.configure(".", background=PANEL, foreground=TEXT, fieldbackground=BG, font=("Segoe UI", 10))
        self.style.configure("TFrame", background=BG)
        self.style.configure("TLabel", background=BG, foreground=TEXT)
        self.style.configure("TButton", padding=(12, 7))
        self.style.map("TButton", background=[("active", "#30445b"), ("disabled", PANEL)])
        self.style.configure("Start.TButton", background="#167456", foreground="white")
        self.style.configure("Stop.TButton", background="#a03e47", foreground="white")
        self.style.configure("TCheckbutton", background=BG, foreground=TEXT)
        self.style.configure("TRadiobutton", background=BG, foreground=TEXT)
        self.style.configure("TCombobox", fieldbackground=BG, foreground=TEXT, arrowcolor=TEXT)
        self.style.map("TCombobox", fieldbackground=[("readonly", BG)], foreground=[("readonly", TEXT)])
        self.style.configure("TEntry", insertcolor=TEXT)
        self.style.configure("Title.TLabel", font=("Segoe UI", 20, "bold"))
        self.style.configure("Muted.TLabel", foreground=MUTED)
        self.style.configure("Status.TLabel", foreground=ACCENT, font=("Segoe UI", 12, "bold"))
        shell = ttk.Frame(root, padding=20)
        shell.pack(fill="both", expand=True)
        header = ttk.Frame(shell)
        header.pack(fill="x")
        ttk.Label(header, text="Flyff Buff Manager", style="Title.TLabel").pack(side="left")
        ttk.Label(header, textvariable=self.status, style="Status.TLabel").pack(side="right")
        ttk.Label(shell, text="Select your game window. Foreground mode pauses when the window loses focus.",
                  style="Muted.TLabel", wraplength=780).pack(anchor="w", pady=(6, 15))
        targetrow = ttk.Frame(shell)
        targetrow.pack(fill="x")
        self.window_menu = ttk.Combobox(targetrow, state="readonly", textvariable=self.selection)
        self.window_menu.pack(side="left", fill="x", expand=True, padx=(0, 8))
        self.refresh_btn = ttk.Button(targetrow, text="Refresh windows", command=self.refresh)
        self.refresh_btn.pack(side="right")
        ttk.Label(shell, text="Buff settings", font=("Segoe UI", 13, "bold")).pack(anchor="w", pady=(18, 8))
        table = ttk.Frame(shell)
        table.pack(fill="both", expand=True)
        self.canvas = tk.Canvas(table, bg=BG, highlightthickness=0, height=210)
        scroll = ttk.Scrollbar(table, orient="vertical", command=self.canvas.yview)
        self.canvas.configure(yscrollcommand=scroll.set)
        scroll.pack(side="right", fill="y")
        self.canvas.pack(side="left", fill="both", expand=True)
        self.table = ttk.Frame(self.canvas)
        self.table_id = self.canvas.create_window((0,0), window=self.table, anchor="nw")
        self.table.bind("<Configure>", lambda e: self.canvas.configure(scrollregion=self.canvas.bbox("all")))
        self.canvas.bind("<Configure>", lambda e: self.canvas.itemconfigure(self.table_id, width=e.width))
        headers = ["On", "Buff / skill", "Key", "Min", "Sec", "Delay (s)", "Next", ""]
        for c, name in enumerate(headers):
            ttk.Label(self.table, text=name, style="Muted.TLabel").grid(row=0, column=c, sticky="w", padx=3, pady=3)
        self.table.columnconfigure(1, weight=1)
        for buff in buffs:
            self.add_row(buff)
        controls = ttk.Frame(shell)
        controls.pack(fill="x", pady=(6, 10))
        self.add_btn = ttk.Button(controls, text="+ Add buff", command=lambda: self.add_row())
        self.add_btn.pack(side="left")
        self.save_btn = ttk.Button(controls, text="Save settings", command=self.save)
        self.save_btn.pack(side="right")
        modes = ttk.Frame(shell)
        modes.pack(fill="x", pady=4)
        self.mode_buttons = [
            ttk.Radiobutton(modes, text="Activate on Start (3s grace)", variable=self.immediate, value=True),
            ttk.Radiobutton(modes, text="Wait full interval", variable=self.immediate, value=False)]
        for w in self.mode_buttons: w.pack(side="left", padx=(0, 18))
        bgrow = ttk.Frame(shell)
        bgrow.pack(fill="x", pady=(4, 4))
        self.background_check = ttk.Checkbutton(bgrow, text="Background mode (experimental — window messages only)", variable=self.background_mode)
        self.background_check.pack(anchor="w")
        ttk.Label(bgrow, text="Compatibility is not guaranteed, especially while minimized. No focus switching.",
                  style="Muted.TLabel", wraplength=800).pack(anchor="w", padx=(20,0))
        actions = ttk.Frame(shell)
        actions.pack(fill="x", pady=8)
        self.start_btn = ttk.Button(actions, text="START", style="Start.TButton", command=self.start)
        self.stop_btn = ttk.Button(actions, text="STOP", style="Stop.TButton", command=self.stop, state="disabled")
        self.start_btn.pack(side="left", fill="x", expand=True, padx=(0,4))
        self.stop_btn.pack(side="left", fill="x", expand=True, padx=(4,0))
        ttk.Label(shell, text="Emergency stop: Ctrl + Alt + F10   •   Stop before typing in game chat.",
                  style="Muted.TLabel", wraplength=780).pack(anchor="w", pady=(3,8))
        ttk.Label(shell, text="Activity", font=("Segoe UI", 11, "bold")).pack(anchor="w")
        self.logbox = tk.Text(shell, height=5, bg=PANEL, fg=TEXT, state="disabled",
                              font=("Consolas", 9), relief="flat", wrap="word")
        self.logbox.pack(fill="x", pady=(4,0))
        if warning: self.log(warning)
        self.refresh()
        root.protocol("WM_DELETE_WINDOW", self.close)
        self.tick()

    def log(self, text):
        self.logbox.configure(state="normal")
        self.logbox.insert("end", f"{datetime.now():%H:%M:%S}  {text}\n")
        if int(self.logbox.index("end-1c").split(".")[0]) > 200:
            self.logbox.delete("1.0", "2.0")
        self.logbox.see("end")
        self.logbox.configure(state="disabled")

    def add_row(self, buff=None):
        if len(self.rows) >= 10: return
        if buff is None:
            used = {row["key"].get() for row in self.rows}
            key = next((k for k in "1234567890" if k not in used), "0")
            buff = Buff("New buff", key, 5, 0, 10, False)
        r = {"enabled": tk.BooleanVar(value=buff.enabled), "name": tk.StringVar(value=buff.name),
             "key": tk.StringVar(value=buff.key), "minutes": tk.StringVar(value=str(buff.minutes)),
             "seconds": tk.StringVar(value=str(buff.seconds)), "delay": tk.StringVar(value=str(buff.delay)),
             "next": tk.StringVar(value="—")}
        widgets = [ttk.Checkbutton(self.table, variable=r["enabled"]),
                   ttk.Entry(self.table, textvariable=r["name"], width=16),
                   ttk.Combobox(self.table, textvariable=r["key"], values=list("1234567890"), width=3, state="readonly"),
                   ttk.Entry(self.table, textvariable=r["minutes"], width=5),
                   ttk.Entry(self.table, textvariable=r["seconds"], width=4),
                   ttk.Entry(self.table, textvariable=r["delay"], width=7),
                   ttk.Label(self.table, textvariable=r["next"], width=10),
                   ttk.Button(self.table, text="×", width=3, command=lambda: self.remove_row(r))]
        r["widgets"] = widgets
        self.rows.append(r)
        self.regrid()

    def regrid(self):
        for i,r in enumerate(self.rows, 1):
            for c,w in enumerate(r["widgets"]):
                w.grid(row=i, column=c, padx=3, pady=5, sticky="ew" if c==1 else "w")

    def remove_row(self, row):
        if self.scheduler.running or len(self.rows) <= 1: return
        for w in row["widgets"]: w.destroy()
        self.rows.remove(row)
        self.regrid()

    def buffs(self):
        try:
            return validate_buffs([Buff(r["name"].get().strip(), r["key"].get(),
                int(r["minutes"].get()), int(r["seconds"].get()), int(r["delay"].get()),
                r["enabled"].get()) for r in self.rows])
        except ValueError as exc:
            raise ValueError(f"Check buff settings: {exc}") from exc

    def save(self, quiet=False):
        try:
            save_settings(self.path, self.buffs(), self.immediate.get())
            if not quiet: self.log("Settings saved.")
            return True
        except (ValueError, OSError) as exc:
            if not quiet: messagebox.showerror("Settings", str(exc), parent=self.root)
            return False

    def refresh(self):
        self.candidates = [w for w in self.backend.windows() if w[1] != __import__("os").getpid()]
        options = [f"{w[2]}  [PID {w[1]} / {w[0]:X}]" for w in self.candidates]
        self.window_menu["values"] = options
        preferred = next((i for i,w in enumerate(self.candidates) if "flyff" in w[2].casefold()), None)
        if preferred is not None: self.window_menu.current(preferred)
        else: self.selection.set("Choose Flyff window…")

    def locked(self, lock):
        for w in [self.refresh_btn, self.add_btn, self.save_btn, self.start_btn, self.background_check, *self.mode_buttons]:
            w.configure(state="disabled" if lock else "normal")
        self.window_menu.configure(state="disabled" if lock else "readonly")
        self.stop_btn.configure(state="normal" if lock else "disabled")
        for r in self.rows:
            for c,w in enumerate(r["widgets"]):
                if c==6: continue
                w.configure(state="disabled" if lock else ("readonly" if c==2 else "normal"))

    def start(self):
        try:
            buffs = self.buffs()
            idx = self.window_menu.current()
            if idx < 0: raise ValueError("Select your Flyff game window first.")
            target = self.candidates[idx]
            if not self.backend.valid(target): raise ValueError("Window closed. Refresh and select again.")
            if not any(b.enabled for b in buffs): raise ValueError("Enable at least one buff.")
            if self.background_mode.get():
                if not messagebox.askokcancel("Experimental background mode",
                    "Try ordinary window messages only, even while another application is active. "
                    "Flyff may ignore these messages. A posted message is not a confirmed buff. "
                    "Use only on servers allowing automation. Stop if unsuccessful. Continue?", parent=self.root):
                    return
            if not self.save(quiet=True): self.log("Warning: settings could not be saved.")
            self.target = target
            self.scheduler.start(buffs, time.monotonic(), self.immediate.get())
            self.locked(True)
            self.status.set("Armed")
            if self.background_mode.get():
                self.log("Armed in experimental background mode. Only target window messages will be posted.")
            else:
                self.log("Armed. Switch to the selected game window. No keys sent outside it.")
        except ValueError as exc:
            messagebox.showerror("Cannot start", str(exc), parent=self.root)

    def stop(self, reason="Stopped by user."):
        was_running = self.scheduler.running
        self.scheduler.stop()
        self.target = None
        self.locked(False)
        self.status.set("Stopped")
        for r in self.rows: r["next"].set("—")
        if was_running: self.log(reason)

    def tick(self):
        try:
            if self.scheduler.running:
                if self.backend.emergency_pressed():
                    self.stop("Emergency stop.")
                elif not self.backend.valid(self.target):
                    self.stop("Target window closed.")
                else:
                    now = time.monotonic()
                    focused = self.backend.focused(self.target)
                    background = self.background_mode.get()
                    if background:
                        self.status.set("Background (beta)")
                        result = self.scheduler.tick(now, True, lambda key: self.backend.post_key(self.target, key))
                    else:
                        self.status.set("Running" if focused else "Paused — focus")
                        result = self.scheduler.tick(now, focused, lambda key: self.backend.send_key(self.target, key))
                    if result:
                        _, buff = result
                        action = "Posted key message" if background else "Sent key"
                        self.log(f"{action} {buff.key}: {buff.name} (activation not verified)")
                    for i,r in enumerate(self.rows):
                        left = self.scheduler.remaining(i, now)
                        if left is None: value = "Off"
                        elif left == 0: value = "Due"
                        else:
                            seconds = math.ceil(left)
                            value = f"{seconds//60:02d}:{seconds%60:02d}"
                        r["next"].set(value)
        except Exception as exc:
            self.stop(f"Input error: {exc}")
        self.root.after(100, self.tick)

    def close(self):
        self.stop()
        if not self.save(quiet=True):
            if not messagebox.askyesno("Unsaved settings", "Settings are invalid or could not be saved. Close anyway?", parent=self.root):
                return
        self.root.destroy()

def main():
    if sys.platform != "win32":
        print("Flyff Buff Manager requires Windows 10 or 11.")
        return
    import windows_input
    root = tk.Tk()
    App(root, windows_input)
    root.mainloop()

if __name__ == "__main__":
    main()
