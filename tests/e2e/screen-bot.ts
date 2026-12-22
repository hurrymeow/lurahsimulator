import { type Page } from '@playwright/test';
import { bName, t } from '../../src/i18n';
import { allDefs } from '../../src/sim/content';

/**
 * The player of the screen-only bot (docs/plans/first-2h-playtest.md, T2).
 *
 * THIS FILE NEVER READS THE GAME STATE. It sees what a player sees: visible text, buttons and the map canvas. It never
 * touches the debug handle on window. The recorder and scorer live in screen-bot.spec.ts and screen-bot-score.ts; they
 * read the sim, and nothing they read flows back into `readScreen`, `readCards`, `decide` or `act`. A unit test greps
 * this file for the debug handle's name.
 */

export interface Card {
  /** The building's name as the card prints it. */
  name: string;
  /** The card is greyed out: a requirement is missing or the money is short. */
  locked: boolean;
  /** How many the player owns, from the card's own "×n" tag. */
  owned: number;
}

export interface Screen {
  /** The goal pill's line, for example "Goal: build your first Rumah". Empty when the pill is hidden. */
  goal: string;
  /** The pill opened: every unmet ★ line, its how-to line, the next step and the combo pieces. */
  rows: string[];
}

export type Action =
  | { kind: 'build'; name: string; why: string; near?: string; again?: string; piece?: boolean }
  | { kind: 'upgrade'; name: string; why: string }
  | { kind: 'sk'; why: string }
  | { kind: 'wait'; why: string }
  | { kind: 'cant-tell'; why: string };

/** Building names the game can print, longest first, so a long name wins over a shorter one inside it. */
const names = (): string[] => [...new Set(allDefs().filter((d) => d.placeable).map((d) => bName(d)))].sort((a, b) => b.length - a.length);

/** What a player reads: the goal pill, then the pill opened. */
export async function readScreen(page: Page): Promise<Screen> {
  if (!(await page.locator('#goal').isVisible())) return { goal: '', rows: [] };
  const goal = ((await page.locator('#goal .goal-text').textContent()) ?? '').trim();
  const now = page.locator('#goal-now');
  const wasOpen = (await now.getAttribute('aria-expanded')) === 'true';
  if (!wasOpen && (await now.getAttribute('data-more')) === 'true') await tapPill(page);
  const clean = (xs: string[]): string[] => xs.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const rows = clean(await page.locator('#goal .goal-star > *').allTextContents());
  // Only the chosen ★ line shows its "How:" hint. A player taps the other lines to read theirs (the Popularitas line
  // names Pos Ronda and Praktik Bidan), then taps the first line again to leave the pill as it was.
  const lines = page.locator('#goal .goal-star button.goal-row');
  const n = await lines.count();
  for (let i = 1; i < n; i++) {
    if (!(await lines.nth(i).click({ timeout: 2000 }).then(() => true, () => false))) break;
    for (const how of clean(await page.locator('#goal .goal-star .goal-how').allTextContents())) if (!rows.includes(how)) rows.push(how);
  }
  if (n > 1) await lines.first().click({ timeout: 2000 }).catch(() => undefined);
  if (!wasOpen && (await now.getAttribute('aria-expanded')) === 'true') await tapPill(page);
  return { goal, rows };
}

/**
 * Taps the goal pill. Game time runs between the harness's fast-forwards, so a tip card can land on top at any moment
 * ("Tap to continue"): a player taps it away and taps the pill again.
 */
async function tapPill(page: Page): Promise<void> {
  await tapPast(page, '#goal-now');
}

/** Taps a control; a card that lands on top first is tapped away, then the control again. */
async function tapPast(page: Page, selector: string): Promise<void> {
  for (let i = 0; i < 4; i++) {
    if (await page.locator(selector).click({ timeout: 2000 }).then(() => true, () => false)) return;
    await dismissPopup(page).catch(() => null);
  }
  await page.locator(selector).click();
}

/** Opens Build and reads every tab's cards. Leaves the sheet open. */
export async function readCards(page: Page): Promise<Card[]> {
  await tapPast(page, '#dock-build');
  await page.locator('#sheet .build-row').first().waitFor();
  // One pass over the sheet's DOM, tab by tab: the same text a player reads by scrolling each tab.
  return page.evaluate(() => {
    const out: { name: string; locked: boolean; owned: number }[] = [];
    const tabs = [...document.querySelectorAll<HTMLElement>('#sheet .build-tabs .tab')];
    for (const tab of tabs.length ? tabs : [null]) {
      tab?.click();
      for (const row of document.querySelectorAll('#sheet .build-row')) {
        const strong = row.querySelector('.card-title strong')!.cloneNode(true) as HTMLElement;
        strong.querySelector('.new-tag')?.remove();
        const tag = row.querySelector('.owned')?.textContent ?? '';
        out.push({
          name: (strong.textContent ?? '').replace(/\s+/g, ' ').trim(),
          locked: row.querySelector('.card-btn')?.getAttribute('aria-disabled') === 'true',
          owned: Number(/×(\d+)/.exec(tag)?.[1] ?? 0),
        });
      }
    }
    return out;
  });
}

