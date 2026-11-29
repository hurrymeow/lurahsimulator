/** A system popup must wait for a quiet moment, so it never steals a tap. */
export const POPUP_IDLE_MS = 500;

export interface PopupQueueState {
  modalHidden: boolean;
  sheetOpen: boolean;
  placing: boolean;
  homeOpen: boolean;
  howtoOpen: boolean;
  /** The SK's own beat is playing (src/ui/promoBeat.ts): nothing lands on it. */
  beat?: boolean;
  /** Cards shown in the last CARD_WINDOW_WEEKS of game time. Absent: no pacing (?debug, so tests tap straight through). */
  recentCards?: number;
}

/** At most CARD_MAX blocking cards in any 30 s of game time at 1x (8 s a week: 30 s is under 4 weeks). TODO "Popups pile up". */
export const CARD_MAX = 2;
export const CARD_WINDOW_WEEKS = 4;

/** A card queued this many weeks ago is stale: it toasts instead of blocking (a minute at 1x). */
export const CARD_STALE_WEEKS = 8;
export const cardStale = (at: number | undefined, week: number): boolean => at !== undefined && week - at > CARD_STALE_WEEKS;

/** No unasked card in the first minute at 1x (B0 in GAME-DESIGN.md §8: no popups past the opener). 8 s a week. */
export const CARD_FIRST_WEEK = 8;

/** How many cards count against the pace at `week`: the ones shown in the window, or the full quota before CARD_FIRST_WEEK. */
export const cardsInWindow = (weeks: number[], week: number): number =>
  week < CARD_FIRST_WEEK ? CARD_MAX : weeks.filter((w) => week - w < CARD_WINDOW_WEEKS).length;

/**
 * True only when no card is showing, nothing else is open, the player is
 * not placing, and 500ms have passed since their last pointer or key input.
 * User-initiated cards (a resource explainer, an event outcome) do not use
 * this gate: they are the direct answer to the tap that just happened.
 */
export function canShowQueued(now: number, lastInputAt: number, s: PopupQueueState): boolean {
  return (
    s.modalHidden &&
    !s.sheetOpen &&
    !s.placing &&
    !s.homeOpen &&
    !s.howtoOpen &&
    !s.beat &&
    (s.recentCards ?? 0) < CARD_MAX &&
    now - lastInputAt >= POPUP_IDLE_MS
  );
}
