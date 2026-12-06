# Lomba Kelurahan: the repaint now stands at a ranking

TODO item: "The value bot never repaints for Lomba Kelurahan" (`decisions/late-event-cards-3.md`, Seen, not changed).

## Cause

The item blamed the bot: `choiceValue` ignores an option's `fx`. Tracing it showed a game bug under that.

- GAME-DESIGN.md: "Lomba Kelurahan event: paint spending raises the score for one month."
- The code set the ×1.5 area-score boost for `months: 1` in ticks, so one week (`s.kel.lomba.until = s.month + 1`).
- The area score counts only at the quarterly ranking (`rankingEnd`, weeks 12, 24, 36 and 48 of the year).
- The event came in months 7 and 10 (weeks 28 to 31 and 40 to 43), so a one-week boost never met a ranking.

So the repaint cost Rp 2.5 million, or the stage floor if higher, and gave Viral +3 and nothing else, for every player. Even a full calendar month from months 7 or 10 ends before the next ranking.

## Change

- The boost lasts one calendar month, as GAME-DESIGN.md says (`months × WEEKS_PER_MONTH`, `src/sim/events.ts`), through the ranking that closes it (`lombaMult` reads `<=`, `src/sim/kel.ts`).
- The event comes in a quarter's last month: months 8 and 11 instead of 7 and 10 (`src/data/higher/kelurahan.ts`). Every repaint now stands at the next ranking, whatever week of the month the event fires. A unit test checks each week of both months (`tests/kel.test.ts`).
- Scorecard: the value bot prices the repaint at the ranking swing (win +10 Popularitas, +1 Orang Inside; lose −5) when ×1.5 would turn an expected loss into a win. The rival's expected score is computed as `yearlyRanking` does, without the jitter. Otherwise the repaint is worth nothing.

GAME-DESIGN.md already says one month, so no doc changes.

## Measured

Builder and hint, seeds 1 to 6, rankings from the Kelurahan on: 168 won, 7 lost. All 7 losses come in the first rankings after promotion (weeks 168 to 216), before the first Lomba Kelurahan (week 227 or later). At each Lomba Kelurahan the bot's area score stood 15 to 20% above the rival's expected score (for example 5519 against 4586). So the repaint never turns a loss into a win for these bots, and "enter as you are" is the right answer. Builder and hint, seeds 1 to 12: "enter as you are" 12 of 12 (6 of 6 on main, where the event came less often).

Verdict on the TODO item's done-when: the bots' kampung wins every ranking where the lomba comes up, so repainting never pays for it. A kampung behind its rival now gets a real ranking boost for its paint.

All nine types, seeds 1 to 6, median minutes at 1x: every type reaches the same stars on the same seeds. The only times that move are the safety type's Kel 2★ and 3★, each 0.8 minutes later (36.0 to 36.8 and 45.6 to 46.4).

## Seen, not changed

- `fx.months` on `letterMult` (the RW letter event) still counts ticks. Its effect is read every week, so it was not traced further.
