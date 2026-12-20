# Screen bot: wider keep-away circle, gold only for pieces

- `tests/e2e/screen-bot.ts`: buildings that are no combo piece keep off road-fed tiles within 0.3 of the map width of its middle (was 0.2); only a combo piece looks for the gold tint.

Why: the Rapat Malam stall collapsed 3 of the last 8 360-id runs; locally the first Rumahs landed 72 to 75 px from the middle, on the Kantor's upper corners, after 32 wasted gold taps (`decisions/screen-bot-kantor-ring.md`).
