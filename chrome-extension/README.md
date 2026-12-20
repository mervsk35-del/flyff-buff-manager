# Flyff Buff Manager — Browser Beta

Experimental Chrome extension restricted to https://echoesofmadrigal.com/play/next/ and its descendants. It only dispatches normal, untrusted browser KeyboardEvents within the selected top-level game document. It does not modify game code or memory, simulate trusted input, bypass protections, collect credentials, or transmit data to an external server. Only use where the game's rules allow automation.

## Install and test
1. Extract the ZIP. Keep the extracted folder.
2. Open Chrome and enter chrome://extensions in the address bar.
3. Enable Developer mode, choose Load unpacked and select the extracted folder containing manifest.json.
4. Open or refresh the Flyff play page. Pin the extension from the puzzle-piece menu.
5. Stop the desktop app. Open the extension **from the game tab**. For the first test, enable just one buff, use a 30-second or longer total interval, leave Activate immediately on Start checked, and press Start.
6. Check actual in-game activation first while visible. If it works, switch to another application while the buff can be recast and see whether reactivation works. Test minimizing separately. Click the extension from any tab and press Stop. Stop before typing in game chat.
7. If the game does not accept the synthetic events, stop. Do not attempt to bypass game or browser restrictions. Use the verified desktop foreground mode instead.

The popup reports message dispatch, not successful activation. No global keyboard input or window switching. Chrome alarms can be delayed, especially if the browser suspends a tab or the PC sleeps; intervals are estimates. Closing/reloading/navigating the selected game tab or restarting Chrome stops the session, and short-lived messages expire. The game must handle ordinary DOM events in the top-level page for this experiment to work; embedded frame or trusted-only input may not work. The extension uses local storage for settings and session storage for running state. Remove the extension at chrome://extensions to uninstall. This beta is not published on the Chrome Web Store.

## Cloud tests
Run `node --test core.test.mjs`. These tests validate configuration and timer math, not actual in-game compatibility.

## Integrated Zephyron pilot v1.3.0
This branch retains the existing buff manager and adds an Auto Sell section. The user reported administrator approval for supervised Zephyron testing; confirm the scope of permission before running any game automation. The extension's Auto Sell live check is intentionally limited to one user-triggered Teleport-menu key event and a read-only diagnostic; it contains no automatic merchant interaction, teleport travel, selling, movement, or return automation. The simulator is entirely offline.

1. Stop and disable the old beta in Chrome to avoid duplicate input. Do not remove your existing installation or settings.
2. Download and extract this branch archive, then Load unpacked and select the archive's `chrome-extension` folder (the folder containing manifest.json). Pin the pilot. Refresh Zephyron's game tab after installing.
3. Open the pilot, choose Open simulator, and test the existing v0.2.0 deterministic timing controls.
4. For the live check, select Zephyron's visible game tab. Stop the pilot's buff timers and any other automation, confirm key 4 is bound to Teleport only, and close all dialogs and chat. Click Inspect Zephyron. Only the exact Zephyron title on the configured game origin is accepted. The diagnostic reports a canvas flag and a small allowlist of visible labels; it does not read arbitrary page text or private game data.
5. If ready, click Test key 4 once within 30 seconds. The extension dispatches ordinary keydown/keyup events once to the canvas; if rejected or the wrong interface opens, stop. Check whether the Teleport menu opened. Click Inspect Zephyron again to see whether the visible menu labels are recognized. Do not choose Travel as part of this test. A dispatch is not proof of menu activation. No sale or character movement is automated.
6. Send the observed menu result and diagnostic labels for the next integration stage. Keep all other Flyff tabs untouched by the Auto Sell pilot.

The title check is an identity safeguard, not server-side identity authentication. Visible DOM labels may be incomplete if drawn in the game canvas. Live checks intentionally reject minimized tabs, editable fields, detected open dialogs, stale probes, and concurrent buff runs. The original buff functionality is unchanged in scope; do not use it without applicable permission. The new controls must be tested in real Chrome before declaring them compatible with the game.

Cloud tests: `node --test chrome-extension/*.test.mjs` and `node --test autosell-pilot/test.cjs` from repository root. These tests cover simulated logic, integration checks and guarded input behavior, not Chrome/game execution.

## Supervised teleport pilot v1.3.1
The user's live v1.3.0 screenshot confirmed the menu key worked and the read-only diagnostic detected Teleport, Towns, Darkon 2 and Travel. This update adds two separate explicit controls, **Select Darkon 2** and **Travel to Darkon 2**. No merchant, inventory sale or return automation is included.

1. Stop existing buffs and any other automation. Update the pilot folder and reload it from chrome://extensions, then refresh the Zephyron tab.
2. Keep Zephyron visible, open Teleport using the existing one-shot menu test or manually.
3. Inspect Zephyron. If the exact list and Travel button are identified, click **Select Darkon 2** within 30 seconds.
4. Inspect again. Verify the right details pane says Darkon 2, TOWN, and Fee Free. Only when the separate destination detail and free fee are verified does the Travel button become available.
5. Click **Travel to Darkon 2** once if the details are correct. Check the actual game for the arrival. A dispatched click is not proof of success. Do not retry repeatedly; if a control is disabled or the menu does not respond, report the diagnostic screenshot.

The content script requires a unique visible Travel button, the named destination list, separate verified destination details, a free fee, Zephyron's title and correct site, no enabled buff run or focused editable field, and a fresh one-use inspection authorization. It uses ordinary DOM click only, with no coordinates or fallback. Live game DOM structure may differ from test fixtures, in which case the pilot fails closed. The simulator remains unchanged.
