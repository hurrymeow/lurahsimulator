# Scorecard refresh, 2026-12-07

TODO item: "Fix the remaining scorecard Fails that have a clear cause". Its done-when is: each balance row passes or has a stated reason in decisions/. The committed `scorecard/scorecard.md` was from an older Nightly (9 Pass, 12 Fail, 6 Unknown). The TODO item still quoted 3 Pass, 14 Fail. The Nightly's own report artifact cannot be downloaded from an agent session, because the artifact host is outside the network allowlist.

## Run

`npm run scorecard` on main at e1fd4d6 (after #515), with a clean `scorecard/.cache`: 9 bots on seeds 1 to 10, the Kecamatan runs, takeovers, the worst-event chain and the T2 screen checks. It took 15.6 minutes on 4 cores. The result is **14 Pass, 10 Fail, 3 Unknown**. `scorecard/scorecard.md` and `scorecard/golden-trend.json` are replaced with this run.

## Each Fail, and why it is still open

| Row | Evidence | Status |
|---|---|---|
| 5 Meters stay in play | Viral pinned 51% (B0), 37% (B1), 33% (B2); Aman pinned 71% (B2), 100% (B3 and B4) | Viral: the low bands sit at 0 before any Viral source (known). Aman B3 and B4: not traced. Pinned at the floor or the cap is not split out. |
| 7 Goal cadence | 46 goal-gap misses, for example seed 1 B3 320 s | Known: needs checklist lines between stars (content, the plan in `decisions/scorecard-bot-fixes-nightly.md`). |
| 8 Three horizons | Short and mid both 92% (bar 90%, passes). Long: Sejahtera changed between 283 of 380 stop points (74%) | Not traced: what the long-horizon bar wants. |
| 11 Novelty and content depth | 1 gap (seed 8 B1 32 s); last new unlock at minute 18 at 2x, bar about 420 | Content: Act 3 and the stages after the Kecamatan do not exist. It cannot pass on balance. |
| 12 Star rewards | Kecamatan 2★ and 3★ bring one kind each; 3 stars with no new system (bar 1) | Content: GAME-DESIGN.md gives Kecamatan 2★ no unlock, and 3★ ends in an SK to a stage that is not built. A design call for the owner (Kecamatan slice 2). |
| 15 Cost curve and snowball | Median 37 s (passes); income over cost growth 3.06x and 3.01x (bar 0.7 to 1.5) | Known since `decisions/sprawl-rw-seams.md`: the growth half never moved. Needs dearer later content or slower income. A balance pass that touches every stage. |
| 17 No dominant strategy | RT 3★ slowest over fastest 1.34x (bar 1.3x) | A 0.04x margin on RT 3★. Next candidate for a small fix. |
| 19 Laporan vs Sejahtera | Pencitraan −4% to 7% faster (bar 10 to 30%) | Design: there are no endings yet, so the honest and Pencitraan paths cannot end differently. |
| 20 Management load | Peak actions a minute B3 49 (bar 44, 1.5x the B2 peak) | Not traced. Next candidate: which actions crowd B3. |
| 21 Combo discovery | Random placer median 1 combo in 15 min (bar 3); book reader 78% (passes); strip only 28% | The random placer row is a placement-luck measure. Not traced further. |

Unknown: 23 (every sub-check passes, and the forced chain now recovers in 10 of 10 runs, but the row still reads Unknown), 25 (no endings), 26 (optional New Game+).

## Next

Rows 17 and 20 are the two with a small margin and no content dependency. Rows 11, 12 and 19 wait on content or a design call. Rows 5 (Aman), 8 and 21 need a trace first.
