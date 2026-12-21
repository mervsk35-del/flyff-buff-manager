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

## Supervised World Map navigation v1.3.2
A live screenshot shows the in-game map's Bolpor search result as **Shop, 70 m**, with flag coordinates **3832, 4357**. The extension now tests native map navigation, not coordinate-based simulated movement or merchant interaction.

1. Stop buffs and the game's Auto Hunt. Keep Zephyron visibly in Darkon 2.
2. Inspect Zephyron, click **Open World Map**, and inspect again. If the map is already open, skip the M action.
3. Press **Search Bolpor** if its verified map field is empty or contains another query; inspect again. If needed, type Bolpor manually in that exact field.
4. Inspect the result. A unique Bolpor shop result within 200 metres and no current flag is required for **Navigate to Bolpor**. Click once and inspect again. Observe whether Zephyron actually walks.
5. If a flag for Bolpor is already set, the pilot blocks another navigation click. Observe the character or use **Stop map route** (if enabled), verify it stops/clears the flag, and inspect again. An unrelated/unreadable flag requires manual clearing.
6. Watch the shop distance decrease. Within five metres the diagnostic says nearby, not arrival confirmed; visually verify Zephyron is next to Bolpor. If movement fails or labels are not recognized, stop the test.

The 200 m distance cap and 5 m nearby threshold are conservative pilot defaults, not known game ranges. Flag coordinates are from the user's screenshot, used only to verify a route before allowing Stop; the extension does not click map coordinates or infer arrival. The result click is one ordinary DOM action; the game controls movement. A new inspection is needed between steps. Automatic selling, interaction with NPCs, and return travel are not implemented. No live compatibility is claimed until user testing.

## Supervised Bolpor Trade v1.3.3
Live screenshots confirm the map reported Bolpor at 3 metres and that the NPC's 3D label was not exposed as a detectable DOM label. Clicking the NPC manually opens a dialogue that exposes Bolpor and Trade. The new pilot opens that dialogue's Trade button, not the 3D NPC itself.

1. Before opening any shop, manually check the game's inventory and turn its built-in Auto Sell junk toggle OFF. The native toggle may automatically sell marked junk when a shop opens; the pilot does not control or detect its state. Close inventory afterward.
2. Stop buff automation, keep Zephyron visible beside Bolpor, and click Bolpor manually. The dialogue should show Bolpor twice, Trade, Introduction and Goodbye.
3. Inspect Zephyron. Check the acknowledgement that Auto Sell is off, then click **Open Bolpor's Trade** within 30 seconds.
4. Inspect again to see whether Bolpor's shop and the inventory have been structurally verified. Send a screenshot of the game windows and diagnostic. The pilot makes no Sell junk click, and does not automatically interact with the 3D NPC.

Trade requires a unique visible Trade button inside the verified Bolpor dialogue, no conflicting map/shop/inventory, and a fresh one-use authorization with the Auto Sell acknowledgement. Shop and inventory checks are read-only. A successful DOM click is not proof that the shop opened. If labels or layout differ, the pilot fails closed. No fixed coordinates or game-internal APIs are used.

## Supervised marked-junk sale v1.3.4
The live v1.3.3 screenshot confirms the shop and inventory are recognized, with 195 / 240 slots (40 locked) and 147,509,256 Penya. These are historical observations only; the sale uses a fresh game UI reading.

1. Stop buff automation and the game's Auto Hunt. Select Zephyron in Darkon 2. Keep the native Auto Sell junk toggle OFF.
2. Open Bolpor's shop and review **all** junk-marked items, including off-screen inventory rows. Unmark anything valuable, and protect items with the in-game lock controls. The extension does not inspect item identities, undo junk marks, or independently verify which items are marked.
3. Inspect Zephyron. The pilot requires verified Bolpor shop, Zephyron inventory, a unique visible Sell junk button, readable slot totals and matching shop/inventory Penya balances. If the controls are disabled, do not force the sale.
4. Tick both acknowledgement boxes (Auto Sell off and all junk marks reviewed), then explicitly click **Sell marked junk once**. The native game command may sell every marked eligible item immediately; there is no undo provided by this extension.
5. Inspect again after the UI updates. Compare before/after occupied slots and Penya. A decrease in occupied slots, increase in Penya, and unchanged capacity/locked-item count are consistent with a sale; they are not item-level proof or confirmation of protected-item preservation. If unchanged/unverified, do not retry until checking the game manually.

