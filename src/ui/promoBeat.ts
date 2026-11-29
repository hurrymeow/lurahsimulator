import { t } from '../i18n';
import { h } from './dom';

/**
 * The SK's own beat (TODO "The promotion has no visual payoff"): a stamp slams onto the letter, the camera pulls back
 * over the grown map, then the new post's name pops on the goal pill. No card shows until it ends (the queue's
 * `beat` gate). Tap to skip. With effects off the letter shows still and the camera jumps.
 */
export const BEAT_MS = 2600;
/** When the stamp lands, from the start. */
export const STAMP_MS = 450;
/** When the letter clears and the camera starts to pull back. */
const PULL_MS = 1100;
/** Between whole-number zoom steps of the pull-back. */
const STEP_MS = 220;

export interface BeatHooks {
  /** One zoom step out; false at the end of the range. */
  zoomOut(): boolean;
  /** The stamp's hit: sound and haptic. */
  hit(): void;
  effects: boolean;
  /** The beat is over (ran out or tapped): pop the HUD and let cards through. */
  done(): void;
}

let ending: (() => void) | null = null;

/** True while the beat is on screen. */
export const beatActive = (): boolean => ending !== null;

export function playPromoBeat(title: string, hooks: BeatHooks): void {
  ending?.();
  const stage = document.getElementById('stage')!;
  const el = h('div', { id: 'promo-beat', class: 'promo-beat', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'promo-sk' },
      h('div', { class: 'promo-sk-head' }, t('promo.letter')),
      h('div', { class: 'promo-sk-title' }, title),
      h('div', { class: 'promo-stamp', 'aria-hidden': 'true' }, t('promo.stamp')),
    ),
  );
  stage.append(el);
  const timers: number[] = [];
  let zoom = 0;
  const end = () => {
    if (ending !== end) return;
    ending = null;
    timers.forEach((id) => clearTimeout(id));
    clearInterval(zoom);
    el.remove();
    hooks.done();
  };
  ending = end;
  el.addEventListener('click', end);
  timers.push(window.setTimeout(hooks.hit, hooks.effects ? STAMP_MS : 0));
  timers.push(window.setTimeout(() => {
    el.classList.add('promo-clear');
    if (!hooks.effects) {
      while (hooks.zoomOut());
      return;
    }
    zoom = window.setInterval(() => { if (!hooks.zoomOut()) clearInterval(zoom); }, STEP_MS);
  }, PULL_MS));
  timers.push(window.setTimeout(end, BEAT_MS));
}
