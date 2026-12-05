# Late event cards, third pass: Atap Bocor, Hibah Tunai, Part Time

TODO item: "Bots answer events by fixed rule, so no measure shows a real dilemma". After #511, three cards still got one answer every time on seeds 1 to 12 (builder and hint, from the Kelurahan on). Their cause was not traced.

## Cause

In the late game the bots' Popularitas stays between about 53 and 72, where the value policy (`choiceValue`) weighs it flat at 0.1 weeks of income a point. Viral sits at its 85 cap about half the time, and there it is worth nothing (`decisions/late-event-cards-2.md`). Sends are valued at their base odds (55%).

| Card | Safe side | Other side (expected) | Main |
|---|---|---|---|
| Atap Bocor | buckets: −0.2 weeks | send a crew: 0.55 × 0.2 + 0.45 × (−0.7 − 0.15) = −0.27 | buckets, 15 of 15 |
| Hibah Tunai | give it back: +0.2 | book it: 0.55 × 0.5 + 0.45 × (0.3 − 0.3) = +0.28 | book it, 15 of 15 |
| Part Time | say no: −0.1 | allow: +0.02 at the Viral cap, +0.1 below it | allow, 17 of 17 |

Each card leaned one way by 0.07 weeks or more, and no state variable the bots move through could tip it.

## Change

Each card gets a lever from the bots' real state, Viral being capped or not, and its expected values move to straddle the safe side.

| Card | Before | After |
|---|---|---|
| Atap Bocor: send, win | +2 | +2, Viral +3 (the rooftop photo does the rounds) |
| Atap Bocor: send, lose | −7, income −15% | −6, income −15% |
| Hibah Tunai: give it back | +2 | +2, Viral +2 (the warga say so online) |
| Hibah Tunai: book it, lose | income +30%, −3 | income +20%, −3 |
| Part Time: allow, odds barista / fine / sleeps | 5 / 3 / 2 | 4 / 3 / 3 |
| Part Time: allow, sleeps in class | −4, income −5% | −6, income −5% |

Indonesian lines for the two new results are in `src/i18n/events-id.ts`. For a player, the staff member's stat still moves the send odds (Atap Bocor: rajin; Hibah Tunai: jujur), so a good crew or an honest bookkeeper tips the card.

## Measured

A probe scored each card in every third week the builder and hint spend at the Kelurahan or beyond (seeds 1 to 6, 693 states). It was a throwaway test and is not committed. Shares of states per option:

| Card | Main | This change |
|---|---|---|
| Atap Bocor | 100 / 0 | 58 / 42 |
| Hibah Tunai | 0 / 100 | 42 / 58 |
| Part Time | 0 / 100 | 59 / 41 |

Real picks, builder and hint pooled, seeds 1 to 12, from the Kelurahan on:

| Card (picks per option) | Main | This change |
|---|---|---|
| Atap Bocor | 15 / 0 | 5 / 6 |
| Hibah Tunai | 0 / 15 | 4 / 7 |
| Part Time | 0 / 17 | 4 / 10 |

Late cards seen 5 or more times with one answer: main 5 (Atap Bocor, Hibah Tunai, Part Time, Kampung Sehat, Kampung Digital); this change 4 (Kampung Sehat, Kampung Digital, PBB 6 of 6, Lomba Kelurahan 6 of 6). PBB and Lomba Kelurahan were one-sided on main too, but came up fewer than 5 times there (PBB 2).

All nine types, seeds 1 to 6, median minutes at 1x to each star (main / this change; one number where equal):

| Type | RT1 | RT2 | RT3 | RW1 | RW2 | RW3 | Kel1 | Kel2 | Kel3 |
|---|---|---|---|---|---|---|---|---|---|
| builder | 0.3 | 4.3 | 9.6 | 10.4 | 18.9 / 19.0 | 23.9 / 23.4 | 30.5 / 30.1 | 36.0 | 45.6 |
| shopkeeper | 0.5 | 3.7 | 7.1 | 8.2 | 19.1 / 20.3 | 21.9 / 21.8 | 28.5 | 33.6 | 43.2 |
| safety | 0.3 | 4.3 / 4.2 | 9.5 | 10.5 / 10.4 | 20.7 / 20.4 | 23.5 / 23.3 | 30.2 / 30.0 | 36.0 | 45.6 |
| cheapskate | 1.7 | 16.7 | 23.2 (5/6) | 24.1 (5/6) | 31.2 (4/6) | 40.9 (4/6) | 47.7 (4/6) | 61.6 (4/6) | 74.8 (3/6) |
| pencitraan | 0.3 | 4.3 | 9.5 | 10.7 | 20.5 | 24.0 | 30.7 | 36.8 | 46.4 |
| honest | 0.3 | 4.7 | 10.0 | 11.1 | 21.5 / 21.6 | 24.3 / 24.5 | 31.0 / 31.2 | 36.8 / 37.6 | 46.4 / 47.2 |
| hint | 0.3 | 4.5 | 10.9 / 10.7 | 11.7 / 11.5 | 17.9 | 24.0 / 23.8 | 30.7 / 30.5 | 38.4 / 37.6 | 48.0 / 47.2 |
| idle | none | | | | | | | | |
| random | 8.6 | 15.5 (1/6) | 16.8 (1/6) | 17.6 (1/6) | none | | | | |

Every type reaches the same stars on the same seeds. The largest move is the shopkeeper's RW 2★, 1.2 minutes later.

## Seen, not changed

- Lomba Kelurahan always gets "enter as you are": `choiceValue` ignores an option's `fx`, so the repaint's ×1.5 lomba score looks like Rp 2.5 million for Viral +3. This is a gap in the bot's model, not in the card.
- PBB always gets "pay on time": −0.1 weeks against −0.3 for paying late with the fine, in every sampled state. Paying a bill on time may be the intended answer. Whether PBB should be a dilemma is a design call.
