# Scorecard

Generated 2026-12-07 by `npm run scorecard`. Checklist: GAME-DESIGN.md section 8. Wall times are at 1x unless said (8s a tick).

**14 Pass · 10 Fail · 3 Unknown** of 27 items. Unknown means the harness cannot judge the item yet, and says why.

| # | Item | Tier | Verdict | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Always a useful next move | T1 | Pass | Longest wait with nothing affordable: 0s at 1x (bar 60s). Proxy: a new non-decor kind, a Rumah with beds short, the easiest combo's missing piece, an allowed upgrade, a repair, a permit skip or a neighbour visit. Not the goal ETA. |
| 2 | Data lint: nothing dead | T1 | Pass | No orphan buildings, events, traits (10) or combos (27). |
| 3 | Growth shows on the map | T2 | Pass | Check: the map draws more buildings at each RT star, 1★ to 3★, on the developer seed (N not set yet). It counts the draw list, not sprites in view. Spec passed in en and id at 412px. |
| 4 | Skill matters | T1 | Pass | Idle over builder, median star time (bar 2x, from 2★): RT 2★ idle never, RT 3★ idle never, RW 1★ idle never, RW 2★ idle never, RW 3★ idle never, Kel 1★ idle never, Kel 2★ idle never, Kel 3★ idle never. |
| 5 | Meters stay in play | T1 | Fail | Pinned within 5 of floor or cap for 25%+ of ticks: Viral B0 51%, Viral B1 37%, Viral B2 33%, Aman B2 71%, Aman B3 100%, Aman B4 100%. |
| 6 | Causes are legible | T1 | Pass | 831 of 831 Popularitas drops over 2 had a logged cause (a pop number or a bad notice). Shown check: a queue-caused fall names its cause in the Log sheet; not every drop is checked. Spec passed in en and id at 412px. |
| 7 | Goal cadence and stop points | T1 | Fail | 46 misses, for example seed 1 B1 goal gap 120s; seed 1 B3 goal gap 320s; seed 1 B4 goal gap 288s. 10 seeds. Payoff screens counted: star, SK, quarterly report. |
| 8 | Three horizons at once | T1 | Fail | Short goal (a checklist line met or the Now strip's step) within 2 min on 92% of 3270 builder ticks after minute 2, mid goal (a star, SK or Lomba) within 15 min on 100% (both 92%, bar 90%). Long: Sejahtera, the value the 2045 Emas bar shows, changed between 283 of 380 consecutive stop points. |
| 9 | Goals say what is missing | T2 | Pass | Every goal line in the data renders a count or a name. The screen check is T2. |
| 10 | Gates that loosen | T1 | Pass | No gap over 2x the star gap for any strategy bot. The cheapskate bar is its own check (item 17). |
| 11 | Novelty and content depth | T1 | Fail | Novelty gaps over the band max: 1 (e.g. seed 8 B1 32s). Last new unlock, combo or stage at minute 18 at 2x. The 8h run needs content to about minute 480. |
| 12 | Star rewards | T1 | Fail | Cheapest new non-decor building affordable within 30s: 70 of 70 star events. Stars with under 2 kinds: Kec 2★, Kec 3★. Longest run without a new system: 3 stars (bar 1). |
| 13 | Sources and sinks | T1 | Pass | Every resource, Dana, Stempel and Anggaran included, moves up and down in every band it exists in. Orang Dalam is judged from B2 (decisions/scorecard-design-calls-T5.md). |
| 14 | Cash health | T1 | Pass | Cash over 5x the next key item for up to 1.1 min (bar 3 min). Lowest cash: builder 0.0M. Idle debt is by design: after the grace weeks broke drains Popularitas (safetyNet). |
| 15 | Cost curve and snowball | T1 | Fail | Seconds of income to afford the dearest key item, B0 to B4: median 37s (bar 30 to 120s), 95th percentile 87s (bar 300s). Income over cost growth RT to RW 3.06x, RW to Kelurahan 3.01x (bar 0.7 to 1.5). |
| 16 | Diminishing returns | T1 | Pass | Top spend share by building kind per band (proxy: spend share, not star time saved; Rumah, Warung and Jalan Setapak exempt): B0 kantorRT 72%, B1 kebunSayur 70%, B2 wifi 24%, B3 portal 10%, B4 pasar 21%. No kind leads more than 2 bands. |
| 17 | No dominant strategy | T1 | Fail | Slowest over fastest of builder, shopkeeper, safety-first and Pencitraan (bar 1.3x, and a gap of at least 2 min): RT 3★ 1.34x. Cheapskate never stranded (reaches RT 2★, every takeover progresses): yes. "No bot wins every metric" is not checked. |
| 18 | Every choice has a cost | T1 | Pass | No strictly dominated option. Fixed results compared directly; rolled outcomes by their probability-weighted mean resource change. |
| 19 | Laporan vs Sejahtera | T1 | Fail | Pencitraan faster to the last star both reach, by seed (bar 10 to 30%): 7%, 3%, 3%, 0%, -3%, 0%, 3%, 4%, -3%, -4%. Honest ends higher on Sejahtera in 9 of 10 seeds. Endings differ in 0 (no endings exist yet, so stage and stars stand in). |
| 20 | Management load | T1 | Fail | Most actions in a minute, by band: B0 9, B1 11, B2 29, B3 49, B4 43, B5 0, B6 0, B7 0, B8 0. Bar: no band above 1.5x the B2 peak (44). An action is a placement, an upgrade, a repair, an event answer or a promotion. |
| 21 | Combo discovery | T1 | Fail | Random placer finds a median 1 combos in the first 15 min (bar 3). Book reader finds 78% of the 29 combos any bot found (bar 65 to 85%). Strip only finds 28%. Bots found 29 different combos in all (27 base combos plus stage combos exist). |
| 22 | Calendar rhythm | T1 | Pass | Fixed beats: Triwulan ranking and quarterly report every 12 weeks, warned 96s ahead; Lomba Agustusan, warned 96s ahead (bar 30s). Big days: the Lomba comes every 12.8 min (bar 10 min apart). Beats per stage are not counted by stage yet. |
| 23 | Reliability: seeds, bad luck, recovery | T1 | Unknown | RT 1★ to 3★ on target in 10 of 10 seeds, spread under 1.5x. Soft-lock check: a builder bot took over an idle game at mid-state in 15 of 15 runs and still earned a star or a goal. Worst chain (banjir, cabai, truckSampah, padam, one a week after RT 1★ and RW 1★, free choice): next star within 2x target in 10 of 10 runs, slowest at 1.95x target. |
| 24 | Stage change feels new | T1 | Pass | Each stage's first star opens buildings, and arrives within the star gap of promotion. Old map weekly income 5 min after each promotion is above 0 in 10 of 10 seeds. |
| 25 | The run ends | T1 | Unknown | Act 3 and the endings do not exist yet. The builder bot finishes all content at minute 45 at 1x against a target near 480. |
| 26 | Replay drivers (optional New Game+) | T3 | Unknown | A design check, not a sim measurement. Not required for the core 8h. |
| 27 | Coming back | T2 | Pass | Check: save, reload, wait 5s; same buildings and residents, the same goal line on screen, legibility scan clean, screenshot kept. Spec passed in en and id at 412px. |

## Star times by bot

Median minute each star was earned, over the seeds that got there. A count in brackets means some seeds never did. A dash means fewer than half did.

| Bot | Seeds | RT 1★ | RT 2★ | RT 3★ | RW 1★ | RW 2★ | RW 3★ | Kel 1★ | Kel 2★ | Kel 3★ | Final pop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| idle | 10 | – (0/10) | – (0/10) | – (0/10) | – (0/10) | – (0/10) | – (0/10) | – (0/10) | – (0/10) | – (0/10) | 11 |
| builder | 10 | 0.3 | 4.3 | 9.1 | 9.9 | 19.2 | 22.8 | 29.5 | 35.2 | 44.8 | 476 |
| shopkeeper | 10 | 0.5 | 3.7 | 7.0 | 8.1 | 20.7 | 22.3 | 29.0 | 34.4 | 44.0 | 415 |
| safety | 10 | 0.3 | 4.2 | 9.4 | 10.3 | 20.4 | 22.9 | 29.6 | 36.8 | 46.4 | 469 |
| cheapskate | 10 | 1.7 | 17.0 | 23.2 (9/10) | 24.1 (9/10) | 32.0 (7/10) | 41.7 (7/10) | 48.5 (6/10) | 62.4 (5/10) | – (4/10) | 232 |
| pencitraan | 10 | 0.3 | 4.3 | 7.5 | 9.1 | 19.8 | 23.7 | 30.4 | 36.8 | 46.4 | 440 |
| honest | 10 | 0.3 | 4.7 | 9.9 | 11.0 | 21.3 | 23.9 | 30.6 | 36.8 | 46.4 | 467 |
| random | 10 | 9.6 (9/10) | – (2/10) | – (2/10) | – (2/10) | – (0/10) | – (0/10) | – (0/10) | – (0/10) | – (0/10) | 74 |
| hint | 10 | 0.3 | 4.5 | 10.1 | 11.1 | 17.7 | 23.8 | 30.5 | 37.6 | 47.2 | 421 |

## Band table, B0 to B5

Worst seed per bot and band. A dash means the run ended before the band began (or the bot stops at the last star). Gaps are inside the band window only. A stop point is a star, a promotion or a report. Bars: GAME-DESIGN.md section 8.

### Novelty max (seconds) (bar 16, 30, 30, 45, 60 for B0 to B4)

| Bot | B0 | B1 | B2 | B3 | B4 | B5 |
| --- | --- | --- | --- | --- | --- | --- |
| idle | 40 | 64 | 72 | 72 | 96 | 72 |
| builder | 16 | 32 | 24 | 8 | 32 | – |
| shopkeeper | 24 | 24 | 8 | 8 | 32 | – |
| safety | 16 | 32 | 16 | 16 | 40 | – |
| cheapskate | 24 | 40 | 56 | 24 | 56 | 64 |
| pencitraan | 16 | 24 | 16 | 8 | 40 | – |
| honest | 16 | 24 | 16 | 8 | 40 | – |
| random | 40 | 64 | 64 | 64 | 96 | 96 |
| hint | 16 | 32 | 16 | 8 | 40 | – |

### Goal max (seconds) (bar 90, 120, 180, 240 for B1 to B4)

| Bot | B0 | B1 | B2 | B3 | B4 | B5 |
| --- | --- | --- | --- | --- | --- | --- |
| idle | 60 | 164 | 600 | 900 | 1800 | 1200 |
| builder | 44 | 136 | 268 | 332 | 440 | – |
| shopkeeper | 36 | 88 | 220 | 408 | 440 | – |
| safety | 44 | 128 | 300 | 344 | 496 | – |
| cheapskate | 52 | 108 | 440 | 328 | 1800 | 1200 |
| pencitraan | 44 | 136 | 272 | 396 | 440 | – |
| honest | 44 | 144 | 228 | 408 | 344 | – |
| random | 60 | 240 | 600 | 764 | 1800 | 1200 |
| hint | 44 | 144 | 272 | 328 | 272 | – |

### Star gap (minutes between stars or a promotion) (bar 4 min RT, 7 min RW, 10 min Kelurahan, 15 to 25 min Kecamatan)

| Bot | B0 | B1 | B2 | B3 | B4 | B5 |
| --- | --- | --- | --- | --- | --- | --- |
| idle | 1.0 | 4.0 | 10.0 | 15.0 | 30.0 | 20.0 |
| builder | 0.7 | 3.4 | 5.9 | 6.5 | 9.6 | – |
| shopkeeper | 0.6 | 2.9 | 7.5 | 8.6 | 9.6 | – |
| safety | 0.7 | 3.4 | 5.1 | 6.7 | 11.2 | – |
| cheapskate | 1.0 | 3.3 | 10.0 | 11.3 | 30.0 | 20.0 |
| pencitraan | 0.7 | 3.5 | 6.9 | 6.6 | 9.6 | – |
| honest | 0.7 | 3.8 | 6.1 | 9.1 | 9.6 | – |
| random | 1.0 | 4.0 | 10.0 | 15.0 | 30.0 | 20.0 |
| hint | 0.7 | 3.8 | 8.5 | 8.9 | 9.6 | – |

### Stop point gap (minutes) (bar 15 min in B3 and B4, 20 min in B5)

| Bot | B0 | B1 | B2 | B3 | B4 | B5 |
| --- | --- | --- | --- | --- | --- | --- |
| idle | 1.0 | 1.6 | 1.6 | 1.6 | 1.6 | 1.6 |
| builder | 0.7 | 1.6 | 1.6 | 1.6 | 1.6 | – |
| shopkeeper | 0.6 | 1.6 | 1.6 | 1.6 | 1.6 | – |
| safety | 0.7 | 1.6 | 1.6 | 1.6 | 1.6 | – |
| cheapskate | 1.0 | 1.6 | 1.6 | 1.6 | 1.6 | 1.6 |
| pencitraan | 0.7 | 1.6 | 1.6 | 1.6 | 1.6 | – |
| honest | 0.7 | 1.6 | 1.6 | 1.6 | 1.6 | – |
| random | 1.0 | 1.6 | 1.6 | 1.6 | 1.6 | 1.6 |
| hint | 0.7 | 1.6 | 1.6 | 1.6 | 1.6 | – |


## Kecamatan rows (hint path)

The hint bot plays a new game to Kelurahan 3 stars, then the Kecamatan bot plays on. 1 of 1 seeds reached the Kecamatan, 0 reached its 3rd star. Times are at 1x. Bot gaps are logged, not counted as game fails.

| Seed | Promoted (min) | 1★ / 2★ / 3★ after promotion (min) | First pinjol after promotion | Longest stop gap (report counts) | Longest gap, stars only | Longest novelty / goal gap | Pinjol at end | Judol peak / mean (%) | Baliho share of income (%) | Baliho Rp a week |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 49.7 min | 15.1 | 0.1 min | 1.6 min | 78.3 min | 0.9 min / 18.3 min | 27% | 86 / 74.5 | no Baliho | – |

| Row | Bar | Result | Verdict |
| --- | --- | --- | --- |
| First pinjol case | within 3 min of promotion | 1 of 1 seeds in time. Median 0.1 min where it happened; never on 0 seeds. | Pass |
| Stop point every 20 min | longest gap at most 20 min | With a report counted as a stop (as scorecard item 7 does): 1 of 1 seeds, longest 1.6 min. Reports come every ~1.6 min, so this cannot fail. Stars and promotion only: 0 of 1 seeds, longest 78.3 min. | Fail (stars only) |
| Judol share and Baliho income | measured, no bar yet | Judol mean share 74.5% (median of seeds). Baliho never built by the bot. | Measured |


## Soft-lock takeover

An idle or random bot plays to mid-game, then a builder bot takes over the state. It must earn a star or finish a goal line within 150 ticks (20 min).

| Seed | From | At tick | Progressed | Detail |
| --- | --- | --- | --- | --- |
| 1 | idle | 120 | yes | 4 stars, 10 goal lines (had 0 stars) |
| 1 | random | 100 | yes | 3 stars, 8 goal lines (had 1 stars) |
| 1 | cheapskate | 100 | yes | 1 stars, 3 goal lines (had 1 stars) |
| 2 | idle | 120 | yes | 4 stars, 10 goal lines (had 0 stars) |
| 2 | random | 100 | yes | 5 stars, 18 goal lines (had 1 stars) |
| 2 | cheapskate | 100 | yes | 3 stars, 6 goal lines (had 1 stars) |
| 3 | idle | 120 | yes | 4 stars, 9 goal lines (had 0 stars) |
| 3 | random | 100 | yes | 5 stars, 11 goal lines (had 0 stars) |
| 3 | cheapskate | 100 | yes | 0 stars, 1 goal lines (had 1 stars) |
| 4 | idle | 120 | yes | 1 stars, 6 goal lines (had 0 stars) |
| 4 | random | 100 | yes | 4 stars, 13 goal lines (had 1 stars) |
| 4 | cheapskate | 100 | yes | 3 stars, 7 goal lines (had 1 stars) |
| 5 | idle | 120 | yes | 1 stars, 6 goal lines (had 0 stars) |
| 5 | random | 100 | yes | 5 stars, 10 goal lines (had 0 stars) |
| 5 | cheapskate | 100 | yes | 3 stars, 7 goal lines (had 1 stars) |

## Changes since the last golden trend

- 1 Always a useful next move: Fail to Pass
- 8 Three horizons at once: Unknown to Fail
- 13 Sources and sinks: Fail to Pass
- 14 Cash health: Fail to Pass
- 16 Diminishing returns: Unknown to Pass
- 17 No dominant strategy: Pass to Fail
- 18 Every choice has a cost: Unknown to Pass
- 20 Management load: Pass to Fail
- 23 Reliability: seeds, bad luck, recovery: Fail to Unknown
- 24 Stage change feels new: Unknown to Pass
- 27 Coming back: Fail to Pass

## Not measured yet

- 23 Reliability: seeds, bad luck, recovery (T1): RT 1★ to 3★ on target in 10 of 10 seeds, spread under 1.5x. Soft-lock check: a builder bot took over an idle game at mid-state in 15 of 15 runs and still earned a star or a goal. Worst chain (banjir, cabai, truckSampah, padam, one a week after RT 1★ and RW 1★, free choice): next star within 2x target in 10 of 10 runs, slowest at 1.95x target.
- 25 The run ends (T1): Act 3 and the endings do not exist yet. The builder bot finishes all content at minute 45 at 1x against a target near 480.
- 26 Replay drivers (optional New Game+) (T3): A design check, not a sim measurement. Not required for the core 8h.