/** Text only: what to do next, given what is on screen. Pure, so it is unit-tested. */
export function decide(screen: Screen, cards: Card[], upgraded: ReadonlyMap<string, number> = upgradedTo, again: { has(key: string): boolean } = builtAgain, full: { has(name: string): boolean } = mapFull): Action {
  const all = [screen.goal, ...screen.rows];
  if (all.some((x) => x.includes(t('goal.short.sk')))) return { kind: 'sk', why: 'the goal line says accept your SK' };
  if (!screen.goal && !screen.rows.length) return { kind: 'cant-tell', why: 'no goal on screen' };
  const waitTail = t('goal.short.wait', { name: '' }).trim();
  if (screen.goal.includes(waitTail)) return { kind: 'wait', why: 'the goal line says a building opens soon' };
  // A building named on screen that the player can build now and does not own yet. The goal line comes first, then the
  // next step and combo pieces, then the ★ lines and their how-to line, in the order they print.
  const order = names();
  const seen: string[] = [];
  // The combo's own line ("Place side by side: ...") outranks the ★ lines' how-to text: when the goal is a combo and
  // every piece is owned apart, a player builds another piece, and the gold tint puts it beside its partners.
  const pieces = [t('goal.comboPieces', { pieces: '' }), t('goal.comboFirst', { first: '\u0000', pieces: '' }).split('\u0000')[0]].map((x) => x.trim());
  const isPieces = (x: string): boolean => pieces.some((p) => p && x.includes(p));
  for (const part of [screen.goal, ...screen.rows.filter(isPieces), ...screen.rows.filter((x) => !isPieces(x))]) {
    const found: { at: number; name: string }[] = [];
    let rest = part;
    for (const name of order) {
      const at = rest.indexOf(name);
      if (at >= 0) {
        found.push({ at, name });
        rest = rest.replace(name, ' '.repeat(name.length));
      }
    }
    for (const f of found.sort((a, b) => a.at - b.at)) if (!seen.includes(f.name)) seen.push(f.name);
  }
  const byName = new Map(cards.map((c) => [c.name, c]));
  // A piece is a whole entry of a "Place side by side" line, so Rumah is no piece of "Rumah Makan (level 2+)".
  const entries = (row: string): string[] => row.slice(row.indexOf(':') + 1).split(',').map((x) => x.replace(/\(.*\)/, '').trim());
  const isPiece = (name: string): boolean => screen.rows.filter(isPieces).some((r) => entries(r).includes(name));
  for (const name of seen) {
    const c = byName.get(name);
    // A new building that just found no road-fed tile on screen is passed over for a while: the player turns to the next
    // name, usually the ★ line's Rumah, and upgrades one (decisions/screen-bot-full-skip.md).
    if (c && !c.locked && c.owned === 0 && !(full.has(name) && !isPiece(name))) return { kind: 'build', name, why: `named on screen: ${name}`, ...(isPiece(name) ? { piece: true } : {}) };
  }
  // Every named building is already owned. A line that still asks for more (residents, combos) means build another,
  // unless another named building is locked and unowned: the player is saving for it.
  // A piece the combo line wants at a level ("Warung Sembako (level 2+)") that the player owns: tap it and upgrade.
  const atLevel = new RegExp(t('combo.atLevel', { name: '\u0001', n: '\u0002' }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\u0001', '(.+?)').replace('\u0002', '(\\d+)'));
  for (const row of screen.rows.filter(isPieces))
    for (const part of row.split(/,\s*|:\s*/)) {
      const m = atLevel.exec(part.trim());
      const name = m?.[1];
      // Already upgraded that far: the pieces stand apart, so another piece goes beside it on the gold tint (below).
      if (name && (upgraded.get(name) ?? 1) >= Number(m![2])) continue;
      if (name && (byName.get(name)?.owned ?? 0) > 0) return { kind: 'upgrade', name, why: `the combo wants ${name} at a higher level` };
    }
  // A combo can want two of one building ("Place side by side: Wifi Tower, Wifi Tower"): owning fewer than the line
  // names, and unable to afford another, is saving too.
  const wanted = (name: string): number =>
    Math.max(1, ...screen.rows.filter(isPieces).map((x) => x.split(name).length - 1));
  const saving = seen.filter((name) => {
    const c = byName.get(name);
    return c?.locked && c.owned < wanted(name);
  });
  if (saving.length) return { kind: 'wait', why: `saving for: ${saving.join(', ')}` };
  // A combo whose pieces are all owned but apart: build each piece once more, beside the one the line wants upgraded (or
  // its first piece), where the player remembers putting it. Once each is built again, the player turns to the other
  // lines: 37 more Pohon Rindang never formed Kafe Taman (decisions/screen-bot-roads.md).
  const pieceRows = screen.rows.filter(isPieces);
  const comboOf = (name: string): string | undefined => pieceRows.find((r) => entries(r).includes(name));
  for (const name of seen) {
    const c = byName.get(name);
    if (!c || c.locked) continue;
    const row = comboOf(name);
    if (!row) return { kind: 'build', name, why: `named on screen, own ${c.owned} and the star still waits: ${name}` };
    const key = `${row} | ${name}`;
    if (again.has(key)) continue;
    // The piece the line wants at a level is the anchor: a new one starts at level 1 and never completes the combo.
    if (row.includes(t('combo.atLevel', { name, n: '' }).split('(')[0] + '(')) continue;
    const inRow = seen.filter((x) => entries(row).includes(x));
    // A combo that names one building twice (Perang Kuota: Wifi Tower, Wifi Tower) pairs the new one with the one owned.
    const twice = entries(row).filter((x) => x === name).length > 1;
    const anchor = inRow.find((x) => x !== name && row.includes(t('combo.atLevel', { name: x, n: '' }).split('(')[0] + '(')) ?? inRow.find((x) => x !== name) ?? (twice ? name : undefined);
    return { kind: 'build', name, near: anchor, again: key, piece: true, why: `combo pieces stand apart: ${name} again${anchor ? `, beside ${anchor}` : ''}` };
  }
  if (seen.length) return { kind: 'wait', why: `named on screen but not buildable now: ${seen.join(', ')}` };
  return { kind: 'cant-tell', why: 'no building named on screen' };
}

/**
 * Gold pixels on the map canvas, as a cell bitmap: what a player sees as the combo tint (src/render/map.ts draws the
 * spots that would join a combo in rgba(250, 204, 21)). Pixels only, read off the canvas like a screenshot.
 */
const GOLD_CELL = 6;
export async function goldCells(page: Page, loose = false): Promise<number[]> {
  return page.evaluate(([cell, loose]) => {
    const cv = document.getElementById('map') as HTMLCanvasElement | null;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return [];
    const k = cv.width / cv.getBoundingClientRect().width;
    const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const cols = Math.ceil(cv.width / k / cell);
    const rows = Math.ceil(cv.height / k / cell);
    const hits = new Array<number>(cols * rows).fill(0);
    for (let y = 0; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        const r = px[i], g = px[i + 1], b = px[i + 2];
        // Gold over the light road-fed tint reads about (211, 205, 105), so blue may reach 0.6 of red and green. Rain at
        // night darkens it to about (151, 148, 95): the loose test, tried when the strict one finds nothing, takes
        // darker gold with red and green close (decisions/screen-bot-night-gold.md has the measured shares).
        const gold = loose
          ? r > 110 && g > 100 && b < 0.7 * Math.min(r, g) && g >= 0.82 * r && g <= 1.1 * r
          : r > 150 && g > 120 && b < 0.6 * Math.min(r, g);
        if (gold) hits[Math.floor(y / k / cell) * cols + Math.floor(x / k / cell)]++;
      }
    const need = (cell * k) ** 2 * 0.3;
    return hits.map((h): number => (h >= need ? 1 : 0)).concat([cols]);
  }, [GOLD_CELL, loose ? 1 : 0] as const);
}

/**
 * The map's light before a card is picked, kept in the page as the player's own picture of it (not game state): what
 * `glowRatios` compares the glowing frame against.
 */
export async function keepLight(page: Page): Promise<void> {
  await page.evaluate(() => {
    const cv = document.getElementById('map') as HTMLCanvasElement | null;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const lum = new Float32Array(cv.width * cv.height);
    for (let i = 0; i < lum.length; i++) lum[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3;
    (window as unknown as { screenBotLight?: unknown }).screenBotLight = { w: cv.width, h: cv.height, lum };
  });
}

/**
 * How far each map cell moved toward white since `keepLight`, cell count per row last. Picking a card resizes the map,
 * so the two pictures are first lined up: the vertical shift with the least difference, tried a canvas pixel at a time.
 * One frame is let draw first; build mode pauses the game, so no game time passes.
 */
async function glowRatios(page: Page): Promise<number[]> {
  await page.clock.fastForward(16).catch(() => undefined);
  return page.evaluate((cell) => {
    const kept = (window as unknown as { screenBotLight?: { w: number; h: number; lum: Float32Array } }).screenBotLight;
    const cv = document.getElementById('map') as HTMLCanvasElement | null;
    const ctx = cv?.getContext('2d');
    if (!kept || !cv || !ctx || kept.w !== cv.width) return [];
    const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const w = cv.width;
    const h = cv.height;
    const lum = (x: number, y: number): number => {
      const i = (y * w + x) * 4;
      return (px[i] + px[i + 1] + px[i + 2]) / 3;
    };
    const k = w / cv.getBoundingClientRect().width;
    const reach = Math.ceil(40 * k);
    let best = 0;
    let bestErr = Infinity;
    for (let dy = -reach; dy <= reach; dy++) {
      let err = 0;
      let n = 0;
      for (let y = reach; y < Math.min(h, kept.h) - reach; y += 5)
        for (let x = 0; x < w; x += 5) {
          const y0 = y + dy;
          if (y0 < 0 || y0 >= kept.h) continue;
          err += Math.abs(lum(x, y) - kept.lum[y0 * w + x]);
          n++;
        }
      if (n && err / n < bestErr) {
        bestErr = err / n;
        best = dy;
      }
    }
    const cols = Math.ceil(w / k / cell);
    const rows = Math.ceil(h / k / cell);
    const sum = new Array<number>(cols * rows).fill(0);
    const cnt = new Array<number>(cols * rows).fill(0);
    for (let y = 0; y < h; y++) {
      const y0 = y + best;
      if (y0 < 0 || y0 >= kept.h) continue;
      for (let x = 0; x < w; x++) {
        const b = kept.lum[y0 * w + x];
        const c = Math.floor(y / k / cell) * cols + Math.floor(x / k / cell);
        sum[c] += (lum(x, y) - b) / Math.max(10, 250 - b);
        cnt[c]++;
      }
    }
    return sum.map((v, i) => (cnt[i] ? v / cnt[i] : 0)).concat([cols]);
  }, GOLD_CELL);
}

/**
 * Road-fed free tiles, in page coordinates: cells that moved more than 0.42 of the way to white when the card was
 * picked (`ratios` from `glowRatios`). Measured on the rt3 and rw seeds: free tiles move 0.1 to 0.25, road-fed ones
 * 0.45 to 0.65, nothing between. One spot per patch, the patch's best-surrounded cell, at least 12 px apart.
 */
export function litSpots(ratios: number[], box: { x: number; y: number }): [number, number][] {
  if (ratios.length < 2) return [];
  const cols = ratios[ratios.length - 1];
  const lit = ratios.slice(0, -1).map((r) => r > 0.42);
  const at = (i: number): [number, number] => [box.x + ((i % cols) + 0.5) * GOLD_CELL, box.y + (Math.floor(i / cols) + 0.5) * GOLD_CELL];
  const around = (i: number): number => {
    let n = 0;
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) if ((i % cols) + dx >= 0 && (i % cols) + dx < cols && lit[i + dy * cols + dx]) n++;
    return n;
  };
  const out: [number, number][] = [];
  for (const i of lit.map((v, i) => (v ? i : -1)).filter((i) => i >= 0 && around(i) >= 5).sort((a, b) => around(b) - around(a))) {
    const p = at(i);
    if (out.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) >= 12)) out.push(p);
  }
  return out;
}