This is exactly one sale dispatch per loaded game document; no confirmation dialogs are auto-accepted, no individual items are clicked, and no automatic retry, repeated sale, return, or background workflow is implemented. The game itself determines which marked items get sold. Refreshing the game ends the current pilot session and its in-memory before/after record.

## Inventory capacity correction v1.3.5
Locked means protected occupied items, not unavailable inventory slots. All 240 slots count toward capacity; at 195 occupied, 45 remain, and occupancy is 81.25%. Validation accepts occupancy up to total capacity. The original assumption that the locked indicator cannot exceed occupancy was disproved by the v1.3.6 live result and corrected in v1.3.7 below. Both simulator copies use the same 240-slot model. The live pilot displays free slots and the game's locked indicator separately. No change to the one-shot sale guard.

## Wallet parser correction v1.3.6
The live screenshot for v1.3.5 showed matching shop and inventory Penya balances but the sale remained disabled. The shop has many visible item prices ending in Penya, which the old full-panel parser treated as competing wallet readings. This version scopes the shop reading to the unique "Your Penya" label and its nearest containing balance region. If that region lacks a unique valid number or the inventory balance differs, selling remains disabled. The diagnostic now reports the individual inventory balance, labelled shop balance, and slot reading on reconciliation failure. This parser change does not relax sale confirmations or the one-click limit. Live confirmation is still required.

## Post-sale verification correction v1.3.7
The user confirmed a live sale of 162 junk items for 112,000,177 Penya. The screenshot shows 195 to 33 occupied slots, 147,509,256 to 259,509,433 Penya, and a stable displayed 40 locked indicator. This proves that the displayed locked count can exceed the number of occupied inventory slots; its exact accounting scope is not established. Free capacity is 240 minus occupied (207 after the sale). We validate the locked indicator independently against total capacity, do not subtract it from free capacity, and do not infer specific locked item identities from it. The immediate post-click result now says awaiting inspection rather than unverified. No retry or second sale is needed to validate the already-observed live result. Updating/reloading the extension resets the session's in-memory before/after record.

## Supervised Azria return shortcut v1.3.8
The user clarified that Azria is not a Teleport-menu destination for this return trip: hotbar key 5 directly activates the Azria teleport. This pilot uses one ordinary Digit5 keydown/keyup pair, only after a fresh inspection and explicit confirmation of the assigned shortcut and any cost/consumable.

1. Update to v1.3.8 and refresh the Zephyron tab. Stop buff automation and Auto Hunt. Remain in Darkon 2, close the shop, inventory, map, other dialogs and chat.
2. Verify hotbar key 5 is assigned to the direct Azria teleport. Inspect Zephyron.
3. Confirm the shortcut and any cost using the checkbox, then click **Return to Azria (5)** within 30 seconds. It sends key 5 once, never retries automatically, and blocks another return attempt within the same loaded game document.
4. Visually confirm arrival and send a screenshot of Azria and the World Map if possible. The extension does not verify the arrival or resume Auto Hunt yet. No new sale is necessary.

The game title, visible foreground target, fresh one-use inspection, no detected open dialog or editable field, and stopped extension buff run are required. The shortcut assignment and starting location are user-confirmed, not independently read by the pilot. Tests use simulated events only; compatibility and arrival require the user's live test.


### v1.3.9 — supervised Azria farming route

After confirmed arrival in Azria, keep Zephyron on foot; stop the buff scheduler and in-game Auto Hunt. Select the Zephyron tab, inspect, and use Open World Map if the map is closed. Inspect again, confirm Azria/on foot/Auto Hunt off, then use Search Ghost King and inspect. The extension enters the full name and checks a unique exact Ghost of the Forgotten King result with the Lv.113 monster distance line. It does not select Giants or Princes, click map pixels, or infer a destination from cursor coordinates. Use Walk to Ghost King within 30 seconds of inspection. It requests the built-in map route once per loaded document, with no automatic retry. If moving, keep the map open and use the game's native Stop button if required. Inspect again when the route ends; a distance of 5 m or less with no flag is proximity evidence, not proof of arrival. The screenshot showed a 3 m distance at the intended destination. Starting in Azria, ground mode and Auto Hunt off are user-confirmed, not independently validated. Flight (F9), landing, Auto Hunt activation, route persistence and unattended operation are not implemented in this version. Do not reload while moving. No change to buff scheduling or sale logic. Test only where permitted.


