# Screen bot: no combo piece on a tile without a road

- `tests/e2e/screen-bot.ts`: `placeOnMap` no longer falls back to a "no road" tile for combo pieces; with no road-fed tile it returns 'full' for every building.
- Decision: `decisions/screen-bot-no-roadless-pieces.md`.
