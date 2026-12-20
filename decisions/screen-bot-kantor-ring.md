# Screen bot: keep 0.3 of the map width round the middle for Rapat Malam; gold only for combo pieces

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-full-skip.md` (#538).

## What the Nightly showed
Nightly 50685985426 (main at b234560, the first with #538):
- 412-en: 87 of 96 right (91%), RT 3★ at about 13.3 min, over the 12-minute ceiling.
- 360-id: 23 of 75 right, waiting on Rapat Malam for the whole run. This is the third such collapse in the last eight 360-id runs.

## Traced (local 360-id, `SCREEN_BOT_TAPS=Rumah`)
- At game second 0 the first Rumah made 32 "gold tint" taps at the map's top edge, every one warned "no road". Only then did it reach the road-fed tiles. The gold search ran for every building, though only a combo piece needs it.
- The first three Rumahs landed 72 to 75 px from the map's middle, at (-45,-56), (27,-68) and (57,-50). The keep-away circle for non-pieces was a fifth of the width: 72 px at 360px.
- In the screenshot the Kantor RT stands about 40 px *above* the middle at 360px. So the circle missed the Kantor's upper corners, the only spots where Rapat Malam can form (`decisions/screen-bot-road-glow.md`).

## Changed (`tests/e2e/screen-bot.ts`)
- The keep-away circle for non-pieces is now 0.3 of the map width: 108 px at 360px, 124 px at 412px.
- Only a combo piece looks for the gold tint.

## Result (local)

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 50685985426 (main) | 91%, RT 3★ at 13.3 min | 23 of 75, Rapat Malam stall |
| Main, local, two 360-id runs | – | 1 pass; 70 of 78, band missed |
| Branch, two runs at each width | 1 pass; 89 of 101, band missed | 1 pass; 85 of 116, band missed |

No run on either side collapsed on Rapat Malam locally, so four runs cannot show the stall rate changed. The change removes the two causes traced above. The Nightly will show whether the stall rate drops.

## Not fixed
- **Waits on the owner:** the start map's Rapat Malam spots ("Rumahs can take Rapat Malam's only spots"). The bot works round it with a fixed circle; a player has no such rule. The screen bot's 9 to 12 minute band also waits on the owner.
- The circle is centred on the map's middle, not on the Kantor, because the bot never placed the Kantor and cannot remember where it is.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
