# Screen bot: a run is not spent drawing frames; upgrade once, then build beside

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-every-hint.md` (#525).

## What the Nightly showed
Nightly 49244130871 (main at 54a2fa0, the first with #525): 360-id 69 of 79 right (87%), 412-en 72 of 81 (89%), no RT 3★, both on the 14-minute wall clock.

## Measured: where the wall time went
A timing log by phase (under `SCREEN_BOT_LOG`) on main's harness, both runs about 12.9 minutes: game time 714 to 717 s, reading the goal 30 to 33 s, reading cards 9 to 10 s, screenshots 8 to 9 s, building 6 to 8 s. So 93% went to `page.clock.runFor`, which steps the fake clock frame by frame and draws about 60 frames a clock second.

## Fixed
- **Game time.** The game steps at most 250 ms a frame (`src/app.ts`). Between checkpoints the harness now jumps the clock 250 ms at a time (`page.clock.fastForward`), which moves the game as far and draws 4 frames a clock second. The next run's game time took 98 to 140 s, and both runs reached the 20-game-minute cap within 3.4 to 4.6 minutes of wall time.
- **Upgrade once.** With time to spare, both runs reached Sayur Segar, upgraded the Warung, and then kept choosing "upgrade" more than 20 times. The line still read "Warung Sembako (level 2+)" because the Warung stood apart from the Kebun Sayur: it was built before the line asked for level 2, so no gold tint placed it. The bot now remembers the level it upgraded a building to. Once that meets the line, it builds another piece, and the gold tint puts it beside the upgraded one. Unit test: "builds another piece beside an already upgraded one".
- **A card over Build.** A card that covered the Build button ended one run with a timeout. The tap now taps the card away first, as the goal pill already did.

## Result (local, both projects)

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 49244130871 (main) | 72 of 81 (89%), 14-min wall | 69 of 79 (87%), 14-min wall |
| This branch | 68 of 84 (81%), Perang Kuota formed, then "reach 25 residents" | 114 of 124 (92%), Sayur Segar formed, RT 2★ earned |

Both runs reach the 20-game-minute cap (game second 1176 to 1208) within 12.5 minutes of wall time.

## Not fixed
- RT 3★ (55 residents, three combos and Popularitas 65 by the Nightly's 2★ lines) is still not reached in 20 game minutes, against a builder band of 9 to 12. The bot now plays the whole window, so what remains is how a goal-following player builds residents. 412-en stalled on "reach 25 residents" from game second 1064: it built Rumah and waited, and the scorer saw no line move.
- As the map fills, game time costs more wall time again (229 s at game second 1200) and the act phase grows (230 s in 360-id, mostly placement taps on a crowded map). There is room under the 20-minute test timeout.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
