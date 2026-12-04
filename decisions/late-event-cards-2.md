# Late event cards, second pass: the eight that still had one answer

TODO item: "Bots answer events by fixed rule, so no measure shows a real dilemma" (left after #509: Hajatan, Hibah, KKN, Les Gratis, Magang, Padam, Pungli and Rapat Warga had one answer every time they came up 5 or more times).

## Method

The real picks are few: each card comes up a handful of times per run. So a probe also scored every option of the eight cards in the states the builder and the hint actually pass through. It sampled every third week from the Kelurahan on, seeds 1 to 6, about 700 states, with the scorecard's value policy (`choiceValue`). The probe was a throwaway test and is not committed.

What those states look like (10th / 50th / 90th percentile):

- Popularitas 53 / 61 / 72, so it is nearly always in the 50 to 80 band, where the policy weighs it flat.
- Orang Inside 33 / 61 / 73, so a point is worth 0.08 to 0.18 weeks, not the 0.6 the RT stock gives.
- Viral 84 / 85 / 88, so half the time it is at the 85 cap and worth nothing.

The levers that move a choice from state to state are therefore the Orang Inside stock and whether Viral is capped. Popularitas alone cannot split a card here.

## Cause, per card (main, share of sampled states)

| Card | Main | Why |
|---|---|---|
| Hajatan | permit 100% | Expected −0.3 Popularitas plus Orang Inside beat a sure −1. |
| Hibah | skip 100% | +50% of a week's income was worth less than 5 Popularitas at the flat weight. |
| KKN | desk 98% | Hosting cost the stage floor (0.3 to 0.4 weeks) for about 4.6 Popularitas expected. |
| Les Gratis | host 100% | Free, with no bad outcome. |
| Magang | take 100% | Free, 44% Orang Inside, a small loss otherwise, against a sure −1. |
| Padam | genset 100% | Waiting cost −3 and 15% of all income for two weeks. |
| Pungli | pay 100% | Refusing (−3) cost about the same as the 0.3-week floor, and paying won by a hair. |
| Rapat Warga | vote 100% | One Orang Inside (three at the Kelurahan) is cheap against a stock of 60. |

## Change (`src/data/eventsMore.ts`; Indonesian text in `src/i18n/events-id.ts`)

| Card | Before | After |
|---|---|---|
| Hajatan: permit, odds good / loud / favour | 5 / 3 / 2 | 5 / 4 / 1 |
| Hajatan: loud outcome | −6, Viral +4 | unchanged |
| Hibah: fill in the forms | −4, income +50% | −4, Viral +3, income +45% (the banner photo goes round) |
| KKN: host, best outcome | +8 | +10 |
| Les Gratis: give her the balai | free; +6 or Viral +6 and +2 | costs the fan (Rp 150 rb or 0.2 weeks, so the stage floor); +4, or Viral +6 and +1, or a new −3 outcome (the fan trips the fuse) |
| Magang: take her on, odds files / forms / post | 4 / 3 / 2 | 4 / 4 / 2 |
| Magang: forms outcome | −3 | −4 |
| Padam: wait it out | −3, income ×0.85 for 2 weeks | −1, income ×0.9 for 2 weeks |
| Pungli: refuse | −3 | −3, Viral +2 (someone films it) |
| Rapat Warga: vote by show of hands | 1 Orang Inside | 3 Orang Inside (9 at the Kelurahan, 12 at the Kecamatan) |

The prices on the card come from `eventCost`, so Les Gratis now shows its fan price without other changes.

## Measured

Probe, share of sampled states per option (seeds 1 to 6, builder and hint):

| Card | Main | This change |
|---|---|---|
| Hajatan | 0 / 100 | 52 / 48 |
| Hibah | 100 / 0 | 52 / 48 |
| KKN | 98 / 2 | 51 / 49 |
| Les Gratis | 0 / 100 | 51 / 49 |
| Magang | 0 / 100 | 54 / 46 |
| Padam | 0 / 100 | 46 / 54 |
| Pungli | 0 / 100 | 48 / 52 |
| Rapat Warga | 0 / 0 / 100 | 24 / 14 / 62 |

Real picks, builder and hint pooled, from the Kelurahan on (Banjir has one option and is left out):

| Seeds 1 to 12 | Cards seen | One answer every time | Of those, seen 5 or more times |
|---|---|---|---|
| main | 35 | 18 | 15 |
| this change | 36 | 10 | 5 |

| Card (picks per option) | Main | This change |
|---|---|---|
| Hajatan | 0 / 17 | 4 / 11 |
| Hibah | 9 / 0 | 5 / 6 |
| KKN | 18 / 0 | 4 / 5 |
| Les Gratis | 0 / 13 | 8 / 5 |
| Magang | 0 / 12 | 3 / 3 |
| Padam | 0 / 9 | 7 / 5 |
| Pungli | 0 / 12 | 2 / 4 |
| Rapat Warga | 0 / 0 / 12 | 2 / 4 / 9 |

Still one answer on 5 or more sightings: Kampung Sehat and Digital (their own TODO item), Atap Bocor (always keep it, 15 times), Hibah Tunai (always send, 15) and Part Time (always allow, 17). These three were one-sided on main too (7, 9 and 8 times). Lomba Kelurahan and Pasar Malam, one-sided on main, now come up fewer than 5 times.

All nine types, seeds 1 to 6, median minutes at 1x (main / this change):

| Type | RW1 | RW2 | RW3 | Kel1 | Kel2 | Kel3 |
|---|---|---|---|---|---|---|
| builder | 10.2 / 10.4 | 18.9 / 18.9 | 23.2 / 23.9 | 29.9 / 30.5 | 36.0 / 36.0 | 45.6 / 45.6 |
| shopkeeper | 8.1 / 8.2 | 19.4 / 19.1 | 21.6 / 21.9 | 28.3 / 28.5 | 33.6 / 33.6 | 43.2 / 43.2 |
| safety | 10.5 / 10.5 | 20.2 / 20.7 | 23.2 / 23.5 | 29.9 / 30.2 | 36.0 / 36.0 | 45.6 / 45.6 |
| cheapskate | 24.1 / 24.1 (5/6) | 31.2 / 31.2 (4/6) | 40.9 / 40.9 (4/6) | 47.7 / 47.7 (4/6) | 61.6 / 61.6 (4/6) | 74.8 / 74.8 (3/6) |
| pencitraan | 10.7 / 10.7 | 19.4 / 20.5 | 23.5 / 24.0 | 30.2 / 30.7 | 36.0 / 36.8 | 45.6 / 46.4 |
| honest | 11.1 / 11.1 | 22.1 / 21.5 | 24.7 / 24.3 | 31.4 / 31.0 | 37.6 / 36.8 | 47.2 / 46.4 |
| hint | 11.0 / 11.7 | 18.2 / 17.9 | 24.0 / 24.0 | 30.7 / 30.7 | 38.4 / 38.4 | 48.0 / 48.0 |
| idle | none / none | | | | | |
| random | 15.8 (2/6) / 17.6 (1/6) | | | | | |

Every type keeps its stars and every time is within 1.1 minutes. The random placer reaches RW 1★ on one seed fewer. It always takes the free first option, so on seed 3 Padam's milder "wait it out" in week 24 changed the random draws from there on. Its run then stays at RT with one star, as four of its other seeds already do. That comes from the reshuffled draws, not from a harder game.

## Seen, not changed

- Not traced: why Atap Bocor, Hibah Tunai and Part Time stay one-sided after #509 evened their expected Popularitas. They are left for the next pass.
- The split now rests mostly on Viral sitting at its 85 cap, because the bots' Popularitas never leaves the 50 to 80 band. That is a property of the bots' kampung, not of the cards. A player with low Popularitas weighs these cards differently.

## Verdict

Self-approved per TODO.md: the measure moved the right way, no type lost a star, and the times hold.
