# Screen bot: wait when an upgrade button is off

- `tests/e2e/screen-bot.ts`: `upgradeOff` (3 actions) set when `upgradeOnMap` finds the upgrade button off; `decide` waits on it instead of choosing that upgrade again.
- `tests/screen-bot.test.ts`: "waits instead of tapping an upgrade whose button was just off".
- Decision: `decisions/screen-bot-upgrade-wait.md`.
