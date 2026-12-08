# Scorecard rows 5, 17 and 20: traced

TODO item: "Fix the remaining scorecard Fails that have a clear cause". `decisions/scorecard-2026-12-07.md` named rows 17 and 20 as small margins to try next, and row 5's Aman half as not traced. All three were traced on the 2026-12-07 local scorecard caches (seeds 1 to 10, main at e1fd4d6). The Aman trace adds two runs (builder and safety-first, seed 1).

## Row 5: Aman sits at 0 from the RW on

The row counts Aman only at its floor (Aman is a hold-above meter). The builder, safety-first, honest and shopkeeper all sit at Aman 0 for 90% or more of their RW and Kelurahan weeks. At the RT the median is 30.

The formula is GAME-DESIGN.md §2: "Aman: 70, less 0.3 per resident above 15, 2 per resident idle 6 months or more and 4 per preman; plus 3 per Lampu Jalan and 2 per Pos Ronda, plus programs". Here it is on builder seed 1:

| Week | Stage | Residents | Crowd | Idle 6+ | Preman | Lamps | Pos Ronda | Aman |
|---|---|---|---|---|---|---|---|---|
| 40 | RT | 36 | −6 | 18 (−36) | 4 (−16) | 0 | 3 (+6) | 20 |
| 80 | RW | 82 | −20 | 20 (−40) | 12 (−48) | 1 | 3 | 0 |
| 200 | Kelurahan | 270 | −77 | 2 | 5 (−20) | 3 | 5 | 0 |
| 320 | Kelurahan | 473 | −137 | 69 (−138) | 70 (−280) | 3 | 5 | 0 |

The safety-first bot, which builds for Aman first, reads the same (Aman 0 from week 80).

Cause:

- The crowd term alone passes the base of 70 at about 250 residents, which every climbing type reaches in the Kelurahan.
- A preman turns only while Aman is under 60, so once the crowd pulls Aman down, preman grow to the 15% cap and pull it further.
- The sources do not scale: +3 a lamp and +2 a Pos Ronda against −0.3 a resident means one Pos Ronda per 7 residents.

This contradicts GAME-DESIGN.md §8 item 5 ("Popularitas, Sabar, Aman and Sejahtera each spend most of the run between 20 and 90"). Sejahtera averages Aman in, so it also reads a third lower than the kampung's food and work justify.

Not changed: the numbers are fixed in GAME-DESIGN.md §2, so this is a doc conflict for the owner (CLAUDE.md). The Kecamatan already cut the crowd weight to 0.1 a resident (`decisions/kecamatan-balance-1.md`). Options, for the owner:

1. Scale the crowd weight by stage, as the Kecamatan does: for example 0.3 at the RT, 0.15 at the RW and 0.1 at the Kelurahan.
2. Make the crowd a share rather than a count: Aman falls with residents per Pos Ronda or lamp, so coverage, not size, sets it.
3. Leave Aman as a late-game pressure. Then row 5 reads Aman only from the Kecamatan, and §8 item 5 says so.

## Row 17: RT 3★ spread 1.34x

Median RT 3★ weeks over 10 seeds: shopkeeper 52.5, Pencitraan 56, builder 68, safety-first 70.5. The bar is 1.3x, so 68.25 against the shopkeeper.

- The safety-first bot builds safety first, pays the dearest answer on every event and skips neighbour visits.
- The shopkeeper builds shops first and visits.

The spread is the cost of the safety strategy against the income of the shop one. It can close by making safety pay (for example an Aman bonus to shop income, which would also matter after the row 5 call) or by slowing shop income at the RT. Not changed: either is a balance choice across all stages, and the margin is 2.3 weeks on one star.

## Row 20: management load B3 49 actions a minute

The busiest 8-week window in B3 (minutes 15 to 30) is always the first one or two minutes after the Kelurahan promotion: weeks 169 to 192 on seeds 1, 6, 7, 9 and 10 (43 to 49 actions). In those 8 weeks builder seed 1 placed 15 buildings and ran about 30 upgrades, spending the promotion cash on the new map. Outside that burst, B3 stays under 44.

So the load is a burst, not a sustained level. It could close by staging the promotion's cash (an Anggaran that arrives over the first quarter) or with a "repeat last build" or "upgrade all of this kind" verb. Not changed: both are design calls, and the measure counts a bot that acts whenever it can afford to.
