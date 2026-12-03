# Late event cards: price the swing, even the gambles

TODO item: "Bots answer events by fixed rule, so no measure shows a real dilemma" (left: 20 random cards always get one answer, under any Popularitas weight).

## Cause

- Paid fixes were cheap next to their swing. From the Kelurahan the floor was 0.3 weeks of net income (`EVENT_STAGE_COST`), and that bought 5 to 10 Popularitas over the free side (Sembako −2 or +8; Truk Sampah −4 or +3). Paying won at any Popularitas.
- Free gambles beat a sure small loss. "Decline" cost 1 to 4 Popularitas while "allow it" or a staff send had a better expected Popularitas, with Viral, income or Orang Inside on top (Les Gratis +4.4 against −1; CCTV +1.3 against −1; Atap Bocor +1.8 against −2).

## Change

1. `EVENT_SWING_PRICE` (`src/sim/balance.ts`): from the Kelurahan on, a paid option costs at least 0.1 weeks of net income per point of Popularitas it gains over the free first option, applied in `eventCost` with the stage floor. Sembako's top-up costs about a week of income there, Truk Sampah 0.7 weeks. RT and RW prices do not change. The card already reads prices from `eventCost`.
2. Gambles and sends: expected Popularitas brought near the safe side's, so the side payoff (Viral, income, Orang Inside) and the player's state decide. A send at base odds now roughly matches the safe side, so a person with the stat above 50 tips it.

| Card | Before | After |
|---|---|---|
| Part Time: allow, middle outcome | +3 | +1 |
| CCTV: sign, best outcome | +6 | +2 |
| Hajatan: decline / best / worst | −2 / +6 / −5 | −1 / +2 / −6 |
| Pasar Malam: best outcome income | +30% | +20% |
| Sisa Anggaran: best outcome | +5 | +3 |
| Magang: worst outcome | −2 | −3 |
| Hibah: fill in the forms, income | +120% | +50% |
| Protes Warga: send, win / lose | +5 / −5 | +3 / −9 |
| Atap Bocor: send, win / lose | +4 / −1 | +2 / −7 |
| Hibah Tunai: send, win income | +100% | +50% |

3. Scorecard bots: `buildCombo` first looks for a tile where one more copy of a piece closes the set (`joinSpot`), with the same road rule as the hint's `canClose` (a roadless Pos Ronda may stand anywhere). With the new event path, hint seed 1 had every Tongkrongan piece apart; the hint rightly named it (a closing tile existed), but the bot only tried beside the first Pos Ronda and sat at RT 2★ for 600 weeks.

## Measured

Builder and hint (the two types that weigh cards), seeds 1 to 6, picks from the Kelurahan on, pooled. Banjir has a single option and is left out.

| | Cards seen | One answer every time | Of those, seen 5 or more times |
|---|---|---|---|
| main | 33 | 26 | 17 |
| this change | 33 | 18 | 10 |

Still one answer on 5 or more sightings: Kampung Sehat and Digital (their own TODO item: the kampung passes anyway), Hajatan, Hibah (now always skipped: +50% income is too little for 5 Popularitas), KKN, Les Gratis (a gift: no downside to hosting), Magang, Padam, Pungli, Rapat Warga. Several cards now go one way for the builder and the other for the hint (CCTV, Protes Warga, Startup Pilot), which is the point: the answer depends on the kampung.

All nine types, seeds 1 to 6, median minutes at 1x (RT 3★ in weeks):

| Type | RT 3★ main / now | RW1 | RW3 | Kel1 | Kel3 |
|---|---|---|---|---|---|
| builder | 70 / 70 | 10.2 / 10.2 | 23.7 / 23.2 | 30.4 / 29.9 | 45.6 / 45.6 |
| shopkeeper | 51 / 51 | 8.1 / 8.1 | 20.8 / 21.6 | 27.5 / 28.3 | 43.2 / 43.2 |
| safety | 71.5 / 71.5 | 10.5 / 10.5 | 24.2 / 23.2 | 30.9 / 29.9 | 47.2 / 45.6 |
| cheapskate | 191.5 (4/6) / 174 (5/6) | 26.5 (4/6) / 24.1 (5/6) | 41.7 (3/6) / 40.9 (4/6) | 48.5 (3/6) / 47.7 (4/6) | 75.6 (2/6) / 74.8 (3/6) |
| pencitraan | 71.5 / 71.5 | 10.5 / 10.7 | 23.1 / 23.5 | 29.7 / 30.2 | 45.6 / 45.6 |
| honest | 75 / 75 | 11.1 / 11.1 | 25.5 / 24.7 | 32.2 / 31.4 | 49.6 / 47.2 |
| hint | 74.5 / 76 | 10.9 / 11.0 | 24.7 / 24.0 | 31.4 / 30.7 | 48.0 / 48.0 |
| idle, random | unchanged | | | | |

The shopkeeper's RW 2★ moves from 17.6 to 19.4 min; every other star is within a minute or earlier. The cheapskate goes further (its kampung is often short of Popularitas, so the free sides it takes cost less on Hajatan).

## Verdict

Self-approved per TODO.md: the measure moved the right way, no type lost a star, and the remaining one-answer cards are listed for the next pass.
