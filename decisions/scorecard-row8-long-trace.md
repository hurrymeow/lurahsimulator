# Scorecard row 8: why the long horizon fails (trace)

Docs only. Row 8 (Three horizons at once) is a Fail on the last report, but its short and mid goals pass (92%, bar 90%). The Fail is the long half: Sejahtera, the value the 2045 Emas bar shows, did not change between 97 of 380 consecutive stop points.

## Data

Builder bot, seeds 1 to 3, main at 32c395e (`BOT=builder SEEDS=1,2,3 SCORECARD=1 npx vitest run tests/scorecard/run-one`), stop points as in `tests/scorecard/scorecard.ts` (star, promotion, quarterly report).

- 119 pairs of consecutive stop points; Sejahtera flat in 30 (RT 2, RW 11, Kelurahan 17).
- Aman is 0 in all 30.
- 14 of the 30 are stop points 1 or 2 ticks apart (8 to 16 s), for example a star and a quarterly report in the same week. Nothing can move between them.
- The other 16 are quarters of about 1.6 min (13 ticks) in the RW and Kelurahan, with Sejahtera at 56 to 66. Sejahtera is the mean of Perut, Kerja and Aman (`src/sim/needs.ts`), so with Aman at 0 it cannot pass 67, and Perut and Kerja near their top leave it still.

## Not fixed

- The 16 real flat quarters come from Aman sitting at 0 from the RW on, which is the owner's open TODO item ("Aman sits at 0 from the RW on"). Fixing Aman should move most of them.
- Treating stop points a tick or two apart as one stop would clear the other 14. That changes how the scorecard reads GAME-DESIGN.md §8 row 8 ("changes at least once per stop point"), so it is left for the owner with the bar questions.
