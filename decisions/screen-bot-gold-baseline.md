# Screen bot: read the gold before the card is picked

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep, 2026-12-01).

## What the Nightly showed
Nightly 48224947636 (main at 7b38980): screenbot-412-en 19 of 56 right, screenbot-360-id 33 of 71, neither reached RT 3★. The 360-id click timeout from November is gone. The job logs (readable through the API, unlike the artifacts) and a local run gave the same picture: from week 96 the goal is "combo Rapat Malam", the bot builds Pos Ronda away from the Kantor RT, and then it waits for the rest of the run.

## Cause
#476 taught the bot to tap the gold combo tint first. It read the map's gold after the card was picked and compared it with the gold after the first tap. #491 (2026-11-28) made the free spots, the gold ones among them, glow as soon as a card is picked, so both pictures held the same gold and the bot never found a combo spot ("gold tint spots" was never logged). Gold drawn over #491's light road-fed tint also reads about (211, 205, 105), just outside the bot's colour test (blue under 0.5 of red and green).

A bot gap, not a screen gap: the tint is still there for a player.

## Fixed
- `act` reads the gold before the card is picked (the canvas, not the screen, so the open sheet does not hide it) and passes it to `placeOnMap`.
- The colour test allows blue up to 0.6 of red and green.
- With combos forming, the run reached a tip card ("Rainy months are coming", "Tap to continue") that opens mid-round, and the bot's tap on the goal pill timed out under it. Game time runs between the harness's fast-forwards (`page.clock.install` does not pause), so a card can land at any moment. Each round now taps away an open card first, and a tap on the pill that is blocked taps the card away and tries again.

## Result (local, both projects)
See `progress/screen-bot-gold-baseline.md` for the numbers. Rapat Malam and Sayur Segar now form; the bot reaches the Pasar Pagi step.

## Not fixed
- Pasar Pagi needs Sawah, Kebun Sayur and Rumah Makan side by side. The bot built each where a tap first worked as they came up, so when the line names all three it already owns them apart, and it then builds Rumah for the rest of the run. Popularitas (the "minimal 50" line) falls from 21 to 11 meanwhile. A player would move or rebuild a piece beside the others. Teaching the bot that (or to place the first piece of a named combo next to the partner it will need) is the next step for this item.
- So both jobs still fail the 90% bar and RT 3★. The item stays open.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change. `npm run typecheck` and `tests/screen-bot.test.ts` pass.