### v1.4.0 — supervised built-in Auto Hunt resume

Once Zephyron has arrived at the normal Lv.113 Ghost of the Forgotten King area, stop movement, stay on foot, close World Map and any other dialogs, stop the extension buff scheduler, and confirm the key 6 shortcut and existing level 113–113 hunt settings. Inspect, confirm, then click Open Auto Hunt (6). Inspect the Auto Hunt panel again at its top. A single Start control must be inside the recognizable Auto Hunt panel and its Stopped status box with the text "Start hunts around where you stand." The bottom HUD START is not used. Click Start Auto Hunt once; inspect again to see whether the exact Fighting Ghost of the Forgotten King status and Pause/Stop controls are visible. No second start attempt per loaded page, no click of Pause or Stop, no automatic retry, and no changes to hunt settings, centre, range, monster levels, skills or buff scheduler. Location, ground mode and settings are user-confirmed, not independently validated. Scroll to the top of the Auto Hunt panel if needed. Close it manually and restart the separate buff scheduler only after verifying actual hunt activation. Full unattended selling cycle and automatic map close remain unimplemented. Use only on the approved Zephyron test character.


### v1.4.1 — supervised Bolpor scene click feasibility test

Stand next to Bolpor (on foot), stop movement and Auto Hunt and turn the game's Auto Sell off. Close the shop, inventory, all menus and chat; adjust the camera so Bolpor is visible and distinct. Stop the extension buffs. Inspect Zephyron, confirm the conditions, then click Capture Bolpor view. The extension uses Chrome's existing activeTab permission to capture the visible tab locally; the preview is held only in popup memory, not uploaded or stored. Click the centre of Bolpor in the captured preview within 20 seconds without changing character, location, camera or viewport. The extension sends one ordinary pointer/mouse click sequence to the unobstructed game canvas at that normalized location. Inspect for a verified Bolpor dialogue; Trade remains a separate supervised action; no sale or other action is sent. The capture is single-use and expires; once an event sequence has been attempted, no further attempts per document. If the game requires trusted input, ordinary content script events may not work; this pilot does not use debugger input, network endpoints, hidden state or evasion. The user chooses the visual target; automatic visual recognition and unattended NPC interaction are not implemented. Actual dialogue activation must be tested live. 

### v1.4.2 — calibrated local Bolpor visual recognition

This pilot builds on the confirmed ordinary NPC canvas click. It uses a local, camera-dependent template rather than an automatic object detector or a fixed screen coordinate. Stand beside Bolpor on foot in Darkon 2 with Auto Hunt, in-game Auto Sell and extension buffs off. Close all game panels and chat; zoom and rotate so Bolpor and his name are clearly visible and stationary. Inspect Zephyron and confirm the conditions. Click Calibrate Bolpor, select the top-left and bottom-right corners of a tight rectangle around Bolpor and his name, then select the torso inside it. This calibration does not click in the game. A small 16×16 RGB sample grid, rectangle dimensions and relative interaction anchor are saved in chrome.storage.local; the full screenshot is not stored or sent to a server.

