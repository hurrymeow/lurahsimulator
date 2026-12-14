# Screen bot: clock jumps, upgrade once, card over Build

- `tests/e2e/screen-bot.spec.ts`: game time between checkpoints by 250 ms clock jumps (`fastForward`) instead of `runFor`; a timing log by phase under `SCREEN_BOT_LOG`.
- `tests/e2e/screen-bot.ts`: `decide` takes the levels the bot upgraded buildings to, and skips an upgrade that is already done; `upgradeOnMap` records the level from the button; a tap on Build taps a covering card away first (`tapPast`).
- `tests/screen-bot.test.ts`: "builds another piece beside an already upgraded one instead of upgrading again".

Local: 360-id 114 of 124 right (92%), RT 2★ earned; 412-en 68 of 84 (81%). Both play the full 20 game minutes in 12.5 minutes of wall time (before: 8 to 11 game minutes in 14). RT 3★ not yet (`decisions/screen-bot-wall-time.md`).
