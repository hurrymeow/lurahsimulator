# Screen bot: roads, repair, leaving build mode, combo loops

- `tests/e2e/screen-bot.ts`: placement skips tiles the place bar warns no road reaches (one read of the bar per tap); `repairAll` taps the Repair all chip when the kas covers it; `leavePlacing` taps whichever ✕ shows; a hidden Place button is a miss; `decide` builds an apart combo piece once more beside the upgraded piece and then turns to the other lines for six actions; pieces match whole entries of the combo line.
- `tests/e2e/screen-bot.spec.ts`: repair before each round, leave build mode after each action.
- `tests/screen-bot.test.ts`: two tests (build each apart piece once more, then Rumah; Rumah is no piece of Rumah Makan).

Local: both runs reach three combos and about 50 of 55 residents before the 14-minute wall (main: 360-id ended with 2 residents). 412-en 78 of 96 right (81%), 360-id 86 of 100 (86%). RT 3★ not yet: placement taps take most of the wall time (`decisions/screen-bot-roads.md`).
