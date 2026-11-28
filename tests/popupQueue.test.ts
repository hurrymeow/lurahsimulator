import { describe, expect, it } from 'vitest';
import { CARD_FIRST_WEEK, CARD_MAX, CARD_STALE_WEEKS, cardStale, CARD_WINDOW_WEEKS, canShowQueued, cardsInWindow, POPUP_IDLE_MS, type PopupQueueState } from '../src/ui/popupQueue';

const idle: PopupQueueState = { modalHidden: true, sheetOpen: false, placing: false, homeOpen: false, howtoOpen: false };

describe('popup queue', () => {
  it('shows when the player has been idle for 500ms', () => {
    expect(canShowQueued(10000, 10000 - POPUP_IDLE_MS, idle)).toBe(true);
  });

  it('waits while the player is still tapping', () => {
    expect(canShowQueued(10000, 10000 - POPUP_IDLE_MS + 1, idle)).toBe(false);
    expect(canShowQueued(10000, 10000, idle)).toBe(false);
  });

  it.each([
    ['sheet open', { sheetOpen: true }],
    ['placing', { placing: true }],
    ['home open', { homeOpen: true }],
    ['how-to open', { howtoOpen: true }],
    ['a card already showing', { modalHidden: false }],
  ])('waits when %s', (_n, patch) => {
    expect(canShowQueued(10000, 0, { ...idle, ...patch })).toBe(false);
  });
});

describe('card pacing', () => {
  it('holds a third card inside 4 weeks of game time (30 s at 1x)', () => {
    expect(canShowQueued(10000, 0, { ...idle, recentCards: 1 })).toBe(true);
    expect(canShowQueued(10000, 0, { ...idle, recentCards: CARD_MAX })).toBe(false);
  });

  it('holds every unasked card for the first minute, then counts only the last 4 weeks', () => {
    expect(cardsInWindow([], CARD_FIRST_WEEK - 1)).toBe(CARD_MAX);
    expect(cardsInWindow([10, 11], 12)).toBe(2);
    expect(cardsInWindow([10, 11], 14)).toBe(1);
    expect(cardsInWindow([10, 11], 15)).toBe(0);
    expect(CARD_WINDOW_WEEKS * 8).toBeGreaterThanOrEqual(30);
  });

  it('a card that waited over 8 weeks is stale', () => {
    expect(cardStale(10, 10 + CARD_STALE_WEEKS)).toBe(false);
    expect(cardStale(10, 11 + CARD_STALE_WEEKS)).toBe(true);
    expect(cardStale(undefined, 500)).toBe(false);
  });

  it('is off when no count is given (?debug)', () => {
    expect(canShowQueued(10000, 0, idle)).toBe(true);
  });
});