/**
 * Where to tap first: cells gold now that were not gold before the card was picked. Those are the tinted combo
 * spots, in page coordinates, the biggest patch's middle first.
 */
export function tintSpots(before: number[], after: number[], box: { x: number; y: number }): [number, number][] {
  const cols = after[after.length - 1];
  const out: [number, number][] = [];
  for (let i = 0; i < after.length - 1; i++)
    if (after[i] && !before[i]) out.push([box.x + ((i % cols) + 0.5) * GOLD_CELL, box.y + (Math.floor(i / cols) + 0.5) * GOLD_CELL]);
  // A cell with gold all round is the middle of a diamond, not its rim: try those first.
  // A stray cell (an animated sprite, a field at the map's edge) has few gold neighbours; a tinted tile is a patch.
  const score = ([x, y]: [number, number]): number => out.filter(([a, b]) => Math.abs(a - x) <= GOLD_CELL && Math.abs(b - y) <= GOLD_CELL).length;
  return out.map((p) => [p, score(p)] as const).filter(([, n]) => n >= 6).sort((a, b) => b[1] - a[1]).map(([p]) => p);
}

/**
 * Taps the map until the placement bar's Place button turns on, then taps it. The gold combo tint comes first, so a
 * named combo's piece goes beside its partner as a player would put it; then rings round the map's middle.
 */
