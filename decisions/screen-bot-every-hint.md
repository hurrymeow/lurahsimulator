# Screen bot: read every goal line's hint, and upgrade a shop by its own name

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-night-gold.md` (#523).

## What the Nightly showed
Nightly 49083886025 (main at a959114, the first with #523): 360-id 33 of 73 right (45%), 412-en 42 of 71 (59%), no RT 3★. 360-id stopped at the 20-game-minute cap (10.3 min of wall time), so it had time and did not know what to do.

## Fixed
- **Every hint is read.** The goal pill shows the "How:" hint only for the ★ line that is open, which is the residents line ("build Rumah..."). The Popularitas line's hint ("raise Popularitas with Pos Ronda, Praktik Bidan or a Wacana") appears only when a player taps that line. The bot now taps each ★ line, reads its hint, and taps the first line again to leave the pill as it was. With the hints read, the bot built Praktik Bidan in both runs.
- **A shop by its own name.** The first run with #523's upgrade action reached Sayur Segar, and every upgrade try failed: 30 of 30 taps opened the bot's own Warung, but the sheet's title is the shop's name ("Warung Pak Eko"), not "Warung Sembako", and the bot closed it. The sheet is now accepted unless its title names a different kind of building. When an upgrade fails, a log line under `SCREEN_BOT_LOG` says why: no remembered spot, the spot is covered, the wrong sheet opened, or the button is off and its reason.

## Result (local, both projects; checkpoints right, RT 3★ never)

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 49083886025 (main) | 42 of 71 (59%) | 33 of 73 (45%) |
| Every hint read | 40 of 56 (71%) | 45 of 67 (67%), 17 failed upgrades |
| Plus the shop's own name | 39 of 45 (87%) | 51 of 56 (91%) |

## Not fixed
- The last run took the Perang Kuota route, so no upgrade happened in it: the fixed path is shown by the log (it opened the right Warung), not yet by a formed Sayur Segar. Watch the next Nightly.
- RT 3★ is still never reached. 412-en stops on the 14-minute wall clock at game second 544 to 672. Both runs end with Perang Kuota waiting on its second Wifi Tower. The bar question in `decisions/screen-bot-night-gold.md` still stands.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
