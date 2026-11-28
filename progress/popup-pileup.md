# Popup pile-up

- New `chime` notice flag: fanfare sound and pulse, then a toast. Routine unlocks, the ranking win and the third star (an SK follows) chime instead of blocking.
- The quarterly report card shows the quarter's ranking result.
- The modal queue is paced in game time: at most 2 cards in 4 weeks, none in the first 8 weeks, a card waiting over 8 weeks toasts instead. Cards the player asked for and the SK skip it. Off under `?debug`.
- Tips wait 30 s after any card and until week 8.
- Scorecard timeline gains `card` events for blocking notices.
- Tests: `tests/popupQueue.test.ts` (pacing), `tests/e2e/ui.spec.ts` (the third star toasts, the SK is the card).
- Numbers and what is left: `decisions/popup-pileup.md`.
