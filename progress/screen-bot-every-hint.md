# Screen bot: every goal hint, and a shop's own name

- `tests/e2e/screen-bot.ts`: `readScreen` taps each ★ line of the opened goal pill and adds its "How:" hint to the rows, then reopens the first line. `upgradeOnMap` accepts a sheet whose title is the shop's own name, and logs why an upgrade fails.

Local runs: 412-en 39 of 45 right (87%), 360-id 51 of 56 (91%), against 59% and 45% on Nightly 49083886025. RT 3★ is not reached yet (`decisions/screen-bot-every-hint.md`).
