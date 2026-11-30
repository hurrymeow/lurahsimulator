# Late event choices keep their weight

TODO item: "Late event choices cost nothing". Done when, in the timeline, no event option is picked by every climbing bot on every seed from the Kelurahan on.

## Measured before

Builder, shopkeeper, hint and safety bots, seeds 1 to 3, every event card from the Kelurahan on (350 cards):

- Net income was 20 to 46jt a month, the kas 39jt to 1.8 milyar, Orang Inside 33 to 75.
- Rupiah options cost a median 0.04 months of net income (0.01 at least); 208 of 276 cost under 0.1 months. The inspection shortcuts cost 0.02 to 0.05 months.
- Orang Inside options cost 1, a median 1.6% of the stock on hand.
- The free side costs 1 to 4 Popularitas, sometimes a short income cut.

So the paid side was nearly free from the Kelurahan on: the prices were set at the RT. Only some options (Padam's genset, 0.5 months) already scaled with income.

## What changed

`eventCost` (`src/sim/events.ts`) applies a stage floor, `EVENT_STAGE_COST` in `src/sim/balance.ts`:

| Stage | Least Rupiah price of a paid option | Orang Inside price |
|---|---|---|
| RT, RW | as before | as listed |
| Kelurahan | 0.3 months of net income | 3x listed |
| Kecamatan | 0.4 months of net income | 4x listed |

A free option stays free. An option already dearer than the floor (the genset) keeps its price. The card already draws prices from `eventCost`, so labels need no change.

The scorecard bots now judge "can I afford it" on the real price (`eventCost`), not the listed base.

## Measured after

The same 350 cards: Rupiah options cost at least 0.3 months (none under 0.1), Orang Inside options a median 3 (4.8% of the stock).

Nine player types, seeds 1 to 6, main against the branch: every star lands on the same tick for every type. Only the safety bot pays for events, it can still afford the floor, and stars land on quarter ticks.

## The done-when, as written

The bots answer events by fixed policy: seven types always take the free first option, and the safety bot takes the dearest option it can afford. So "no option is picked by every climbing bot on every seed" holds on main and on the branch alike, and cannot tell a weighty choice from a free one. It is judged here on price instead: from the Kelurahan on no paid option costs under 0.3 months of income or 3 Orang Inside.

## Not fixed

- The bots have no sense of what an option is worth, so no bot measure shows whether a choice is a real dilemma. A value-aware event bot (Rupiah, Popularitas and Orang Inside on one scale, picking the best expected value) would make the TODO's check meaningful.
- The free side's Popularitas cost (1 to 4) does not scale. With Popularitas pinned high late (row 5), losing 3 rarely matters.
