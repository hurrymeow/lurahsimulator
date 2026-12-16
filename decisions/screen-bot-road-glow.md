# Screen bot: tap the road-fed glow first, and keep the Kantor's corners for Rapat Malam

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-roads.md` (#529).

## What the Nightly showed
Nightly 49757679423 (main at 9cc219c, the first with #529): 412-en 104 of 124 right (84%) on the 14-minute wall; 360-id 59 of 109 (54%) in only 2.4 minutes, a run that waited through its 20 game minutes.

## Measured
- **The glow.** With a card in hand, free tiles a road reaches get a strong light tint (`src/render/map.ts`, `this.fed`), other free tiles a faint one. On the rt3 and rw seeds, per 6 px cell, free tiles move 0.1 to 0.25 of the way to white and road-fed ones 0.45 to 0.65, with nothing between. Picking a card resizes the map (the place bar replaces the dock), so the frame before the pick is lined up with the glowing one by the vertical shift with the least difference before the cells are compared. A near-white test on the tiles' outline alone found nothing.
- **Rapat Malam's spots.** On the start map the Kantor RT (6,8) has a path above and below it, and its free side tiles have no road beside them. Rapat Malam (radius 1) can only form with the Pos Ronda on a corner above the Kantor, beside the top path. Tapping road-fed tiles nearest the middle first sent the first Rumahs to exactly those corners, and both runs then waited on Rapat Malam for the rest of the game (24% and 34% right), the same stall as the reverted tile memory in #529.

## Fixed
- Placement taps the road-fed tiles first, nearest the partner piece or the map's middle; the rings stay as the fallback.
- A building that is no combo piece on the "Place side by side" line leaves the road-fed tiles within a fifth of the map's width of its middle (where the Kantor starts) to the combo pieces.

## Result (local, both projects)

| Run | 412-en | 360-id |
|---|---|---|
| Main (4fc0ee2), local | 101 of 110 (92%), 54 of 55 residents at game second 696 on the wall | 85 of 97 (88%), 43 of 55 residents at game second 848 |
| This branch | **passes**: RT 3★ at 10.7 min (1x), 81 of 87 (93%) | 85 of 113 (75%), 53 of 55 residents at game second 1040 on the wall |

The first screen-bot run to pass. An earlier branch run had 360-id reach RT 3★ at 14.4 min (over the 12-minute band) while 412-en stalled, before the kept-free circle scaled with the map.

## Not fixed
- 360-id chose "build BetaMart" 11 times ("Next step: BetaMart draws residents") and lost wall time placing it; not traced (a 2 x 2 shop may find no road-fed spot that fits).
- Placement still takes most of the wall time on a crowded map (614 s in 360-id).
- Seen, not changed (game): on the start map no free tile beside the Kantor has a road, so a player who builds their first Rumahs on the two corners above it cannot form Rapat Malam (RT 1★) without laying a Jalan Setapak, and nothing on screen says so. Worth a design look: a path tile beside the Kantor's free sides, or a hint when the last road-fed Rapat Malam spot is taken.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
