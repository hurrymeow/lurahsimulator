# Screen bot: road-fed glow first; the Kantor's corners kept for combo pieces

- `tests/e2e/screen-bot.ts`: `keepLight` keeps the map's light before a card is picked; `glowRatios` lines it up with the glowing frame (the map resizes on the pick) and `litSpots` turns cells over 0.42 of the way to white into tap spots, tapped first; builds that are no combo piece skip those within a fifth of the map's width of its middle; `decide` marks combo pieces.
- `tests/screen-bot.test.ts`: `litSpots` picks the bright patch and skips the faint one.

Local: 412-en passes (RT 3★ at 10.7 min, 93% right), the first screen-bot pass; 360-id 75%, 53 of 55 residents when the wall stops it (`decisions/screen-bot-road-glow.md`).
