# Zephyron Auto Sell pilot 0.2.1

**Offline simulation only.** No game access, extension permissions, real keystrokes, merchant interactions, network access, or real sales. Server approval is pending; do not test external automation on a live character until explicit permission is obtained. The existing Chrome beta is unchanged.

## Run
Download `index.html` from this directory and open it directly in Chrome. No installation, account, paid service or local development tools are required.

1. Keep 80% threshold and 195 occupied slots (of 240 total).
2. Choose Successful round trip and Start simulation. Watch the countdown, nine steps, and mock inventory and Penya.
3. Try Stop during travel, then Reset. Try each failure scenario. The run must stop without automatically retrying or taking further steps.
4. To test monitoring, set occupied slots to 182, start, wait for the first check, and click **+10 mock junk**. The next scheduled check should trigger the trip. The no-junk case keeps monitoring until Stop.
5. Try a 1-second teleport confirmation timeout. The mock teleport requires 2 seconds, so the test must stop before assuming arrival. Restore defaults with Reset.

## Timing settings
All values are adjustable whole seconds, intended for accelerated offline tests, not real travel-time estimates.

| Setting | Default | Range |
| --- | ---: | ---: |
| Inventory check interval | 3 s | 1–300 s |
| Teleport confirmation timeout | 10 s | 1–120 s |
| Merchant and shop timeout (each) | 5 s | 1–120 s |
| Sale verification timeout | 5 s | 1–120 s |
| Return trip timeout | 15 s | 1–120 s |
| Auto Hunt restart timeout | 5 s | 1–120 s |

Mock response delays are fixed: teleport 2s, merchant 1s, shop 1s, sale confirmation 2s, return 4s and hunt restart 1s. A missing or late response stops the run with a diagnostic; no retry or catch-up actions. Stop cancels pending work; it does not undo already committed mock changes. If the browser suspends the page past a confirmation deadline, the pilot treats that as a timeout. No background operation is guaranteed.

The mock inventory uses 240 total slots; up to 40 of the occupied items are locked against selling. Locked items are included in occupied slots. At 195 occupied, 45 slots remain. The fixture also marks some items as locked and others as not junk; only eligible marked, unlocked items may be removed in mock sales. All data is synthetic and not read from the game. The 80% default threshold is adjustable. Inventory checks repeat while monitoring, but each run performs at most one round trip. Activity history is limited to the latest 200 entries.

## Development and tests
Run `node --test autosell-pilot/test.cjs` from the repository root; no packages are needed. Tests cover workflow, protected items, deadlines, repeat checks, stop behavior and UI event wiring using a simulated DOM/clock. These tests are not real-browser or live-game validation.

## Approval gate
Do not add live-game access, deploy this as an automation extension, or expand beyond Zephyron without explicit administrator permission. Any permitted live pilot will still require fresh integration design and supervised reliability testing. Mock success is not proof of live-game compatibility.
