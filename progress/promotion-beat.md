# Promotion beat

- Accepting an SK plays its own 2.6 s beat: the Surat Keputusan drops in, a SAH stamp slams on with the fanfare, the camera pulls back from the old zoom over the grown map, then the goal pill pops.
- The popup queue holds every card until the beat ends; a tap skips it. Effects off: still letter, camera jumps.
- `?debug` skips it; `?debug&beat` turns it on.
- New: `src/ui/promoBeat.ts`, strings `promo.letter` and `promo.stamp` (id, en), styles in `src/style.css`.
- Tests: two e2e tests in `tests/e2e/ui.spec.ts` (RW stage): the beat, its legibility, no card during it, the pull-back to the overview, and tap to skip.
- Why and what is left: `decisions/promotion-beat.md`.
