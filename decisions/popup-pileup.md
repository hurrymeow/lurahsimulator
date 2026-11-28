# Popups pile up at the big beats

TODO item: "Popups pile up at the big beats". Done when no band has more than 2 blocking cards in any 30 s at 1x, and B0 has none after Cara main.

## Measured before

Builder, shopkeeper and hint bots, seeds 1–6, to RT 3★ ... 9★ (420 weeks), counting every blocking card in the timeline (notices with `fanfare` or `card`, event popups and quarterly reports) in any 3.75-week window (30 s at 1x):

- B0 (first minute): 6 cards per run.
- Worst 30 s in any band: 9–11 cards.
- Sources in builder seed 1: report cards 32, ranking "you beat" cards 29, combos 20, events, unlocks.

## What changed

1. **A chime is fanfare without a card.** A new `chime` flag on a notice plays the fanfare sound and the pulse, then toasts (UI.md rule 11 still holds: the combo or unlock gets its fanfare). Routine unlocks, the ranking win and the third star (the SK card that follows is its payoff) chime. Problem unlocks, combos, the SK, the promotion and the gig reward keep their cards.
2. **The ranking result moves into the quarterly report card.** It landed in the same tick as the report, so the player saw two cards for one beat. The report now has a row: "Quarter N: you beat RW Sebelah · 12–9".
3. **The queue is paced in game time** (`src/ui/popupQueue.ts`):
   - At most `CARD_MAX` = 2 cards in any `CARD_WINDOW_WEEKS` = 4 weeks (32 s at 1x). Time stops under a card, so this is 2 per 30 s of play.
   - No card before week 8 (`CARD_FIRST_WEEK`, the first minute). Tips already wait for week 8 too.
   - A card that waited more than 8 weeks (`CARD_STALE_WEEKS`) is stale news: it toasts instead. It is already in the Log.
   - Cards the player asked for (the SK pill, install help) and the SK itself skip the pacing. Event outcomes and stat explainers already show at once.
   - Off under `?debug`, so the e2e suite taps straight through.
4. **No tip within 30 s after any card** (`AFTER_CARD_MS` in `src/ui/tips.ts`).

## Measured after

The same 18 runs, with the gate simulated over the timeline (week by week):

- Shown cards: never more than 2 in any 4 weeks, by construction. None before week 8.
- Raw cards generated: 148–182 per run. Max queue 5–8, mean wait 1.8–3.7 weeks, max wait 8 weeks.
- Stale toasts: 0–7 per run out of about 155.

## Not fixed

- GAME-DESIGN.md §3 target 6 ("at most 2 popups per minute, never two within 20 s") is asserted for random event popups only (`EVENT_CLEAR`). All cards together still run at about 0.37 a week, above the 0.27 a week that target would allow for every card. Meeting it for every card needs fewer cards (for example a quarterly report only every other quarter, or combos as chimes after the first few), not more pacing.
- Event cards (`pendingEvent`) never go stale: they are choices. They wait their turn like any card.
