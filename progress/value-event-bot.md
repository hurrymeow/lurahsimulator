# Value event bot

- The scorecard timeline logs every event answer (`kind: 'pick'`, card, option, stage).
- New event policy `'value'` in `tests/scorecard/driver.ts`: weighs Rupiah, Popularitas, Viral, Orang Inside and income effects in weeks of net income and takes the best affordable option. The builder uses it; the hint bot keeps the free first option because of a hint gap (a combo whose pieces all stand but cannot be joined).
- Builder star times stay within a minute of main; all six seeds reach Kel3.
- From the Kelurahan on, 28 of 30 cards always get the same answer, the four Kecamatan visits worst. Numbers: `decisions/value-event-bot.md`.
