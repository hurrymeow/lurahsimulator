# Screen bot: pass over a new building that found no road-fed tile

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-full-map.md` (#536).

## What the Nightly showed
Nightly 50544040746 (main at ebeff98, the first with #536):
- **412-en passed**: 81 of 88 right, RT 3★ inside the band. This is the first screen-bot pass on a Nightly.
- 360-id reached RT 3★ (SK at game second 848) but outside the band, with 72 of 92 right (78%). 11 of its 20 wrong rows were "build PAUD: the tap path failed".

The pill's next-step line read "PAUD menarik warga" while the RT's road-fed land was full. #536 stopped the bot from placing a building that is no combo piece where no road reaches. But PAUD was new, so the bot owned none to upgrade. It returned a miss, and the next round chose PAUD again, for 11 rounds.

## Changed (`tests/e2e/screen-bot.ts`)
- A build that finds no road-fed tile marks that building as full for the next 6 actions, whether or not the player owns one.
- `decide` passes over a new building marked full, unless it is a combo piece, and takes the next name on screen. In this run that is the ★ line's Rumah, which the full-map rule then upgrades.
- `tests/screen-bot.test.ts`: with PAUD marked full, the bot turns to Rumah.

## Result (local, one run each)

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 50544040746 (main) | **passed**, 92% | 78%, RT 3★ outside the band, PAUD missed 11 times |
| Branch | 97% right, RT 3★ at 7.9 min (under the floor) | 25 of 78: stalled on Rapat Malam from game second 48 (below) |

## Seen, not changed
The local 360-id run collapsed the way Nightly 50174870691 (12-17, 21 of 75) did:
- The bot built six Rumahs in the first minute, and they took the road-fed corners above the Kantor RT.
- "build Pos Ronda again, beside Kantor RT" then placed a Pos Ronda that never touched the Kantor, and the run waited on Rapat Malam for good.

This is the open item "Rumahs can take Rapat Malam's only spots, and nothing says so". It waits on the owner, and it now explains two of the last seven 360-id runs. The bot cannot anchor on the Kantor RT, because it never placed it.

## Not fixed
- **Waits on the owner:** the start map's Rapat Malam spots (above), and the screen bot's 9 to 12 minute band (`decisions/screen-bot-combo-anchor.md`).

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
