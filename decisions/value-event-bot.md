# The builder bot weighs event cards

TODO item: "Bots answer events by fixed rule, so no measure shows a real dilemma". Done when the timeline logs each event pick, and from the Kelurahan on no option wins on every card it appears on.

## What changed (scorecard only, no game change)

- The timeline logs every event answer: `{ kind: 'pick', id, choice, stage }` (`tests/scorecard/driver.ts`).
- A third event policy, `'value'`, puts each option on one scale, in weeks of net income (the sim's "month" is one week), and takes the best option it can afford (`choiceValue`, `bestValue`):
  - Rupiah: the real price from `eventCost`, divided by net income.
  - Popularitas: 0.1 weeks a point; 0.2 below 50, 0.05 above 80.
  - Viral: 0.03 weeks a point; nothing at 85 or more.
  - Orang Inside: 6 / max(10, stock) weeks a point, so it is cheap when the stock is large.
  - An income cut or boost (`incomePct`, a timed modifier): its weeks times the share of income it touches.
  - Outcomes count at their weighted mean; a staff send at its base odds. A stamp counts 0.05 weeks, a clean audit 0.5.
  - The Tim Audit rule stays: a bot chasing the clean-audit goal still pays for it.
- The builder uses `'value'`. The hint bot stays on the free first option (see below). Other types keep their policies.

## Why not the hint bot as well

With `'value'`, hint seed 6 went down a different event path, its map filled up differently, and it stalled at RT 2★ for 600 weeks with Rp 1 milyar in the kas. The step said "Tongkrongan" the whole time. All three pieces stood (three Pos Ronda, three Warung, four Wifi), but no tile could join them: every road-fed tile beside a Pos Ronda and Warung pair held an occupied Rumah, and the one free tile beside a Warung and Wifi pair sat on a road stub that joins no street. The bot cannot fix that without laying roads or emptying houses, and neither can the hint: `easiestCombo` only checks that a missing piece has a site, so once every piece stands it keeps naming a combo that cannot close. That is a game gap, logged as a TODO item, not part of this change. Until it is fixed, the hint bot keeps its old event rule so its scorecard does not move.

## Measured

Builder, seeds 1 to 6, median minutes at 1x:

| | RW1 | RW2 | RW3 | Kel1 | Kel2 | Kel3 |
|---|---|---|---|---|---|---|
| main (free first option) | 10.3 | 17.8 | 24.1 | 30.8 | 36.8 | 46.4 |
| value policy | 10.7 | 19.1 | 23.2 | 29.9 | 36.8 | 46.4 |

All six seeds reach Kel3 in both. Other types are unchanged.

Picks from the Kelurahan on (builder, 6 seeds, 30 kinds of card):

| Card | Picks (option: times) |
|---|---|
| kecamatanDigital | 1: 26 |
| kecamatanSehat | 1: 22 |
| kecamatanTertib | 1: 22 |
| kecamatan | 1: 16 |
| timAudit | 1: 6, 2: 8 |
| banjir | 0: 5 |
| cctv | 1: 5 |
| partTime | 1: 5 |
| hajatan, hibahTunai, lesGratis, pasarMalam, protesWarga | 1: 4 each |
| pangkalanOjol | 0: 4 |
| atapBocor, hibah, magang, pungli, truckSampah | 1: 3 each |
| festivalKuliner | 0: 3 |
| rapatWarga | 2: 3 |
| cabai, kerjaBakti, sisaAnggaran | 1: 2 each |
| lombaKampung | 2: 2 |
| startupPilot | 0: 2 |
| musimPindahan | 0: 1, 1: 1 |
| kkn, lombaKelurahan | 0: 1 |
| sembako | 1: 1 |

So the logging half of the item is done, and the measure now shows the other half: 28 of 30 Kelurahan cards always get the same answer from a player who weighs them. The four Kecamatan visits (86 cards) are the worst: option 1 wins every time. Most others lean on option 1 (pay) because, even after `EVENT_STAGE_COST`, 0.3 weeks of net income is cheap next to 1 to 4 Popularitas. Retuning those cards is game balance and goes in its own TODO item.
