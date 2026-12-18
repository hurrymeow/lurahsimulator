# Screen bot: print the bot's rounds and CSV in the Nightly log

TODO item: "The Nightly screen bot fails every night" (claimed by the daily sweep). Follows `decisions/screen-bot-combo-anchor.md` (#533).

## What the Nightly showed
Nightly 50174870691 (main at 6be5089, the first with #533):
- 412-en reached RT 3★ under the 9-minute floor again, and failed only that check.
- 360-id stopped after 1.1 min of wall time with **21 of 75** checkpoints right and no RT 3★.

The job log shows only the failed expectations. The CSV and the screenshots are in the artifact, which this session cannot download, so the 360-id collapse cannot be traced from here.

## Local run of the same code (360-id)
RT 3★ at 9.9 min (1x), 79 of 91 right (87%). Wall time by phase: placing buildings 177 s, reading goals 24 s, game time 22 s. Nothing in this run matches the Nightly's 21 of 75.

## Changed
- The Nightly sets `SCREEN_BOT_LOG=1`. The job log then gets one line per bot round (trigger, game second, action, building, whether the tap worked) and the wall time by phase.
- A step prints `reports/screen-bot/*.csv` (time, visible goal, chosen action, verdict) into the log.

With both, a sweep that can only read job logs can find the first wrong checkpoint and the action that failed.

## Not fixed
- **Not traced:** the 360-id collapse on Nightly 50174870691 (1.1 min, 21 of 75). The next Nightly's log will show it.
- **Waits on the owner:** should the screen bot keep the 9-minute floor? (`decisions/screen-bot-combo-anchor.md`).

## Verdict
Self-approved under the TODO rule. This changes the Nightly workflow only. No game or test change.