/** Where the player put each building, by name: the tap that placed it, in page coordinates. A player remembers this. */
const placedAt = new Map<string, [number, number][]>();
/** The level the player last upgraded a building to, by name, and where that building stands. */
const upgradedTo = new Map<string, number>();
const upgradedAt = new Map<string, [number, number]>();
/**
 * Combo pieces the player built again beside their partner, as "combo line | name", with the actions left before they
 * try once more: set once placed, or after three tries that found no spot. A combo that still has not formed is tried
 * again later, never in a loop (decisions/screen-bot-roads.md).
 */
const builtAgain = new Map<string, number>();
const triedAgain = new Map<string, number>();
const AGAIN_AFTER = 6;
// A building that found no free road-fed tile on screen: the RT's land is full, so for the next few actions the player upgrades
// one they own (a Rumah's teras and second floor add beds) instead of tapping the whole map again
// (decisions/screen-bot-full-map.md).
const mapFull = new Map<string, number>();
// Road-fed free tiles the last placement saw (before any were set aside), and when a path was last laid.
let roadFedLeft = Infinity;
let lastRatios: number[] = [];
let lastBox = { x: 0, y: 0, width: 0, height: 0 };
let pathCooldown = 0;
const LOW_ROAD = 15;
export const forgetPlaces = (): void => {
  mapFull.clear();
  roadFedLeft = Infinity;
  lastRatios = [];
  pathCooldown = 0;
  placedAt.clear();
  upgradedTo.clear();
  upgradedAt.clear();
  builtAgain.clear();
  triedAgain.clear();
};

