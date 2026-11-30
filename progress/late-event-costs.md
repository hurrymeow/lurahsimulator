# Late event costs

- Paid event options keep their weight from the Kelurahan on: at least 0.3 months of net income (0.4 at the Kecamatan), and 3x (4x) the listed Orang Inside. Free options stay free. `EVENT_STAGE_COST` in `src/sim/balance.ts`, applied in `eventCost`.
- Scorecard bots judge affordability on the real event price.
- Late paid options went from a median 0.04 months and 1 Orang Inside to at least 0.3 months and a median 3. Star times unchanged for all nine types on seeds 1 to 6.
- Test: `tests/events.test.ts`. Numbers: `decisions/late-event-costs.md`.
