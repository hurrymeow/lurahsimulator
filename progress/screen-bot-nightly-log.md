# Screen bot: rounds and CSV in the Nightly log

- `.github/workflows/nightly.yml`: the screen-bot job sets `SCREEN_BOT_LOG=1` and prints the CSV into the log, so a failure can be traced without the artifact.

Why: Nightly 50174870691 had 360-id at 21 of 75 in 1.1 min, but the same code locally reached RT 3★ at 9.9 min with 87% right (`decisions/screen-bot-nightly-log.md`).
