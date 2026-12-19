# Screen bot: pass over a full new building

- `tests/e2e/screen-bot.ts`: a build that finds no road-fed tile marks the building full for 6 actions even when none is owned; `decide` passes over a full new building (not a combo piece) and takes the next name on screen.
- `tests/screen-bot.test.ts`: with PAUD full, the bot builds (upgrades) Rumah.

Nightly 50544040746 after #536: 412-en passed, its first screen-bot pass; 360-id lost 11 rounds to PAUD. The local 360-id run of this branch stalled on Rapat Malam, the open start-map item (`decisions/screen-bot-full-skip.md`).
