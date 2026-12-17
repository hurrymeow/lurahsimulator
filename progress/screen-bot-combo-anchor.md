# Screen bot: combo anchor, levelled piece, doubled piece

- `tests/e2e/screen-bot.ts`: `upgradedAt` keeps where a building was upgraded and placement anchors on it; `decide` never rebuilds the piece a line wants at a level, and anchors a doubled piece (Wifi Tower, Wifi Tower) on the one owned; `SCREEN_BOT_TAPS` logs placement taps for one building.
- `tests/screen-bot.test.ts`: the levelled Warung is not rebuilt; a second Wifi Tower goes beside the first.

Local: 360-id reaches RT 3★ at 12.3 min (83% right); 412-en 89.7% right, 54 of 55 residents on the wall; an earlier run had 412-en at RT 3★ in 7.9 min, under the band's floor (`decisions/screen-bot-combo-anchor.md`).