/** True when placed; 'full' when no tile on screen a road reaches takes the building (pieces also try a roadless one). */
async function placeOnMap(page: Page, before: { strict: number[]; loose: number[] }, name: string, near?: string, piece = false): Promise<boolean | 'full'> {
  const box = (await page.locator('#map').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const ok = page.locator('#place-ok');
  const step = 28;
  const spots: [number, number][] = [];
  for (let dy = -Math.floor(box.height / 2 / step) + 1; dy < box.height / 2 / step; dy++)
    for (let dx = -Math.floor(box.width / 2 / step) + 1; dx < box.width / 2 / step; dx++) spots.push([dx * step, dy * step]);
  // Rings round the map's middle, or round where the player put the partner piece.
  // The partner the player upgraded, where they upgraded it; else the first one they placed.
  const at = near ? (upgradedAt.get(near) ?? placedAt.get(near)?.[0]) : undefined;
  const [ox, oy] = at ? [at[0] - cx, at[1] - cy] : [0, 0];
  const byNear = (a: [number, number], b: [number, number]): number => (a[0] - ox) ** 2 + (a[1] - oy) ** 2 - ((b[0] - ox) ** 2 + (b[1] - oy) ** 2);
  spots.sort(byNear);
  // With a card in hand the tiles a road reaches glow far brighter than the other free ones (src/render/map.ts): a player
  // taps those first, nearest the partner piece or the middle. The rings stay as the fallback
  // (decisions/screen-bot-road-glow.md).
  // A building that is no combo piece leaves the road-fed tiles round the map's middle (0.3 of its width, as tiles
  // scale with it; at 360px the Kantor RT stands about 40 px above the middle, and a fifth missed its upper corners), to the pieces the Combo book pairs with it: Rumahs there took Rapat Malam's only spots (decisions/screen-bot-road-glow.md).
  lastRatios = await glowRatios(page);
  lastBox = box;
  const lit = litSpots(lastRatios, box)
    .map(([x, y]) => [x - cx, y - cy] as [number, number])
    .filter(([x, y]) => piece || Math.hypot(x, y) > box.width * 0.3)
    .sort(byNear);
  if (process.env.SCREEN_BOT_LOG) console.log('road-fed spots', lit.length);
  roadFedLeft = litSpots(lastRatios, box).length;
  spots.unshift(...lit);
  // Tap the map, never the Place/Cancel float that sits under the last tile tried: a tap on its ✕ ended placing,
  // and from the 5th Rumah on every build failed that way (decisions/screen-bot-taps-float.md).
  const onMap = (x: number, y: number): Promise<boolean> => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]);
  // The free tiles, gold ones among them, glow once a card is picked (#491), so `before` is read before the pick (in
  // `act`), and the look for gold waits for the first tap, which also draws the building in hand.
  let tint: [number, number][] = [];
  let looked = false;
  let roadless: [number, number] | null = null;
  // Place shows only while its float is on screen; a card landing on top can hide it between the check and the tap.
  const canPlace = async (): Promise<boolean> => (await ok.isVisible()) && (await ok.isEnabled());
  const placeHere = async (dx: number, dy: number): Promise<boolean> => {
    if (!(await ok.click({ timeout: 2000 }).then(() => true, () => false))) return false;
    placedAt.set(name, [...(placedAt.get(name) ?? []), [cx + dx, cy + dy]]);
    return true;
  };
  const noRoadText = t('build.noRoad').slice(0, 12);
  // What the place bar says after a tap, in one read: Place on or off, and the no-road warning.
  const bar = (): Promise<{ ok: boolean; warn: boolean }> =>
    page.evaluate((noRoadText) => {
      const ok = document.getElementById('place-ok') as HTMLButtonElement | null;
      const shown = !!ok && !ok.disabled && ok.getClientRects().length > 0 && !ok.closest('[hidden]');
      const info = document.getElementById('place-info');
      const warn = (info?.querySelector('.warn')?.textContent ?? '').trim().startsWith(noRoadText);
      return { ok: shown, warn };
    }, noRoadText);
  for (let i = 0; i < Math.min(spots.length, 160) + tint.length; i++) {
    const [dx, dy] = i < tint.length ? tint[i] : spots[i - tint.length];
    if (!(await onMap(cx + dx, cy + dy))) continue;
    await page.mouse.click(cx + dx, cy + dy);
    // Gold marks spots that join a combo: only a combo piece looks for it. At game second 0 a Rumah spent 32 taps on
    // yellow pixels at the map's top edge (decisions/screen-bot-kantor-ring.md).
    if (!looked && piece) {
      looked = true;
      // The building in hand now stands at the tapped tile, and its sprite can be yellow: gold there is not the tint.
      // The strict test first; under rain at night it finds no gold, and the loose one is tried.
      let found = tintSpots(before.strict, await goldCells(page), box);
      if (!found.length) found = tintSpots(before.loose, await goldCells(page, true), box);
      tint = found
        .map(([x, y]) => [x - cx, y - cy] as [number, number])
        .filter(([x, y]) => Math.hypot(x - dx, y - dy) > 40)
        .slice(0, 24);
      if (process.env.SCREEN_BOT_LOG && tint.length) console.log('gold tint spots', tint.length);
      if (tint.length) {
        i = -1;
        continue;
      }
    }
    const now = await bar();
    if (process.env.SCREEN_BOT_TAPS === name) console.log('tap', i < tint.length ? 'pre' : 'ring', Math.round(dx), Math.round(dy), JSON.stringify(now), (await page.locator('#place-info').innerText().catch(() => '')).replace(/\s+/g, ' '));
    if (now.ok) {
      // The bar warns when no path reaches the tile: the building would stand idle ("No road" on the map) and house no
      // one. A player taps on for a spot without the warning, and keeps the first warned one in case none has a road.
      if (now.warn) {
        roadless ??= [dx, dy];
        continue;
      }
      if (await placeHere(dx, dy)) return true;
    }
  }
  // Only tiles no road reaches: a building that is no combo piece would stand idle there and house no one, so the player
  // upgrades one they own instead (decisions/screen-bot-full-map.md).
  if (roadless && !piece) {
    await leavePlacing(page);
    return 'full';
  }
  if (roadless && (await onMap(cx + roadless[0], cy + roadless[1]))) {
    await page.mouse.click(cx + roadless[0], cy + roadless[1]);
    if ((await canPlace()) && (await placeHere(roadless[0], roadless[1]))) return true;
  }
  await leavePlacing(page);
  return roadless ? false : 'full';
}

