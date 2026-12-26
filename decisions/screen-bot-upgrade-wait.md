# Screen bot: wait when an upgrade button is off

## Problem

On four of the last five Nightlies the screen bot lost checkpoints on "upgrade Warung Sembako" for Sayur Segar ("Place side by side: Kebun Sayur, Warung Sembako (level 2+)"). On Nightly 51862860394 (main at ee9552c), 412-en missed the 90% bar by one checkpoint (69 of 77), and 3 of its 8 wrong rounds were this. The log shows the button was off each time:

- minute 192, the round it built the Warung: "Must be working first (now: Waiting for permit) · Need 154.000 more"
- 208 and 216: "Need 1.245.308 more", then "Need 572.050 more"
- 240: on, and the upgrade went through.

## Decision

A player who opens the Warung and reads a greyed-out button waits and saves. Once the bot reads the button off, it waits ("saving for: Warung Sembako's upgrade") for the next 3 actions, then looks again. It still learns this by opening the building once; it does not guess the cash or the permit.

## Not fixed

- The first tap still counts as wrong, since the bot only knows the button is off once it opens the building.
