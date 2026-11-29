# The promotion gets its own beat

TODO item: "The promotion has no visual payoff". Done when each SK has its own animated beat, and no card shows until it ends.

## What changed

Accepting an SK plays a 2.6 s beat (`src/ui/promoBeat.ts`) over the map:

1. The letter drops in: "Surat Keputusan" and the new post ("Pak RW"), on paper, not the cream card a tip uses.
2. At 0.45 s a red "SAH" stamp slams onto it, with the existing `fanfare` sound and a haptic.
3. At 1.1 s the letter flies up and the dimmer clears. The camera pulls back one zoom step every 0.22 s, from the zoom the player had to the overview of the grown map. Before this the grown map opened straight at its own default size, so the widening was a cut.
4. At the end the goal pill pops (scale and a gold ring) with the new stage's first goal.

- No card shows while it plays: the popup queue's gate has a `beat` input (`src/ui/popupQueue.ts`). The promotion's own card ("Naik jabatan! Peta melebar.") waits for it and then shows.
- A tap anywhere on it skips to the end.
- With effects off (or reduce motion) the letter and stamp show still, the camera jumps to the overview, and the timing is the same.
- `?debug` skips the beat so the e2e suite taps straight on; `?debug&beat` turns it on for its own tests, as `?debug&coach` does for the opener.

## Judged

Against UI.md rule 11 (the feedback ladder: the biggest reward gets the biggest feedback) and rule 13 (interruptions never stack): the SK is now the only thing on screen for its beat, and the card that follows waits. The beat is short enough that the player keeps their hands on the game (no button to press). Checked at 320 px (id), 412 px (en) and 430 px (id): the letter and the stamp pass the legibility check.

## Not fixed

- The beat does not name the new map's neighbours or point at the new land. The promotion card that follows still says it in words.
