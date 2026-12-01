# Fewer blocking cards

TODO item: "Too many blocking cards for target 6 over a whole run". Done when a run makes at most 0.27 blocking cards a week, or target 6 has a recorded scope.

## Measured before

Builder, shopkeeper and hint bots, seeds 1 to 3, to the end of the content (3189 weeks in all): 1447 blocking cards, 0.45 a week.

| Kind | Cards |
|---|---|
| Event cards (choices) | 530 |
| Quarterly report | 265 |
| Combo found | 139 |
| Inspection: good result | 118 |
| Cost-of-living banner (yearly) | 63 |
| Applicants for the lowongan | 50 |
| Panitia 17-an formed | 36 |
| No lomba this year | 35 |
| SK, stars, promotion, unlocks by a problem, Inem's gigs, staff requests | the rest |

## What changed

- **Combos after the first five chime** (`COMBO_CARDS` in `src/sim/combos.ts`): the fanfare sound and pulse, then a toast. The first five keep their card, because they teach the combo idea; the Buku Combo keeps every story and picture.
- **A good inspection chimes.** Its score stays in the toast and the Log. When paint carried the score past a bar the kampung had not earned, the card stays: that joke is the number.
- **"No lomba this year" is a toast.** The Popularitas loss still pops at the Kantor.

## Measured after

The same runs: 1200 blocking cards, 0.38 a week (was 0.45). Combos 45 (was 139), good inspections 0 cards except painted ones.

## Why 0.27 a week is out of reach

GAME-DESIGN.md §3 target 6 reads "at most 2 popups per minute, never two within 20 s". At 1x a minute is 7.5 weeks, so 2 a minute is 0.27 a week. Its Pass column measures random event popups only (`EVENT_CLEAR`), and those pass.

Event cards alone are 0.17 a week and the quarterly reports 0.08, so the two together are 0.25 before a single SK, star, combo or banner. Every card left is a choice, a once-a-stage beat or a call to act (applicants, the panitia). Counting every card against target 6 would mean fewer events or fewer reports, which is a design call. The pacing gate from #494 already holds every card to at most 2 in 4 weeks.

## Open for the owner

Which scope target 6 should have: random events only (as its Pass column measures today, and passing), or every blocking card (needing fewer events or reports). Until that is decided, the TODO item stays open, narrowed to that question.
