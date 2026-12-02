# The value bot prices inspection prep by what it changes

TODO item: "Bots answer events by fixed rule, so no measure shows a real dilemma" (left: retune the dominant late cards, Kecamatan visits first).

## The four Kecamatan cards were dominated by the bot's own weight

The value policy (`decisions/value-event-bot.md`) counted inspection prep at a flat 0.02 weeks a point, so 20 points of paint (0.4 weeks) always beat the Kelurahan price floor of 0.3 weeks, and option 1 won all 86 visits. In the game prep only matters where it lifts the total over a bar (ok at 45, good at 70, `inspectionSystem`). The bot now values it as that: the reward at the visit's real score plus the prep, minus the reward without it, on the same scale as everything else (`choiceValue` in `tests/scorecard/driver.ts`). No game change.

## Measured

Builder and hint, seeds 1 to 6, picks from the Kelurahan on:

| Card | Builder | Hint |
|---|---|---|
| Kampung Bersih (`kecamatan`) | 0: 1, 1: 7, 2: 9 | 0: 5, 1: 11, 2: 11 |
| Ketertiban (`kecamatanTertib`) | 0: 2, 1: 8, 2: 14 | 0: 3, 1: 10, 2: 8 |
| Kampung Sehat (`kecamatanSehat`) | 0: 22 | 0: 14 |
| Kampung Digital (`kecamatanDigital`) | 0: 19 | 0: 25 |

Kampung Bersih and Ketertiban are real choices now. Sehat and Digital always get the free answer because the kampung passes anyway. Real scores at the warning, builder and hint seeds 1 to 3, from the RW on:

- Digital 78 to 93, after a first visit at 51 or 54: WiFi (3 towers is full marks), Viral (30 is full) and tertib sit at 25; only Popularitas varies.
- Sehat 65 to 93: drainage, Perut and health posts sit at 25 or near it.
- Kampung Bersih 56 to 90; Ketertiban 30 to 64 (parkir liar and Aman fall as the kampung grows).

Tried and dropped: doubling what the count criteria need from the Kelurahan (drainage, health posts, WiFi, Viral). Digital fell to 76 to 88 and Sehat to 72 to 92, both still over 70, because tertib, Viral and Perut stay full. Making those two teams a choice means choosing what a Kelurahan team reads, which is a design call; it is a new TODO item. GAME-DESIGN.md fixes the bars at 70 and 45, so they were left alone.

Star times move under a minute (builder Kel3 45.6 vs 46.4, hint 48.0 vs 48.0); all six seeds reach Kel3 for both.

## The other late cards

Of the 28 other cards seen from the Kelurahan on, 23 (builder) and 22 (hint) always got the same answer, mostly option 1 (pay). Most appear only 1 to 5 times in six seeds, too few to call a card dominated. Judge them on more seeds (1 to 12) before retuning any one.