Inspect again and click Find & interact. The extension captures a fresh visible tab view, searches the screen locally at several nearby scales, and rejects low-detail, weak or ambiguous matches. A high numerical similarity is not a probability or proof of NPC identity. On a strong unique match it sends the previously tested canvas click sequence once at the matched relative anchor (not the calibration's absolute coordinates); inspect again for Bolpor dialogue. If uncertain, no click is sent. Keep the camera angle, lighting and zoom similar; recalibrate if the appearance changes. Clear calibration removes the local template; Manual preview test is still available. No additional Chrome permissions or external services. Neither the matcher nor the synthetic click is independently verified in the live game by the developer; camera changes, animation, occlusion or similar NPC appearances may cause failure or misidentification. All tests remain supervised, Zephyron-only, no automatic retries or sales, no anti-detection methods, and the complete auto-sell cycle is not connected yet.

### v1.4.3 — full-only inventory monitoring pilot

Assign key 7 to Inventory and verify it opens/closes the panel. Keep the game's own Auto Sell option off. On Zephyron's active game tab with all other dialogs and chat closed, confirm the shortcut and start Inventory Monitor. Default interval is 20 minutes (selectable 5/10/20/30/60). Check now allows a supervised immediate test; otherwise the first check runs after the selected interval. The monitor reads only the visible, structurally identified Zephyron inventory slot total, independently of shop or Penya. Full means occupied == capacity (240/240 at present); locked is an indicator, never extra reserved space. If it opened a partial inventory, it sends key 7 once more and verifies closing; if the user had it open beforehand it leaves it open. If full it leaves the inventory open, stops the monitor and the extension buff scheduler for Zephyron (if running), and reports a supervised handoff. Stop the game's Auto Hunt manually. All live native Sell junk actions now require a full inventory, matching shop and inventory Penya readings, review of junk marks, Auto Sell off and one explicit sale click. A partial inventory cannot trigger the native sale. No repeat trips or retry sale if results are unchanged. No automatic teleport, NPC interaction, sale, or return is initiated by the monitor in this version; those are separately supervised. If an inactive tab is found, that check is skipped until the next interval. Other unsafe or unreadable states, including hidden/minimized game, fail closed and stop the monitor; close the inventory manually if needed. Keep the game visible and active for reliable checks. Chrome scheduling can delay checks. The monitor is session-only, stops on reload or restart, and is scoped to Zephyron. Concurrent buff dispatch is held during checks, and key 7 cannot be used for buffs on Zephyron while monitoring. Use only with server permission.

### v1.5.0 — integrated Zephyron Auto Sell pilot

Start at the Ghost of the Forgotten King farming spot in Azria on foot, with the native Auto Hunt configured for Lv.113–113, game Auto Sell junk OFF, key 4 Teleport, key 5 Azria (accept any actual teleport cost), key 6 Auto Hunt, key 7 Inventory and M World Map. Calibrate Bolpor in v1.4.2 or the current calibration controls, and review the game's junk marks; only those marked junk items may be sold. Use keys 1–3 for buffs, not any travel/inventory shortcuts. Enable Inventory Monitor, select 20 minutes, tick Enable integrated Auto Sell cycle and the explicit consent checkbox; Start monitor. Check now is available for a supervised first test. A partial inventory is never a sale trigger. A full verified inventory pauses Zephyron's buff scheduler and starts the integrated cycle.

The cycle verifies each visible UI transition: close full inventory, open and stop native Auto Hunt, close its panel, open Teleport, select free Darkon 2, travel, search and route to Bolpor, wait for proximity with no route flag, close map, match the locally stored visual template and click once, verify Bolpor dialogue, open Trade, recheck full inventory and matching Penya readings, click native Sell junk once, verify occupied slots decreased and Penya increased while the locked indicator and capacity remain unchanged, close Shop and inventory, send key 5, locate exact ordinary Lv.113 Ghost of the Forgotten King within plausible Azria distance, walk and wait for proximity with no route flag, close map, open Auto Hunt, click Start once, verify exact Fighting Ghost of the Forgotten King status, close Auto Hunt, restore the prior Zephyron buff schedule if active before sale, and restart the inventory timer. A verified Close control is clicked only if unique within its game panel. If not identifiable, the cycle pauses with instructions to close that specific panel manually and Resume cycle; do not move or change camera. This closing/stop sequence and integrated round trip have not been tested in the live game yet.

All action intents are recorded before dispatch, with no automatic retry after an unknown outcome, unchanged sale, wrong target, unverified state, or timeout. A visual match is not a guarantee of identity, so the actual Bolpor dialogue and shop must still be verified. Stop cycle cancels future actions, not movements already initiated or sales already completed; use the game's own Stop route / Stop Hunt controls to halt those if necessary. Keep the Zephyron tab active and visible during all actions; Chrome alarms can be delayed. The cycle is session-only and stops on reload, navigation, or browser restart. Walking only; no flight, background/minimized full cycle, anti-detection behavior, or multi-character support. No game settings altered or non-junk sale path introduced. Test supervised on permitted Zephyron only. 


### v1.5.1 — inventory hotbar label correction

The visible Inventory shortcut label alone does not prove that the inventory panel is open. The monitor distinguishes it from the visible inventory panel controls (Sell junk, Sort, Lock, Junk or a structurally identified panel), opens key 7 when the scene is clear, and verifies closing even when the shortcut label remains. Genuine unreadable inventory panels still stop without pressing a key or initiating a sale. No changes to full-only selling, character restrictions, or the cycle safeguards. To preserve local settings/calibration, update the files inside the same unpacked extension directory, reload it in chrome://extensions, then refresh the game and restart monitoring. Live confirmation required.


### v1.5.2 — actual inventory Close control

Key 7 opens the inventory but does not toggle it closed in the live client. The partial-inventory monitor, full-inventory cycle start, and post-sale closure now click the unique native Close control scoped to the verified Zephyron inventory panel. The monitor still verifies that the panel disappeared and stops if the control is missing or ambiguous. The integrated cycle pauses for manual closure at verified full/after-sale checkpoints if the Close control cannot be identified. No second key 7 is sent to close inventory. Full-only sale and all other guards are unchanged. Update in-place to preserve calibration; live Close-button verification is still required.


### v1.5.3 — stale World Map route after teleport

The live Darkon 2 test showed a previous Azria route flag still present at 17,917 m. Search intentionally requires no flag, so this prevented the Bolpor search. At the integrated post-teleport town/farm search checkpoints only, the extension now detects one unambiguous remote flag over 2,000 m, verifies the map Stop control, clicks once, then waits for no flag before searching. If Stop cannot be verified, it pauses for manual Stop and Resume. Local/unknown routes are not automatically cleared. Same strict full-only sale and verified destination checks. Update in-place to preserve calibration; live route clearing remains to be tested.

### v1.5.4 — Bolpor recognition recovery
If visual matching fails before any NPC click, pause at the verified arrival checkpoint rather than abandoning the cycle. While paused, keep Zephyron beside Bolpor, adjust the camera to expose the NPC, or manually open only Bolpor's dialogue. Resume cycle; it re-inspects the current UI and either re-runs recognition or proceeds to the verified Bolpor Trade button. The visual confidence threshold is unchanged; unknown or occluded targets are never clicked. A dispatched interaction with unverified outcome is not retried. Full inventory, sale, and identity checks remain unchanged. The existing 25-minute cycle limit still applies, including a pause.

### v1.5.5 — Multiple Bolpor calibration views
Add up to three clear, distinct views of Bolpor, including the camera angle and zoom typically seen after walking to the shop. Existing single-view calibration is preserved and counts as the first saved view. Stand still, close dialogs, inspect Zephyron and confirm the NPC conditions before adding each view. Each view stores the same compact local calibration as before. Recognition checks all views using the existing confidence thresholds and refuses ambiguous or spatially conflicting matches. No automatic camera control or OCR is implemented; a fully hidden NPC still requires a camera adjustment or manual dialogue recovery. Clear all views to replace the collection.

### v1.5.6 — Browser-element NPC investigation
A read-only inspection of visible DOM labels named Bolpor is added to the existing Inspect Zephyron button. With the World Map and other dialogs closed, a uniquely verified, unobstructed interactive element named Bolpor may be clicked once after explicit NPC confirmation. The test does not access hidden game state, use camera capture, click the canvas, open Trade, or sell anything. The element must remain the same between inspection and click. If no exact visible element exists, Bolpor may be rendered entirely inside the 3D canvas. A successful dialogue must be verified live before integrating this alternative into the cycle.

### v1.5.7 — Local OCR pilot (no camera calibration)
Use the packaged ZIP which contains Tesseract.js 7.0.0, WebAssembly, English model and licenses. Source-only GitHub archive requires bundling the assets using package-ocr-assets.sh on a Linux cloud build machine. Chrome 116+ required for the extension offscreen OCR worker. Captures are processed locally, not uploaded; all executable code and the language model are packaged. The browser requires the updated offscreen permission and WebAssembly CSP.
Stop all automation and stand by Bolpor with the full name visible. Inspect, confirm the NPC conditions, and choose Test OCR & interact once. It checks a bounded central scene region for one exact standalone high-confidence Bolpor name, then attempts one click just below its bounding box. Verify the dialogue visually and by inspection. The click offset is a heuristic, not verified NPC model geometry. No sale in the supervised test. If OCR misses or is ambiguous, no click is sent. During the integrated cycle, the default Use local OCR checkbox removes the calibration requirement and uses the same recognition via an offscreen document at the arrival checkpoint; the dialogue must be confirmed before Trade, and the full inventory checks and native Sell junk verification are unchanged. A failed recognition pauses for manual recovery. A dispatched interaction is not automatically repeated. The game tab must remain active and visible. This is an experimental build: synthetic OCR and logic tests passed, but live game recognition and MV3 browser packaging require live validation.

### v1.5.8 — OCR test button activation fix
The OCR test no longer requires an existing popup-local inspection nonce or the preceding Inspect Zephyron action, which can be lost when Chrome closes its popup. The button displays a specific reason when disabled and makes a fresh read-only inspection immediately on click. The worker still verifies the Zephyron tab, explicit confirmation, no running monitor/buffs/cycle, a fresh page nonce, and a ready scene before capturing; previous click attempts still require a page reload. The test result is displayed directly below the OCR button. No change to OCR matching or integrated sale logic.

## v1.5.9 OCR gold-text refinement beta
Retains the original full-scene check. If it cannot find a unique exact
high-confidence label, a bounded central gold-text scan may propose an exact
name at lower confidence. This proposal never clicks. A separately enlarged,
isolated gold-text region must independently pass the original exact standalone
85% confidence guard. Multiple proposals or weak confirmation stop the test.
No fixed NPC position or saved camera calibration is used; recognition still
requires a visible name near the centre of the scene. Native Tesseract testing
on the provided screenshot recognized the isolated label; the bundled browser
OCR has not been verified on the live game. Existing one-click guards remain.

## v1.5.10 — arrival-based interaction beta (Zephyron)
Select the exact Bolpor shop in the World Map and wait until its distance is
0–3 m and the route flag is absent. Leave the map open. Stop buffs, Auto Hunt,
inventory monitoring and integrated automation, and turn off the game's own
Auto Sell. Confirm NPC conditions and run **Test arrival & interact once**.
The extension checks proximity, closes the verified World Map control, and
makes one estimated canvas click at normalized viewport position (0.539, 0.49),
based on the supplied arrival screenshot. The coordinate is an assumption,
not NPC detection; proximity cannot identify the NPC's screen location. No
OCR, screenshot capture or saved camera template is used for this mode.
It verifies the exact Bolpor dialogue and Trade control before marking the
test successful. The supervised test never clicks Trade or Sell junk. If
the estimate misses, no automatic retry is sent. Refresh for a fresh supervised
attempt; do not move the character/camera while a test is running.
A successful supervised dialogue test is required before the integrated
arrival mode can start. In the integrated cycle, a fresh same-cycle arrival
checkpoint is required, and only one estimated click is sent. A missed
dialogue pauses the cycle; Resume will proceed only after the user manually
opens the verified Bolpor dialogue. Full-inventory, native Sell junk,
shop identity, balance and inventory checks remain unchanged. OCR and
calibration are optional alternative modes. Live click placement remains
unverified.

## v1.5.11 — hybrid arrival + focused game OCR beta
Use Zephyron with Auto Hunt, buffs, monitor, integrated cycle and in-game Auto
Sell off. Open World Map, select the exact Bolpor shop result and wait for 0–3 m
with no flag. Leave map open. Confirm NPC conditions and click **Test hybrid &
close popup**. The extension verifies arrival and closes the native map, then
acknowledges the queued service-worker job; the popup closes itself. The worker
checks Chrome popup contexts, the selected game window focus and the ready,
focused game document for four continuous seconds. It then captures once,
runs the bundled local offscreen OCR, requires a unique exact high-confidence
name, rechecks popup closure and the original viewport, and sends one click.
No fixed coordinate fallback, no Trade or sale during the test. Reopen the
popup after 30–45 seconds to read the saved result. Reopening too early or
switching windows can abort the test; no automatic retry. Actual FPS is not
measured; the 4-second focus wait is an experimental recovery interval.
Hybrid integrated mode requires its own successful dialogue test; a legacy
arrival or OCR success is insufficient. Integrated mode uses the same focus
and capture guards following a fresh arrival checkpoint, and pauses for manual
verified Bolpor dialogue if OCR or the click is unsuccessful. Full-inventory,
shop identity, native Sell junk, sale verification and return to farming
checks remain unchanged. Automated fixtures passed; live Chrome FPS recovery
and bundled OCR recognition still need testing.
