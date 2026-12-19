# Flyff Buff Manager — v1.1 Background Beta

A portable Windows desktop tool for sending configured number keys at independent intervals. Use only on game servers that explicitly allow keyboard automation. It is not affiliated with Flyff and does not modify game files or memory or bypass anti-cheat.

## Experimental background mode

Stable foreground mode remains the default. Check **Background mode (experimental)** before Start to attempt ordinary Windows messages addressed only to the chosen window; no global input is injected in this mode, no window is brought forward, and no game protection is bypassed. A successful post is only delivery to the message queue, not proof of activation. Some game clients ignore these messages, especially minimized. If it fails, stop and use foreground mode. Never leave the test unattended; queued messages may be processed later by a held/stalled application. This opt-in resets each launch, and the beta shares existing per-user buff settings, so note your original intervals before testing. Do not use on servers prohibiting automation.

Test one buff at a short permitted interval, first with the game visible but unfocused, then minimized. Inspect actual buff state before relying on it. Verify emergency stop and confirm no number is typed into your other active application. This is a test build, not a stable release.

## Getting started

1. Download the Windows ZIP from the repository's **Actions** build artifact or a published **Release**.
2. Extract the ZIP and run `FlyffBuffManager-BackgroundBeta.exe`. No Python installation is required.
3. Open Flyff and select the correct window in the app (refresh if necessary).
4. Set the buffs and corresponding number keys (top-row digits, not numpad).
5. Choose the duration, additional delay and initial activation mode. Click **Start**, then switch to the game window.
6. Click **Stop** or hold **Ctrl + Alt + F10** briefly to stop. Stop before typing in the game chat.

| Default key | Buff | Duration | Delay |
|---|---|---|---|
| 1 | Gift Box | 5m | 10s |
| 2 | Lucky Drop | 5m | 12s |
| 3 | Linked Attack | 5m | 15s |

These are editable example values, not verified game durations. The next deadline is measured from when the keypress was sent, not from confirmed buff activation. Activation is not verified or guaranteed. A 3-second grace period allows switching windows after Start. In foreground mode, when focus is lost, no keys are sent; on return, due buffs are sent once each with a 0.6-second gap (no missed-interval catch-up bursts). Stop before switching characters or using another application in the same game window. In foreground mode, no keys are sent while modifiers or the corresponding key are held. Windows focus checks are best effort; a focus switch at the exact moment of input can still misdirect a key. Do not use unattended. Game clients may reject synthetic input: if so, stop rather than bypass protections.

Settings are stored per Windows user in `%LOCALAPPDATA%\FlyffBuffManager\settings.json`. Activity history is session-only. The executable is unsigned; Windows may show a new-app warning. Verify the source, SHA256 and your own build before running; do not disable system security protections.

## Build entirely in the cloud

The repository uses GitHub Actions standard hosted Windows runners. No paid runners or external services are required. On a public GitHub Free repository standard runners are free under GitHub's usage policies. Keep payment and budget settings configured to prevent charges.

- Commit the files to `main` and open **Actions → Test and build Windows app**.
- Wait for testing and packaging, then download the artifact **FlyffBuffManager-BackgroundBeta-Windows** at the bottom of the run summary.
- Extract that outer artifact and the Windows ZIP inside.
- Test the app on a Windows computer with Flyff.
- The beta workflow never publishes a release. Test before merging or publishing.

Development uses Python 3.12 and standard-library Tkinter and ctypes. The only build dependency is PyInstaller. To run the platform-neutral tests in a cloud development environment:

```sh
python -m unittest discover -s tests -v
```

## Acceptance checklist before publishing

- [ ] Windows build and automated tests pass.
- [ ] Open unsigned binary from verified artifact on Windows 10/11.
- [ ] Test the number keys in a harmless selected window (e.g. Notepad).
- [ ] Verify different 5–10 second test intervals, first activation mode and focus pause.
- [ ] Verify Stop and emergency hotkey; no further input after Stop.
- [ ] Confirm saved settings survive restart.
- [ ] Verify permitted in-game activation using short supervised tests, then normal 5-minute settings.
- [ ] Verify no input reaches other windows during normal focus changes.
- [ ] Share the verified release link, not a development artifact.