/**
 * Leaves build mode with whichever ✕ shows: the float's beside a chosen tile, the bar's before one is chosen. Build mode
 * pauses the game, so a run left in it stands still (decisions/screen-bot-roads.md).
 */
export async function leavePlacing(page: Page): Promise<void> {
  for (let i = 0; i < 3 && (await page.locator('#placebar').isVisible()); i++)
    for (const id of ['#place-cancel', '#place-exit'])
      if (await page.locator(id).isVisible()) {
        await page.locator(id).click({ timeout: 2000 }).catch(() => undefined);
        break;
      }
}

/**
 * Taps the Repair all chip when it shows and the kas covers it: broken buildings ("!" on the map) earn nothing. The chip
 * turns red when the money is short; then the player leaves it. Returns whether it tapped.
 */
export async function repairAll(page: Page): Promise<boolean> {
  const chip = page.locator('#cs-fix');
  if (!(await chip.isVisible()) || (await chip.evaluate((el) => el.classList.contains('poor')))) return false;
  await chip.click({ timeout: 2000 }).catch(() => undefined);
  return true;
}

/** Does it by tapping. Returns false when the tap path failed (for example, no free spot on screen). */
export async function act(page: Page, action: Action): Promise<boolean> {
  for (const [k, n] of builtAgain) if (n <= 1) builtAgain.delete(k);
  else builtAgain.set(k, n - 1);
  for (const [k, n] of mapFull) if (n <= 1) mapFull.delete(k);
  else mapFull.set(k, n - 1);
  if (pathCooldown > 0) pathCooldown--;
  if (action.kind === 'build' && mapFull.has(action.name) && !action.piece) return (await upgradeOnMap(page, action.name)) || (await growRoad(page));
  if (action.kind === 'build') {
    const built = await buildOne(page, action);
    await growRoad(page);
    return built;
  }
  return actOther(page, action);
}

