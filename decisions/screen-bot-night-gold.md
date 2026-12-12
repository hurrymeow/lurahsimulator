# Screen bot: gold under rain at night, and upgrading a combo piece

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-combo-pieces.md` (#521).

## Measured: the gold tint under weather and light
A probe (not committed) rendered the Pos Ronda placement in a debug build with the combo tint on and off, in five conditions, and compared the pixels. Gold tile median colour, and the share of gold pixels each test calls gold now but not with the tint off:

| Condition | Gold median | Current test (r>150, g>120, b<0.6 of both) | Loose test (r>110, g>100, b<0.7, g 0.82 to 1.1 of r) |
|---|---|---|---|
| Day | (221, 204, 105) | 0.93 | 0.58 |
| Rain | (186, 176, 100) | 0.85 | 0.95 |
| Night | (178, 170, 95) | 0.66 | 0.96 |
| Dusk | (219, 193, 97) | 0.68 | 0.52 |
| Rain at night | (151, 148, 95) | 0.10 | 0.92 |

Rain alone was not the problem (#521's guess); rain at night was. The night tint (navy at up to 21%) and the rain tint (navy at 18%) together take the gold under r 150. Dusk's amber makes about a quarter of the map pass any gold test, so some gold tiles already read gold with the tint off.

## Fixed
- The bot reads both tests before the pick. It uses the current test first, and the loose one when the current finds no gold. No single test wins every condition.
- With combos forming, the next stall was "Place side by side: Kebun Sayur, Warung Sembako (level 2+)": the bot built Kebun Sayur 35 times and never upgraded the Warung. It now remembers where it placed each building (the tap that placed it), and when a combo line wants an owned building at a level, it taps that spot, checks the sheet's title, and presses Upgrade. When the button is off it does nothing; the sheet says why.

Unit test: `tests/screen-bot.test.ts` ("upgrades a combo piece the line wants at a level", en and id).

## Not fixed
- Neither local run reached RT 3★.
  - 412-en ran out of wall-clock time at game second 656, saving for Perang Kuota's second Wifi Tower. The run stops after 14 real minutes, and these runs act often enough that this reaches only about 11 game minutes.
  - 360-id's kampung shrank: residents fell from about 20 to 4, and it could not afford a Rumah. A bot that only follows the goal line does not manage money.
  - Whether a screen-only bot should be expected to reach RT 3★ in 9 to 12 minutes, or the bar should change, is the next question for this item. Gaining wall-clock time is a separate fix: fewer screenshots, or a longer cap.
- Neither run reached Sayur Segar, so the upgrade path was not exercised end to end. Watch the next Nightly for a row "upgrade Warung Sembako".

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
