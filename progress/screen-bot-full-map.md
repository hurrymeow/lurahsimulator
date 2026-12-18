# Screen bot: upgrade when the land is full

- `tests/e2e/screen-bot.ts`:
  - `placeOnMap` returns `'full'` when no road-fed tile takes a building that is no combo piece. It never places such a building where no road reaches.
  - `act` then upgrades one the player placed, and does so for the next 6 actions without tapping the map.
  - `upgradeOnMap` moves past a building at its top level.
  - The roadless last resort for combo pieces checks the tile is not under the float.

Local, final version: 412-en 77 of 78 (99%), RT 3★ at 8.1 min; 360-id 100 of 106 (94%), RT 3★ at 12.5 min. Both now miss only the 9 to 12 minute band (`decisions/screen-bot-full-map.md`).
