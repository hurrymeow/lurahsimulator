# Screen bot: upgrade one it owns when no road-fed tile takes a new building

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-nightly-log.md` (#535).

## What the Nightly showed
Nightly 50397060822 was dispatched on main after #535, so its job log has the bot's rounds and CSV.

| Run | Checkpoints right | RT 3★ | Placing buildings |
|---|---|---|---|
| 412-en | 102 of 115 (89%) | under the 9-min floor | 290 s of the wall |
| 360-id | 97 of 126 (77%) | never: the 14-min wall stopped it at 52 of 55 residents | 709 s of the wall |

In 360-id, from about game second 570 the map showed 0 to 20 road-fed tiles. 20 Rumah builds were wrong: 18 times "the tap path failed: no spot", plus 2 upgrades. The bot had tapped up to 160 tiles before each miss.

The map does not pan. Late in RT 1, the RT's land that a road reaches is full. In two more local 360-id runs, every failed Rumah build had found tiles that only *warn* "no road". Its last-resort tap on the first of those failed, because the Place float covered that tile.

## Changed (`tests/e2e/screen-bot.ts`)
- A building that is no combo piece is never placed on a tile no road reaches. There it would stand idle and house no one (`isWorking` needs a road).
- When no road-fed tile on screen takes the building, the bot taps one it placed and upgrades it instead. A Rumah's teras and second floor add a bed each (`housingLevels` 3, 4, 5).
- For the next 6 actions it goes straight to the upgrade, without tapping the whole map again.
- An upgrade search skips a building at its top level (no upgrade button) and tries the next one placed. Before, it stopped at the first.
- A combo piece may still take a roadless tile, but only after checking the tile is not under the float.

## Result (local)

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 50397060822 (main) | 89%, RT 3★ under 9 min | 77%, no RT 3★ (wall) |
| Main, local | (not rerun) | 87%, RT 3★ at 9.9 min |
| Branch, first version (roadless kept) | **passed**: 96%, RT 3★ at 9.2 min | 64%, stuck on Urusan Surat (below) |
| Branch, first version, two more 360-id runs | – | 84% with RT 3★ (band missed); 88% with no RT 3★ (wall) |
| Branch, final | 99%, RT 3★ at 8.1 min | 94%, RT 3★ at 12.5 min |

The fallback fired 6 times in the final runs, and no Rumah tap failed. Both final runs clear the 90% bar and reach RT 3★. Each misses only the band, on opposite sides: 8.1 against a 9-minute floor, 12.5 against a 12-minute ceiling.

## Not fixed
- **Seen, not changed:** one 360-id run stalled for the whole second half on Urusan Surat ("Place side by side: Fotokopi dan ATK, Kantor RT"). No road-fed tile was left beside the Kantor RT, because the Pos Ronda had taken the corners above it. This is the same start-map shape as the item "Rumahs can take Rapat Malam's only spots, and nothing says so": a player whose Kantor has no free road-fed side cannot form a second Kantor combo without laying a Jalan Setapak.
- **Waits on the owner:** the 9 to 12 minute band. The runs swing from 8.1 to 12.5 min on one code, so a fixed band of 3 minutes fails about half of all runs from variance alone. Should the screen bot keep the floor, or be held only to a ceiling (and which)?
- Many Rumah upgrades found no button (top level, or not yet unlocked), so the fallback sometimes taps several Rumahs before it finds one to upgrade.

## Verdict
Self-approved under the TODO rule. A test-harness change; no game change.
