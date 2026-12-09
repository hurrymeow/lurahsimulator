# Screen bot: gold baseline and mid-round tip cards

- `tests/e2e/screen-bot.ts`: the map's gold is read before the card is picked (the free and combo spots glow on the pick since #491); gold over the road-fed tint passes the colour test; a tap on the goal pill that a tip card blocks taps the card away and tries again.
- `tests/e2e/screen-bot.spec.ts`: each round taps away an open card before it reads the screen.

Local runs (`SCREEN_BOT=1 npx playwright test --project=screenbot-412-en --project=screenbot-360-id`), checkpoints right and RT 3★:

| | Nightly 48224947636 (main) | This branch |
|---|---|---|
| screenbot-412-en | 19 of 56 (34%), never | 64 of 79 (81%), never |
| screenbot-360-id | 33 of 71 (46%), never | 81 of 87 (93%), never |

Rapat Malam now forms at week 96 to 272 instead of never. Both runs then stall on the combo steps (Sayur Segar, Pasar Pagi) whose pieces the bot already owns apart; see `decisions/screen-bot-gold-baseline.md` (Not fixed). Both jobs still fail on RT 3★, and 412-en on the 90% bar.
