# Zephyron Auto Sell pilot 0.1.0

**Offline simulation only.** No game access, extension permissions, real keystrokes, merchant interactions, network access, or real sales. Server approval is pending; do not test external automation on a live character until explicit permission is obtained. The existing Chrome beta is unchanged.

## Run
Download `index.html` from this directory and open it directly in Chrome. No installation, account, paid service or local development tools are required.
1. Keep the default 80% threshold and 170 occupied slots (of 200 usable).
2. Choose Successful round trip and Start simulation; watch the nine steps and simulated inventory and Penya.
3. Try Stop during travel, then reset. Try each failure scenario. The run must stop without automatically retrying. To test below-threshold behavior, set occupied slots to 150.
4. Try No eligible junk; the simulation should remain in its starting farming state.

The mock inventory uses 240 total slots minus 40 locked slots. The fixture also marks some items as locked and others as not junk; only eligible marked, unlocked items may be removed in mock sales. All data is synthetic and not read from the game. The 80% default threshold is an adjustable example. The simulation performs one trip per run.

## Development and tests
Run `node --test autosell-pilot/test.cjs` from the repository root; no packages are needed. Logic tests exercise sale verification, wrong character, failure at different checkpoints, Stop, threshold and protected-item safeguards. The tests do not validate any live game behavior.

## Approval gate
Do not add live-game access, deploy this as an automation extension, or expand beyond Zephyron without explicit administrator permission. Any permitted live pilot will still require fresh integration design and supervised reliability testing. Mock success is not proof of live-game compatibility.
