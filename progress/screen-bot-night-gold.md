# Screen bot: loose gold test after dark; upgrade action

- `tests/e2e/screen-bot.ts`: `goldCells(page, loose)` and a fallback to the loose test when the strict one finds no gold; the bot remembers where it placed each building and can tap one and press Upgrade (`upgrade` action, chosen when a combo line wants an owned building "(level N+)").
- `tests/e2e/screen-bot.spec.ts`: forgets places at the start of a run; an upgrade row is scored like a build.
- `tests/screen-bot.test.ts`: the upgrade decision, in en and id.

Local runs, checkpoints right (RT 3★ never):

| Run | 412-en | 360-id |
|---|---|---|
| Nightly 48960637181 (main) | 61 of 72 (85%) | 55 of 122 (45%) |
| Loose gold test | 86 of 88 (98%), stalled on Sayur Segar's level 2 Warung | 85 of 117 (73%), same stall |
| Plus upgrade | 44 of 49 (90%), out of wall time saving for a second Wifi Tower | 54 of 62 (87%), kampung shrank to 4 residents |

Gold found 68 and 18 times in the two runs, against 3 to 10 before.
