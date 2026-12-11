# Screen bot: combo pieces before the how-to text; saving for a pair

- `tests/e2e/screen-bot.ts` (`decide`): the "Place side by side" line outranks the ★ lines' how-to text; a piece named more times than owned, and locked, is saved for.
- `tests/screen-bot.test.ts`: two new cases (Pasar Pagi pieces owned apart, in en and id; Perang Kuota's second Wifi Tower).

Local runs of both screenbot projects (checkpoints right; RT 3★ never in any run):

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 48500586798 (main) | 84 of 121 (69%) | passed 90% |
| Combo line first | 39 of 48 (81%) | 42 of 60 (70%), reached Perang Kuota |
| Plus saving for a pair | 23 of 58 (40%), rain | 52 of 59 (88%), saved for the second tower |

The swing between runs comes from the combo tint under rain and dusk (`decisions/screen-bot-combo-pieces.md`, Not fixed).