/**
 * When few road-fed tiles are left, a player lays a Jalan Setapak outward before buildings close the paths in: from the
 * road-fed tile farthest from the map's middle, about three tiles further out (decisions/screen-bot-lay-path.md).
 * Paths take two taps, a start and an end, then Place (src/app.ts tapPlacing).
 */
async function growRoad(page: Page): Promise<boolean> {
  if (roadFedLeft >= LOW_ROAD || pathCooldown > 0) return false;
  pathCooldown = 4;
  const path = bName(allDefs().find((d) => d.id === 'jalan')!);
  await closeSheet(page);
  // Build mode hides the dock: leave it first (a run timed out on a hidden Build button).
  await leavePlacing(page);
  if (!(await page.locator('#dock-build').isVisible())) return false;
  await tapPast(page, '#dock-build');
  await page.locator('#sheet .build-row').first().waitFor();
  const tabs = page.locator('#sheet .build-tabs .tab');
  let card = page.locator('#sheet .build-row', { has: page.locator('.card-title strong', { hasText: path }) }).locator('.card-btn');
  for (let i = 0; i < (await tabs.count()) && !(await card.count()); i++) {
    await tabs.nth(i).click();
    card = page.locator('#sheet .build-row', { has: page.locator('.card-title strong', { hasText: path }) }).locator('.card-btn');
  }
  if (!(await card.count())) {
    await closeSheet(page);
    return false;
  }
  // A path card lights no road-fed tiles (measured: 0 in 43 tries), so the tiles the last building's card lit are used.
  const was = lastBox;
  await card.first().click();
  const box = (await page.locator('#map').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const onMap = (x: number, y: number): Promise<boolean> => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]);
  const lit = litSpots(lastRatios, was)
    .map(([x, y]) => [x - (was.x + was.width / 2) + cx, y - (was.y + was.height / 2) + cy] as [number, number])
    .sort((a, b) => Math.hypot(b[0] - cx, b[1] - cy) - Math.hypot(a[0] - cx, a[1] - cy));
  if (process.env.SCREEN_BOT_LOG) console.log('lay path: road-fed spots', lit.length);
  const step = box.width / 12; // about three tiles at the RT's zoom
  for (const [ax, ay] of lit.slice(0, 6)) {
    const d = Math.hypot(ax - cx, ay - cy) || 1;
    const [bx, by] = [ax + ((ax - cx) / d) * step, ay + ((ay - cy) / d) * step];
    if (!(await onMap(ax, ay)) || !(await onMap(bx, by))) continue;
    await page.mouse.click(ax, ay);
    await page.mouse.click(bx, by);
    const ok = page.locator('#place-ok');
    if ((await ok.isVisible()) && (await ok.isEnabled())) {
      await ok.click({ timeout: 2000 }).catch(() => undefined);
      if (process.env.SCREEN_BOT_LOG) console.log('lay path from', Math.round(ax - cx), Math.round(ay - cy));
      await leavePlacing(page);
      roadFedLeft = Infinity;
      return true;
    }
  }
  await leavePlacing(page);
  return false;
}

