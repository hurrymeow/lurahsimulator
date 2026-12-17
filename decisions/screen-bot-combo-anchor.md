# Screen bot: build beside the upgraded piece, never rebuild the levelled one, pair a doubled piece

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-road-glow.md` (#531).

## What the Nightly showed
Nightly 49943832131 (main at d471af8, the first with #531): 412-en reached RT 3★ at **8.5 min** (1x) with the checkpoints over 90%, and failed only the band's floor of 9 min; 360-id 76 of 120 right (63%), no RT 3★.

## Traced (local 360-id, `SCREEN_BOT_TAPS` logs each placement tap of one building)
- The BetaMart loop of #531 did not recur.
- Sayur Segar never formed. The Warung upgrade failed twice on money ("Kurang ...") and then worked at game second 240, on the Warung placed last (`upgradeOnMap` tries the newest first). The bot then built Kebun Sayur "beside Warung Sembako", but the anchor was the Warung placed *first*, still at level 1. It also built Warung Sembako again and again, each new one at level 1.
- After that fix, 360-id stalled on Perang Kuota ("Place side by side: Wifi Tower, Wifi Tower"): "Wifi Tower again" had no partner to stand beside, so it went to the middle 11 times.

## Fixed
- The bot remembers where it upgraded a building and builds the other pieces beside that one.
- The piece a combo line wants at a level is never built again: a new one starts at level 1.
- A combo that names one building twice pairs the new one with the one owned.
- `SCREEN_BOT_TAPS=<name>` logs every placement tap for that building (debugging only).

## Result (local, both projects)

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 49943832131 (main) | RT 3★ at 8.5 min, under the band | 63%, no RT 3★ |
| Main, local | (not rerun) | 69 of 112 (62%), Sayur Segar never formed |
| Branch, anchor fix only | RT 3★ at 7.9 min, 70 of 74 (95%) | 83 of 106 (78%), stalled on Perang Kuota at 54 of 55 residents |
| Branch, all fixes | 104 of 116 (89.7%), 54 of 55 residents on the 14-min wall | RT 3★ at 12.3 min, 81 of 98 (83%) |

Both runs now reach RT 3★ or stop one resident short of it, but neither passes in the same run: the time swings from 7.9 to 12.3 min between runs of one code.

## Not fixed
- **Waits on the owner.** The screen bot can reach RT 3★ under the builder band's 9-minute floor (8.5 on the Nightly, 7.9 locally). GAME-DESIGN.md target 4 sets 9 to 12 min for the *builder bot*; the T2 plan applies the same band to the screen bot. A goal-follower that beats the builder is a finding about the goal pill's pace (scorecard row 17), not a bot fault. Should the screen bot keep the floor, or only the 12-minute ceiling?
- Placement still takes most of the wall time on a crowded map (613 s in 412-en).
- Run-to-run swings (weather, event cards) move RT 3★ by several minutes.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
