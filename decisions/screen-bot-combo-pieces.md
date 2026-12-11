# Screen bot: build the combo's pieces, and save for the second of a pair

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-gold-baseline.md` (#519).

## What the Nightly showed
Nightly 48500586798 (main at 1a5fba0, the first with #519): 412-en 84 of 121 right (69%), 360-id passed the 90% bar; neither reached RT 3★.

## Fixed (the player's text rules, `decide` in `tests/e2e/screen-bot.ts`)
- The combo's own line ("Place side by side: ...") is read before the ★ lines. Before, the residents line's how-to text ("build Rumah for beds...") came first, so once every piece was owned apart the bot built Rumah for the rest of the run. Now it builds another piece, and the gold tint puts it beside its partners.
- A piece the combo line names more times than the player owns (Perang Kuota: "Wifi Tower, Wifi Tower"), and cannot afford yet, counts as saving. Before, the bot owned one tower, saw the card locked, and built Rumah.

Both have unit tests in `tests/screen-bot.test.ts` (the first fails on main).

## Seen: the runs swing with the weather
Three local runs of the same code gave 412-en 81%, 40% and 34%. The low runs placed Pos Ronda four to six times without forming Rapat Malam, and logged "gold tint spots" 3 to 10 times instead of on every combo build. The screenshots show rain: the rain and dusk tint is drawn over the placement diamonds, so the gold falls under the bot's colour test (red over 150).

Tried and reverted: telling gold by hue (red and green close, blue under 0.6 of both). Olive grass then passes too, so grass is gold before and after the pick and the comparison finds nothing (3 finds in two runs). A before-and-after shift toward yellow does not separate gold from the light road-fed tint either (both raise red and green by similar amounts).

## Not fixed
- The combo tint under rain or dusk. Next step: measure the gold, road-fed and grass pixels with the rain tint on (a probe that places a combo piece in a rainy month) and set the test from those numbers; or have the harness wait for clear weather before a combo build, if a player would.
- So both jobs still fail RT 3★. The item stays open.

Not a screen bug: the Popularitas ★ line reads "★ of at least 50" in the bot's text because the game draws Popularitas as an icon (labelled for screen readers). A player sees the icon.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