async function buildOne(page: Page, action: Extract<Action, { kind: 'build' }>): Promise<boolean> {
  {
    const tabs = page.locator('#sheet .build-tabs .tab');
    for (let i = 0; i < Math.max(await tabs.count(), 1); i++) {
      if (await tabs.count()) await tabs.nth(i).click();
      const card = page.locator('#sheet .build-row', { has: page.locator('.card-title strong', { hasText: action.name }) }).locator('.card-btn');
      if (await card.count()) {
        // The map's pixels with nothing in hand: the sheet covers the screen, not the canvas.
        const before = { strict: await goldCells(page), loose: await goldCells(page, true) };
        await keepLight(page);
        await card.first().click();
        const placed = await placeOnMap(page, before, action.name, action.near, action.piece);
        if (placed === 'full' && !action.piece) {
          mapFull.set(action.name, AGAIN_AFTER);
          const owned = !!placedAt.get(action.name)?.length;
          if (process.env.SCREEN_BOT_LOG) console.log('no road-fed tile for', action.name, owned ? '- upgrade one instead' : '- pass it over');
          return owned ? upgradeOnMap(page, action.name) : false;
        }
        if (action.again) {
          const tries = (triedAgain.get(action.again) ?? 0) + 1;
          triedAgain.set(action.again, tries);
          if (placed || tries >= 3) {
            builtAgain.set(action.again, AGAIN_AFTER);
            triedAgain.delete(action.again);
          }
        }
        return placed === true;
      }
    }
    return false;
  }
}

async function actOther(page: Page, action: Action): Promise<boolean> {
  if (action.kind === 'upgrade') return upgradeOnMap(page, action.name);
  if (action.kind === 'sk') {
    await closeSheet(page);
    await tapPill(page);
    await page.locator('#modal .btn-primary').first().click({ timeout: 3000 }).catch(() => undefined);
    return true;
  }
  return true;
}

/**
 * Taps where the player put a building and presses its upgrade button. False when no remembered spot opens that
 * building, or the button is off (the money is short): the sheet says why, and the player waits.
 */
async function upgradeOnMap(page: Page, name: string): Promise<boolean> {
  await closeSheet(page);
  const log = (why: string): void => {
    if (process.env.SCREEN_BOT_LOG) console.log('upgrade', name, why);
  };
  if (!placedAt.get(name)?.length) log('no remembered spot');
  for (const [x, y] of [...(placedAt.get(name) ?? [])].reverse()) {
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]);
    if (!hit) {
      log(`spot ${Math.round(x)},${Math.round(y)} is covered`);
      continue;
    }
    await page.mouse.click(x, y);
    const title = page.locator('#sheet .insp-title');
    // A shop gets its own name ("Warung Pak Eko"), so the sheet is the one unless its title names another building.
    const titled = ((await title.textContent().catch(() => null)) ?? '').trim();
    const other = names().some((x) => x !== name && !name.includes(x) && titled.includes(x));
    if (!(await title.isVisible().catch(() => false)) || (!titled.includes(name) && other)) {
      log(`spot opened ${(await title.textContent().catch(() => null)) ?? 'nothing'}`);
      await closeSheet(page);
      continue;
    }
    const up = page.locator('#sheet .action .btn', { hasText: t('insp.upgradeTo', { n: 9, cost: '' }).split('9')[0].trim() });
    // No button: this one is at its top level, so the player tries the next one they placed.
    if (!(await up.count())) {
      log('button missing (top level)');
      await closeSheet(page);
      continue;
    }
    if (!(await up.first().isEnabled())) {
      log(`button ${(await up.count()) ? 'off' : 'missing'}: ${((await page.locator('#sheet .reason').allTextContents()).join(' | ') || (await page.locator('#sheet').innerText()).slice(0, 200)).replace(/\s+/g, ' ')}`);
      await closeSheet(page);
      return false;
    }
    const to = Number(/(\d+)/.exec((await up.first().textContent()) ?? '')?.[1] ?? 0);
    await up.first().click();
    if (to) upgradedTo.set(name, Math.max(upgradedTo.get(name) ?? 1, to));
    upgradedAt.set(name, [x, y]);
    await closeSheet(page);
    return true;
  }
  return false;
}

/** Closes the open sheet with its ✕, as a player would. */
export async function closeSheet(page: Page): Promise<void> {
  if (await page.locator('#sheet').isVisible()) await page.locator('#sheet .sheet-head .btn-icon').click();
}

/** Dismisses a popup or event card the way a player would: the first answer, or a tap on the dim corner. */
export async function dismissPopup(page: Page): Promise<string | null> {
  const modal = page.locator('#modal');
  if (!(await modal.isVisible())) return null;
  const title = ((await modal.locator('h2').first().textContent({ timeout: 1000 }).catch(() => '')) ?? '').trim();
  if (await modal.locator('.card.event').isVisible()) await modal.locator('.card.event .btn').first().click({ timeout: 5000 });
  else await modal.click({ position: { x: 8, y: 8 }, timeout: 5000 });
  return title || 'popup';
}
