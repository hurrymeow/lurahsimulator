# The hint skips a combo that cannot close

TODO item: "The hint names a combo whose pieces all stand but cannot be joined". Done when hint seed 6 with `event: 'value'` reaches RT 3★, and a unit test shows the step skips a combo that cannot close.

## Cause

`easiestCombo` (`src/sim/nextstep.ts`) checked only that each missing piece had a legal, road-fed site in reach of a standing piece. Once every piece stood, nothing was missing, so the check passed whatever the map. Hint seed 6 (with the value event policy) had three Pos Ronda, three Warung and four Wifi, but every road-fed tile beside a Pos Ronda and Warung pair held an occupied Rumah, and the one free tile beside a Warung and Wifi pair sat on a road stub joined to no street. The step said "Tongkrongan" for 600 weeks.

## Change

When every piece stands, the combo is named only if it can still close (`canClose`), as `findCombos` checks it (every other piece within the radius of a first piece):

- the pieces already sit together (built, or still under way), or
- a free legal tile, road-fed where the piece needs a path, takes a new first piece beside a copy of every other piece, or
- free legal tiles take a new copy of each piece a standing first piece lacks.

Otherwise the next cheapest combo is named. The extra scan runs only for combos whose pieces all stand, in a small box around them.

## Measured

Hint bot, seeds 1 to 6, median minutes at 1x (RT 3★ in weeks):

| | RT 3★ (weeks) | RW1 | RW2 | RW3 | Kel1 | Kel2 | Kel3 |
|---|---|---|---|---|---|---|---|
| main (free first option) | 98 | 14.0 | 19.2 | 25.6 | 32.3 | 39.2 | 48.8 |
| this change, free first option | 80 | 12.1 | 18.5 | 23.2 | 29.9 | 37.6 | 47.2 |
| this change, value policy | 79 | 11.6 | 17.6 | 24.0 | 30.7 | 38.4 | 48.0 |

All six seeds reach Kel3 in every row. The hint reader reaches RT 3★ about 18 weeks sooner: before, it often chased a combo that could not close before falling through to one that could. Seed 6 with the value policy reaches RT 3★ at week 81 (it stalled at RT 2★ before).

No other bot reads the hint, so their runs are unchanged. The scorecard's "any useful move" check calls `easiestCombo` but only acts on a missing piece, which this change does not touch.

## The hint bot weighs event cards

With the gap closed, the hint bot takes the `'value'` event policy (`decisions/value-event-bot.md`), as the event item asked.
