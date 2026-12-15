# Screen bot: build where a road reaches, repair, leave build mode, and stop combo loops

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-wall-time.md` (#527).

## What the Nightly showed
Nightly 49563980054 (main at cb47e9f, the first with #527): 360-id 95 of 136 right (70%), 412-en 73 of 82 (89%), no RT 3★. A local run of main matched it: 360-id ended at game second 1200 with 2 residents against "reach 25". Its last screen showed "Tanpa jalan" (no road) on almost every house: a building no path reaches is idle (`isWorking` in `src/sim/state.ts`) and houses no one.

## Fixed
- **Roads.** After a tap the place bar warns "No path beside this tile yet..." (`build.noRoad`) on a tile no road reaches. The bot reads the warning, taps on for a tile without it, and keeps the first warned tile only for when none has a road. This is what lifted residents from 2 to about 50 by game second 800.
- **Repair all.** The bot taps the Repair all chip (`#cs-fix`) when it shows and is not red (the kas covers it). Broken buildings ("!") earn nothing.
- **Leaving build mode.** Once a tile is chosen, the bar's ✕ (`#place-exit`) hides and the float's ✕ (`#place-cancel`) shows. The bot tapped the hidden one, stayed in build mode, and build mode pauses the game: one run stood at game second 480 for the rest of its wall time. It now taps whichever ✕ shows, and the harness leaves build mode after every action. A Place button hidden by a card is now a miss, not a crashed run.
- **Combo loops.** With every piece of a combo owned but apart (Kafe Taman: Pohon Rindang, Balai-balai Bambu, Rumah Makan level 2+), the bot built Pohon Rindang 37 times, each a full scan of the map, which ate most of the wall time. Now it builds each piece once more, from rings round where it put the piece the line wants upgraded, and after it places one (or three tries find no spot) it turns to the other lines for six actions before trying that piece again. Never retrying stalled both runs on Rapat Malam, so the retry stays.
- **Rumah is not Rumah Makan.** A piece is a whole entry of the "Place side by side" line, so Rumah is no piece of "Rumah Makan (level 2+)".
- The place bar is read once per tap (Place on, the warning) instead of in three calls.

## Tried and reverted
Remembering tapped tiles that were taken or roadless, to save taps on a crowded map: it moved the first Rumahs, which then took the one road-fed tile beside the Kantor RT, and both runs stalled on Rapat Malam (31% and 41% right). A tap log showed every gold tile beside the Kantor warning "no road".

## Result (local, both projects)

| Run | 412-en | 360-id |
|---|---|---|
| Main (cb47e9f), local | 71 of 86 (83%), Pasar Pagi stalls, game second 1080 at the wall | 91 of 104 (88%), 2 residents at the end |
| This branch | 78 of 96 (81%), 3 combos, 52 of 55 residents at game second 728 | 86 of 100 (86%), 3 combos, 49 of 55 residents at game second 792 |

Both runs now meet every RT 3★ line but residents (and 360-id Popularitas, 27 of 65) when the 14-minute wall clock stops them.

## Not fixed
- RT 3★ is still not reached. The limit is wall time: placing takes 600 to 700 s of the 14 minutes, because each build taps tile after tile on a crowded map, and each tap is a browser round trip. Ideas: read road-fed tiles from the map's pixels (the road-fed tint is lighter than the free one) and tap those first, or raise the wall cap within the 30-minute Nightly job.
- With no road-fed tile beside a combo partner, a player would lay a Jalan Setapak to it. The bot cannot yet: the game points at the nearest road-fed tile only by a pulse on the canvas.
- The bot also chose "build IndoApril" and "build BetaMart" again and again from "Next step: ... draws residents" when the placement failed; not traced.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
