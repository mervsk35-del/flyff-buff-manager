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
