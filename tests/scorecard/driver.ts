// The scorecard bots and the timeline they leave behind. See GAME-DESIGN.md section 8.
// A bot is a plain routine that plays one sim tick at a time. The recorder logs every tick and every event.
import { eventDef, INSPECTION, type EventChoice } from '../../src/data/events';
import { cellOf, cellOrigin, lotAt } from '../../src/sim/area';
import { NEIGHBOUR, STEMPEL } from '../../src/sim/balance';
import { connectedRoad, FLAT, hasRoadBeside, setRoadRule } from '../../src/sim/access';
import { liveCombos, parseNeed } from '../../src/sim/combos';
import { def, placeableDefs } from '../../src/sim/content';
import { checkRepair, eventCost, monthlyNet, repair, resolveEvent } from '../../src/sim/events';
import { checkVisit, fundNeighbour, setAutoFund, visit } from '../../src/sim/grow';
import { meters, sejahtera, laporan } from '../../src/sim/needs';
import { checkRestart, restart } from '../../src/sim/projects';
import { demolish, checkPlace, checkSkipPermit, checkUpgrade, place, requirementGaps, siteGaps, skipPermit, upgrade } from '../../src/sim/rules';
import { COMBO_HINT_MONTH, easiestCombo, nextStep } from '../../src/sim/nextstep';
import { hasProblem } from '../../src/sim/problems';
import { inspectionScore } from '../../src/sim/inspection';
import { areaScore, rivalYear } from '../../src/sim/ranking';
import { lombaMult } from '../../src/sim/kel';
import { RANKING_WEEKS } from '../../src/sim/calendar';
import { LOSE, RIVAL_BASE, RIVAL_PER_YEAR, RIVAL_SCALE, RIVAL_TRACK, WIN } from '../../src/data/ranking';
import type { StageEventChoice } from '../../src/data/higher';
import { checkRealisasi, realisasiCost, startRealisasi } from '../../src/sim/realisasi';
import { REALISASI } from '../../src/data/realisasi';
import { acceptSK, canPromote, nextStarChecklist } from '../../src/sim/stages';
import { answerRaise, bimtek, checkBimtek, hire, lowonganCost, postLowongan } from '../../src/sim/staff';
import { claimBoard } from '../../src/sim/board';
import { categoryOf } from '../../src/data/categories';
import { STAR_SALARY } from '../../src/data/staff';
import { buildCost, housing, newGame, population, price, tilesOf, upgradeCost, withinEdges } from '../../src/sim/state';
import { buildingIncome, tick } from '../../src/sim/tick';
import { announce } from '../../src/sim/wacana';
import { GRID_H, GRID_W, RT_H, RT_W, setGrid, type GameState, type StageId } from '../../src/sim/types';
import type { Fx } from '../../src/sim/gain';

export type BotId = 'idle' | 'builder' | 'shopkeeper' | 'safety' | 'cheapskate' | 'pencitraan' | 'honest' | 'random' | 'hint';
export const BOTS: BotId[] = ['idle', 'builder', 'shopkeeper', 'safety', 'cheapskate', 'pencitraan', 'honest', 'random', 'hint'];

/** One sim tick is 8s of wall time at 1x (one week). */
export const SECONDS_PER_TICK = 8;
/** Ticks from a promotion to the old-map income reading: the first tick at or after 5 min of wall time. */
export const OLD_MAP_TICKS = Math.ceil((5 * 60) / SECONDS_PER_TICK);
export const WACANA_IDS = ['hijau', 'warung', 'gotong', 'digital', 'genangan'];

// ---------------------------------------------------------------- timeline

export interface Row {
  t: number;
  stage: StageId;
  stars: number;
  rupiah: number;
  sabar: number;
  viral: number;
  odn: number;
  /** Builds funded and waiting across the AI-run RTs (Dana), stamps in hand (Stempel), and the year's Anggaran left. */
  dana: number;
  stempel: number;
  anggaran: number;
  pop: number;
  beds: number;
  buildings: number;
  aman: number;
  sejahtera: number;
  laporan: number;
  net: number;
  /** Cost of the cheapest non-decor building the bot could place next, or 0 if none. */
  nextKey: number;
  /** Cost of the dearest non-decor, non-housing kind the bot could build next and does not own, or 0 if none. */
  dearKey: number;
  /** Whether an action that moves the game on is affordable now: the scorecard item 1 proxy. */
  useful: boolean;
  goalsDone: number;
  goalsTotal: number;
  acts: number;
}

export type TLEvent =
  | { t: number; kind: 'star'; stage: StageId; n: number }
  | { t: number; kind: 'sk' }
  | { t: number; kind: 'promote'; to: StageId }
  | { t: number; kind: 'lomba' }
  | { t: number; kind: 'popup'; id: string }
  | { t: number; kind: 'combo'; id: string }
  | { t: number; kind: 'unlock'; id: string }
  | { t: number; kind: 'resident' }
  | { t: number; kind: 'built'; id: string }
  | { t: number; kind: 'job' | 'level' | 'report' }
  /** A notice that shows as a blocking card (fanfare or card), from the tick or the bot's own action (an SK). */
  | { t: number; kind: 'card'; id: string }
  /** An event answered: which card, which option, at which stage (TODO "Bots answer events by fixed rule"). */
  | { t: number; kind: 'pick'; id: string; choice: number; stage: StageId }
  | { t: number; kind: 'goal' }
  | { t: number; kind: 'step' }
  | { t: number; kind: 'drop'; res: 'sabar'; amount: number; cause: boolean }
  /** Weekly income of the buildings that stood at a promotion and still stand 5 min later (item 24, second half). */
  | { t: number; kind: 'oldMap'; to: StageId; income: number };

export interface Timeline {
  bot: BotId;
  seed: number;
  rows: Row[];
  events: TLEvent[];
  ticks: number;
  /** Final state facts. */
  end: { stage: StageId; stars: number; sejahtera: number; laporan: number; discovered: string[] };
  /** Stars reached across all stages, as tick numbers, in order. */
  starTicks: number[];
  /** Tick at which each stage was entered. */
  stageTicks: Partial<Record<StageId, number>>;
}

const STAGE_ORDER: StageId[] = ['rt', 'rw', 'kelurahan', 'kecamatan'];
const SCOPES: Record<StageId, string[]> = { rt: ['rt'], rw: ['rt', 'rw'], kelurahan: ['rt', 'rw', 'kel'], kecamatan: ['rt', 'rw', 'kel'] };
/** Stars earned so far across all stages. */
export const totalStars = (s: GameState): number => STAGE_ORDER.reduce((n, id) => n + s.stage.stars[id], 0);

// ---------------------------------------------------------------- moves

interface Ctx {
  s: GameState;
  fx: Fx;
  rnd: () => number;
  acts: number;
  t: number;
  /** Defs with no free spot, by how many buildings stood then. A spot cannot appear until something changes. */
  noSpot: Map<string, number>;
  /** The event answered this tick, if any. */
  pick?: { id: string; choice: number };
}

/** Whether the tile is a legal site. Requirements and cash do not depend on the tile; `place` checks them once a spot is picked. */
const free = (s: GameState, id: string, p: { x: number; y: number }) => siteGaps(s, def(id), p.x, p.y).length === 0;

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Street rows of the player's RT, a Jalan Setapak every fourth row joined by a spine through the Kantor. */
const STREETS = [2, 6, 10, 14];
const SPINE_X = 6;
const near = (p: { x: number; y: number }) => Math.abs(p.x - SPINE_X) + Math.abs(p.y - 8);

function laySetapak(c: Ctx, cx = 0): void {
  const { s } = c;
  const left = cellOrigin(cx, 0).x;
  const tiles: [number, number][] = [];
  for (const y of STREETS) for (let x = 0; x < RT_W; x++) tiles.push([left + x, y]);
  for (let y = 0; y < RT_H; y++) if (!STREETS.includes(y)) tiles.push([left + SPINE_X, y]);
  for (const [x, y] of tiles) if (checkPlace(s, 'jalan', x, y).ok ) place(s, 'jalan', x, y);
}

const allCells = (): { x: number; y: number }[] => {
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) cells.push({ x, y });
  return cells;
};

/** The pieces of the RW combos a player can build alone. Grup Chat Warga needs two AI RTs, so it waits for the Kelurahan. */
const RW_PIECES = ['posyandu', 'portal', 'pasarKaget', 'gapura', 'lapangan'];

/** True while the RW's next star lists a Kampung Sebelah goal that is not met. */
const wantsSebelah = (s: GameState): boolean =>
  s.stage.current === 'rw' && (nextStarChecklist(s) ?? []).some((l) => !l.done && (l.goal.kind === 'sebelahBuilds' || l.goal.kind === 'sebelahAtStars'));

/** Where a player would put this building: beside a street for road-fed ones, in the gaps for flat and decor pieces. */
function spotFor(s: GameState, id: string, around?: { x: number; y: number }): { x: number; y: number } | undefined {
  const d = def(id);
  const scope = d.scope ?? 'rt';
  // A tile under a standing building can never be a spot (a plain path can be built over): skip it before the costly placement check.
  const taken = new Set(s.buildings.filter((b) => b.def !== 'jalan').flatMap((b) => tilesOf(b).map((q) => q.x + q.y * GRID_W)));
  const cells = allCells().filter((p) => !taken.has(p.x + p.y * GRID_W));
  if (around) {
    // Beside a combo piece, but on a street: a building with no path beside it does not work, so it would not join the combo.
    const conn = connectedRoad(s);
    const onStreet = (p: { x: number; y: number }) => d.category === 'decoration' || FLAT.has(id) || id.startsWith('kantor') || scope !== 'rt' || hasRoadBeside(conn, { def: id, x: p.x, y: p.y });
    return [...cells].sort((p, q) => dist(p, around) - dist(q, around)).find((p) => onStreet(p) && free(s, id, p));
  }
  if (scope !== 'rt') {
    const lots = cells.filter((p) => lotAt(p.x, p.y) === scope);
    if (scope === 'rw') {
      // A player keeps combo pieces together and puts the big Balai RW out of their way, at the far end of the seam.
      if (id === 'balaiRW') return [...lots].reverse().find((p) => free(s, id, p));
      const piece = RW_PIECES.includes(id) ? s.buildings.find((b) => RW_PIECES.includes(b.def) && lotAt(b.x, b.y) === 'rw') : undefined;
      if (piece) return lots.sort((p, q) => dist(p, piece) - dist(q, piece)).find((p) => free(s, id, p));
    }
    return lots.find((p) => free(s, id, p));
  }
  // Letters drain Popularitas, so a player stops building in Kampung Sebelah while too many wait.
  const heldUp = s.stage.current === 'rw' && s.stempel.backlog >= STEMPEL.clearUnder;
  const everyLot = cells.filter((p) => lotAt(p.x, p.y) === 'rt' && !(heldUp && cellOf(p.x, p.y).cx === 1));
  // A player reads the goal: while the RW asks for Kampung Sebelah, RT buildings go there until it is full.
  const there = wantsSebelah(s) ? everyLot.filter((p) => cellOf(p.x, p.y).cx === 1 && cellOf(p.x, p.y).cy === 0 && free(s, id, p)) : [];
  const rtCells = there.length ? there : everyLot;
  const conn = connectedRoad(s);
  const fedAt = (p: { x: number; y: number }) => hasRoadBeside(conn, { def: id, x: p.x, y: p.y });
  const needsRoad = d.category !== 'decoration' && !FLAT.has(id) && !id.startsWith('kantor');
  // Same picks as filtering every lot first, but stops at the first site that qualifies.
  if (needsRoad) return [...rtCells].sort((p, q) => near(p) - near(q) || p.y - q.y).find((p) => fedAt(p) && free(s, id, p));
  let firstFree: { x: number; y: number } | undefined;
  for (const p of rtCells) {
    if (!free(s, id, p)) continue;
    if (!fedAt(p)) return p;
    firstFree ??= p;
  }
  return firstFree;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const count = (s: GameState, id: string) => s.buildings.filter((b) => b.def === id).length;

/** Buys one building if it is open, affordable beyond the cash buffer, and a spot exists. */
function buy(c: Ctx, id: string, buffer: number, around?: { x: number; y: number }): boolean {
  const { s } = c;
  const d = def(id);
  if (!d.placeable) return false;
  if (s.res.rupiah - buildCost(s, d) < buffer) return false;
  const key = `${s.stage.current}:${totalStars(s)}:${id}`;
  if (!around && c.noSpot.get(key) === s.buildings.length) return false;
  const spot = spotFor(s, id, around);
  if (!spot || !place(s, id, spot.x, spot.y).ok) {
    if (!around) c.noSpot.set(key, s.buildings.length);
    return false;
  }
  c.acts++;
  return true;
}

function openDefs(s: GameState) {
  const scopes = SCOPES[s.stage.current];
  return placeableDefs().filter((d) => scopes.includes(d.scope ?? 'rt') && d.id !== 'jalan');
}

/** Permits skipped, damage mended, stalled projects restarted: what a player does without thinking. */
function maintain(c: Ctx, upgradeAt: number | null): void {
  const { s } = c;
  for (const b of s.buildings) {
    if (b.status === 'permit') { if (skipPermit(s, b).ok) c.acts++; }
    else if (b.status === 'damaged' && checkRepair(s, b).ok) { repair(s, b); c.acts++; }
    else if (b.status === 'mangkrak' && checkRestart(s, b).ok) { restart(s, b); c.acts++; }
    else if (upgradeAt !== null && b.status === 'active' && s.res.rupiah > upgradeAt && checkUpgrade(s, b).ok) { upgrade(s, b); c.acts++; }
  }
}

type EventMode = 'free' | 'paid' | 'value';

/**
 * The first choice is always free. 'paid' takes the dearest choice it can afford, as a cautious player buys the fix.
 * 'value' weighs every option it can afford (choiceValue) and takes the best.
 */
function answerEvent(c: Ctx, mode: EventMode): void {
  const { s } = c;
  if (!s.pendingEvent) return;
  const e = eventDef(s.pendingEvent);
  let pick = 0;
  if (mode === 'paid' && e) for (let i = e.choices.length - 1; i > 0; i--) if (resolvable(s, e.choices[i])) { pick = i; break; }
  if (mode === 'value' && e) pick = bestValue(s, e.choices);
  // Tim Audit: anyone chasing the clean-audit goal pays for it. Showing everything is clean only with no stale wacana.
  if (e && s.pendingEvent === 'timAudit' && s.kel.cleanAudits < 1 && resolvable(s, e.choices[1])) pick = 1;
  c.pick = { id: s.pendingEvent, choice: pick };
  resolveEvent(s, c.fx, pick);
  c.acts++;
}

/**
 * What an option is worth, in weeks of net income (the sim's "month" is one week). A player who weighs each card:
 * Popularitas counts for more when it is low, Orang Inside for less when the stock is large, Viral for nothing once it
 * is high. Outcomes count at their weighted mean; a staff send at its base odds. Inspection prep counts the reward it
 * adds by lifting the visit over a bar, so paint on a kampung that passes anyway is worth nothing.
 */
export function choiceValue(s: GameState, ch: EventChoice): number {
  const net = Math.max(1, monthlyNet(s));
  const wSabar = 0.1 * (s.res.sabar < 50 ? 2 : s.res.sabar > 80 ? 0.5 : 1);
  const wViral = s.res.viral >= 85 ? 0 : 0.03;
  const wOd = 6 / Math.max(10, s.res.orangDalam);
  const res = (r: Partial<Record<string, number>> | undefined) =>
    (r?.rupiah ?? 0) / net + (r?.sabar ?? 0) * wSabar + (r?.viral ?? 0) * wViral + (r?.orangDalam ?? 0) * wOd;
  const cost = eventCost(s, ch);
  // Prep counts only where it lifts the visit over a bar (ok at 45, good at 70): the reward it adds, not a flat rate.
  const reward = (total: number) => res(total >= INSPECTION.good ? INSPECTION.goodReward : total >= INSPECTION.ok ? INSPECTION.okReward : INSPECTION.badReward);
  const now = ch.inspectPrep && s.inspection ? inspectionScore(s).total : 0;
  const prep = ch.inspectPrep && s.inspection ? reward(Math.min(100, now + ch.inspectPrep)) - reward(now) : 0;
  let v = -cost.rupiah / net - cost.orangDalam * wOd + res(ch.res) + (ch.incomePct ?? 0) + prep;
  // A Lomba Kelurahan repaint multiplies the area score at the next ranking: worth the win-lose swing when it turns a
  // loss into a win against the rival's expected score (no jitter), nothing when the kampung wins or loses anyway.
  const lomba = (ch as StageEventChoice).fx?.lombaScoreMult;
  if (lomba) {
    const stage = s.stage.current;
    const year = Math.floor(s.month / RANKING_WEEKS) + 1;
    let them = (RIVAL_BASE + RIVAL_PER_YEAR * rivalYear(s, year)) * RIVAL_SCALE[stage];
    const prev = s.ranking.filter((r) => r.tier === stage).at(-1);
    if (stage !== 'rt' && prev) them = Math.max(them, prev.us * RIVAL_TRACK);
    const us = areaScore(s) / lombaMult(s);
    if (us <= them && us * lomba > them) v += res(WIN) - res(LOSE);
  }
  if (ch.modifier) {
    const total = s.buildings.reduce((n, b) => n + buildingIncome(s, b), 0) || 1;
    const share = ch.modifier.target === '*' ? 1 : s.buildings.filter((b) => b.def === ch.modifier!.target).reduce((n, b) => n + buildingIncome(s, b), 0) / total;
    v += (ch.modifier.incomeMult - 1) * ch.modifier.months * share;
  }
  if (ch.outcomes?.length) {
    const odds = ch.send ? [ch.send.base, 1 - ch.send.base] : ch.outcomes.map((o) => o.weight);
    const sum = odds.reduce((a, b) => a + b, 0) || 1;
    v += ch.outcomes.reduce((n, o, i) => n + ((odds[i] ?? 0) / sum) * (res(o.res) + (o.incomePct ?? 0) + (o.stamp ?? 0) * 0.05 + (o.cleanAudit ?? 0) * 0.5), 0);
  }
  return v;
}

/** The affordable option worth most; the first on a tie. */
function bestValue(s: GameState, choices: EventChoice[]): number {
  let best = 0;
  let bestV = -Infinity;
  choices.forEach((ch, i) => {
    if (i > 0 && !resolvable(s, ch)) return;
    const v = choiceValue(s, ch);
    if (v > bestV + 1e-9) { best = i; bestV = v; }
  });
  return best;
}

/** Pays when the real price (eventCost: inflation, income share, stage) is at most half the kas and the Orang Inside on hand. */
const resolvable = (s: GameState, ch: EventChoice): boolean => { const k = eventCost(s, ch); return k.rupiah <= s.res.rupiah * 0.5 && k.orangDalam <= s.res.orangDalam; };

function promoteWhenOffered(c: Ctx): void {
  const { s } = c;
  if (s.stage.sk && canPromote(s)) {
    const was = s.stage.current;
    if (acceptSK(s, c.fx)) {
      c.acts++;
      if (was === 'rw') for (const n of s.neighbours) setAutoFund(n, 6);
      if (was === 'rt') laySetapak(c, 1);
    }
  }
}

function fundAll(c: Ctx, over = 3_000_000): void {
  const { s } = c;
  for (const n of s.neighbours) if (s.res.rupiah > over && fundNeighbour(s, n) === null) c.acts++;
}

/** Kunjungan: one Orang Dalam buys a free build and a few warga at the next RT that can take a visit. */
function visitNext(c: Ctx): void {
  const { s } = c;
  if (s.res.orangDalam < NEIGHBOUR.visitOd) return;
  const n = s.neighbours.find((x) => checkVisit(s, x) === null);
  if (n && visit(s, n) === null) c.acts++;
}

/** Houses first when beds run short, then the shared list. */
function keepBeds(c: Ctx, buffer: number): void {
  const { s } = c;
  if (population(s) >= housing(s) - 1) buy(c, 'rumah', buffer);
}

/**
 * After the first banjir the Selokan opens, with a notice that says each level cuts the damage. A player who reads it
 * lays a couple; the plain buying order never would, since a Selokan neither earns nor draws residents.
 */
function keepDrains(c: Ctx, buffer: number): void {
  if (hasProblem(c.s, 'banjir') && count(c.s, 'biopori') < 2) buy(c, 'biopori', buffer);
}

/**
 * A building cut off from the paths sits idle. A player tears it down and rebuilds it beside a path,
 * so a combo piece that landed in a gap can work again. Off-road decor and flat pieces need no path.
 */
function moveOffRoad(c: Ctx, buffer: number): void {
  const { s } = c;
  if (s.stage.current !== 'rt') return;
  const b = s.buildings.find((o) => o.noRoad && def(o.def).category !== 'decoration' && !FLAT.has(o.def) && !o.def.startsWith('kantor'));
  if (!b) return;
  if (!spotFor(s, b.def)) return;
  if (s.res.rupiah < buffer + buildCost(s, def(b.def))) return;
  if (demolish(s, b).ok) buy(c, b.def, buffer);
}

/** The order a plain builder buys in: combo pieces, then what draws residents for the price, decor last. */
function builderOrder(s: GameState): string[] {
  const core = ['posRonda', 'warung', 'wifi'];
  const rest = openDefs(s)
    .filter((d) => !core.includes(d.id) && !d.housing && d.category !== 'decoration')
    .sort((a, b) => (b.attract + b.income / 100_000) / b.cost - (a.attract + a.income / 100_000) / a.cost)
    .map((d) => d.id);
  const decor = openDefs(s).filter((d) => d.category === 'decoration').map((d) => d.id);
  return [...core, ...rest, ...decor];
}

const capOf = (id: string, max?: number): number => Math.min(max ?? 99, id === 'rumah' ? 99 : 3);

function buildFrom(c: Ctx, order: string[], buffer: number, perTick: number, caps: Record<string, number> = {}): void {
  const { s } = c;
  let n = 0;
  for (const id of order) {
    if (n >= perTick) break;
    if (!openDefs(s).some((d) => d.id === id)) continue;
    if (count(s, id) >= (caps[id] ?? capOf(id, def(id).maxCount))) continue;
    if (buy(c, id, buffer)) n++;
  }
}

/** Builds a missing piece of the cheapest combo the player has not found yet, close to a piece already standing. */
/**
 * A free, road-fed tile where one more copy of a piece completes the combo: the first piece is the anchor, and every
 * other piece must stand within the radius of it (as findCombos checks).
 */
function joinSpot(s: GameState, ids: string[], radius: number): { id: string; x: number; y: number } | undefined {
  const working = s.buildings.filter((b) => b.status === 'active');
  const conn = connectedRoad(s);
  // The same rule as the hint's canClose: a piece that works without a path (Pos Ronda) may stand anywhere.
  const fed = (id: string, p: { x: number; y: number }) => def(id).roadless || FLAT.has(id) || def(id).category === 'decoration' || hasRoadBeside(conn, { def: id, x: p.x, y: p.y });
  const near = (p: { x: number; y: number; def: string }, id: string) => working.some((b) => b.def === id && withinEdges(p, b, radius));
  const box = (around: { x: number; y: number }[]) => {
    const out: { x: number; y: number }[] = [];
    const seen = new Set<number>();
    for (const a of around) for (let y = a.y - radius - 2; y <= a.y + radius + 2; y++) for (let x = a.x - radius - 2; x <= a.x + radius + 2; x++) {
      if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H || seen.has(x + y * GRID_W)) continue;
      seen.add(x + y * GRID_W);
      out.push({ x, y });
    }
    return out;
  };
  const [head, ...rest] = ids;
  // A new first piece beside a copy of every other piece.
  for (const p of box(working.filter((b) => b.def === rest[0]))) {
    if (rest.every((id) => near({ ...p, def: head }, id)) && fed(head, p) && free(s, head, p)) return { id: head, ...p };
  }
  // A new copy of a piece a standing first piece lacks.
  for (const a of working.filter((b) => b.def === head)) {
    for (const id of rest.filter((r) => !working.some((b) => b.def === r && withinEdges(a, b, radius)))) {
      for (const p of box([a])) if (withinEdges({ ...p, def: id }, a, radius) && fed(id, p) && free(s, id, p)) return { id, ...p };
    }
  }
  return undefined;
}

function buildCombo(c: Ctx, buffer: number, only?: string[]): void {
  const { s } = c;
  const todo = liveCombos(s).filter((cb) => !s.discovered.includes(cb.id) && !(cb as { brands?: string }).brands && !(cb as { needsJob?: string }).needsJob);
  const scored = todo
    .map((cb) => ({ cb, needs: cb.needs.map(parseNeed), ids: cb.needs.map((n) => parseNeed(n).id) }))
    .filter(({ ids }) => ids.every((id) => def(id).placeable && openDefs(s).some((d) => d.id === id)) && (!only || ids.every((id) => only.includes(id))))
    .map((x) => ({
      ...x,
      cost: x.ids.reduce((sum, id) => sum + (count(s, id) ? 0 : def(id).cost), 0) +
        // A combo that wants a level (Pecel Lele wants a Rumah Makan at 3) also costs the upgrades to get there.
        x.needs.filter((n) => n.level > 1).reduce((sum, n) => {
          const top = s.buildings.filter((b) => b.def === n.id).sort((a, b) => b.level - a.level)[0];
          return sum + (top && top.level < n.level ? upgradeCost(s, top) * (n.level - top.level) : 0);
        }, 0),
    }))
    .sort((a, b) => a.cost - b.cost);
  for (const { cb, ids, needs } of scored) {
    const member = s.buildings.find((b) => ids.includes(b.def));
    for (const id of ids) {
      if (s.buildings.some((b) => b.def === id)) continue;
      // The build sheet says "Need a working Balai RW" on a Posyandu: a player builds that first. Before this, only
      // the hint bot did, and the others sat on Rp 20jt to 80jt for 100 weeks with the RW 2★ combo line open.
      const first = (def(id).requires?.buildings ?? []).find((r) => count(s, r) === 0);
      if (first) {
        if (buy(c, first, buffer)) return;
        continue;
      }
      if (buy(c, id, buffer, member ? { x: member.x, y: member.y } : undefined)) return;
    }
    // A flat piece (Kebun Sayur) stands in a gap far from its road-fed partner: a player builds a new flat piece beside the partner.
    const flat = ids.find((id) => FLAT.has(id));
    const solid = ids.find((id) => !FLAT.has(id));
    if (flat && solid && ids.every((id) => s.buildings.some((b) => b.def === id))) {
      const partner = s.buildings.find((b) => b.def === solid && !b.noRoad);
      if (partner && count(s, flat) < capOf(flat) + 3 && buy(c, flat, buffer, { x: partner.x, y: partner.y })) return;
    }
    // A piece that needs a level (Pecel Lele wants a Rumah Makan at 3): upgrade the copy nearest the anchor, as a
    // player would, and never buy more copies for it. Before this, the bot bought a new copy every tick.
    const leveled = needs.filter((n) => n.level > 1);
    if (leveled.length && ids.every((id) => s.buildings.some((b) => b.def === id))) {
      const anchor = s.buildings.find((b) => b.def === ids[0])!;
      for (const n of leveled) {
        const near = s.buildings.filter((b) => b.def === n.id && b.level < n.level && b.status === 'active').sort((p, q) => dist(p, anchor) - dist(q, anchor))[0];
        if (near && s.res.rupiah > buffer && checkUpgrade(s, near).ok) { upgrade(s, near); c.acts++; return; }
      }
      continue;
    }
    // Every piece is on the map but none touch: buy one more copy of the last piece beside the first, as the hint says.
    if (ids.length > 1 && ids.every((id) => s.buildings.some((b) => b.def === id))) {
      // First look for a tile where one more copy of any piece closes the set, as a player reads the map: beside a Warung
      // and a Wifi that already touch, a new Pos Ronda does it. The hint names such a combo only when that tile exists
      // (canClose in nextstep.ts); before this, the bot tried only beside the first Pos Ronda and sat at RT 2★ (hint, seed 1).
      const spot = joinSpot(s, ids, cb.radius);
      if (spot && count(s, spot.id) < capOf(spot.id) + 2 && s.res.rupiah - buildCost(s, def(spot.id)) >= buffer && place(s, spot.id, spot.x, spot.y).ok) { c.acts++; return; }
      const anchor = s.buildings.find((b) => b.def === ids[0])!;
      // At most a few copies, as for any other building: when the anchor has no free tile beside it, the copy lands
      // far away, and an uncapped bot bought one every tick (142 Wifi towers by week 400).
      const last = ids[ids.length - 1];
      const underCap = count(s, last) < capOf(last) + 1;
      if (underCap && buy(c, last, buffer, { x: anchor.x, y: anchor.y })) return;
      // Every road-fed tile near the anchor is taken: clear one, as the Pos Ronda swap does with Sawah, so the copy lands.
      if (underCap) {
        const conn = connectedRoad(s);
        const kept = new Set(liveCombos(s).filter((cb) => s.discovered.includes(cb.id)).flatMap((cb) => cb.needs.map((n) => parseNeed(n).id)));
        const it = s.buildings
          .filter((b) => hasRoadBeside(conn, b) && !kept.has(b.def) && (b.def === 'sawah' || b.def === 'kebunSayur' || def(b.def).category === 'decoration'))
          .sort((p, q) => dist(p, anchor) - dist(q, anchor))[0];
        if (it && s.res.rupiah > buffer + buildCost(s, def(last)) && demolish(s, it).ok) {
          buy(c, last, buffer, { x: anchor.x, y: anchor.y });
          return;
        }
      }
      // At its limit, so a player moves one: pull the farthest down and build it beside the first piece.
      const far = s.buildings.filter((b) => b.def === last).sort((p, q) => dist(q, anchor) - dist(p, anchor))[0];
      if (only && far && count(s, last) >= (def(last).maxCount ?? 99) && demolish(s, far).ok && buy(c, last, buffer, { x: anchor.x, y: anchor.y })) return;
    }
  }
}

/** Answers every raise, takes the best applicant on the board, and posts for a second Asisten once the kas can carry the wages. */
function staffWhen(c: Ctx, p: Plan): void {
  const { s } = c;
  if (!p.hire) return;
  for (const x of s.staff ?? []) if (x.raiseAsked) answerRaise(s, x, true);
  const apps = s.lowongan?.applicants ?? [];
  if (apps.length) {
    const best = [...apps].sort((a, b) => b.stats.lobi - a.stats.lobi || a.id - b.id)[0];
    if (hire(s, best.id)) c.acts++;
  } else if (!s.lowongan && c.t % 4 === 0 && (s.staff ?? []).filter((x) => x.role === 'asisten').length < 2) {
    const wages = (s.staff ?? []).reduce((n, x) => n + price(s, x.salary), 0) + price(s, STAR_SALARY[2]);
    if (s.res.rupiah >= lowonganCost(s, 'grupWa') + p.buffer + 12 * wages && postLowongan(s, 'asisten', 'grupWa').ok) c.acts++;
  }
}

/** Runs the first Realisasi the kas can afford beyond the buffer. */
function realisasiWhen(c: Ctx, p: Plan): void {
  const { s } = c;
  // From the RW on a star asks for programs carried out (docs/plans/staff-move-stars.md): every bot that plays works it,
  // checking weekly, as a player reads the open line. The honest bot also runs programs when no line asks.
  const asked = (nextStarChecklist(s) ?? []).some((l) => !l.done && l.goal.kind === 'realisasiDone');
  if (asked ? false : !p.realisasi || c.t % 4 !== 0) return;
  // The cheapest program first when a line asks, so the line moves even on a thin kas.
  const pool = asked ? [...REALISASI].sort((x, y) => realisasiCost(s, x) - realisasiCost(s, y)) : REALISASI;
  const d = pool.find((x) => checkRealisasi(s, x.id).ok && s.res.rupiah >= realisasiCost(s, x) + p.buffer);
  if (d && startRealisasi(s, d.id).ok) c.acts++;
}

function announceWhen(c: Ctx, mode: 'never' | 'low' | 'always'): void {
  const { s } = c;
  if (mode === 'never') return;
  if (mode === 'low' && !(s.res.sabar < 55 && c.t % 3 === 0)) return;
  if (mode === 'always' && (c.t % 4 !== 0 || s.res.rupiah < 1_500_000)) return;
  const id = WACANA_IDS[Math.floor(c.rnd() * WACANA_IDS.length)];
  if (announce(s, id).ok) c.acts++;
}

// ---------------------------------------------------------------- bots

interface Plan {
  every: number;
  buffer: number;
  perTick: number;
  upgradeAt: number | null;
  announce: 'never' | 'low' | 'always';
  event: EventMode;
  fund: boolean;
  order: (s: GameState) => string[];
  /** 'book': reads the Buku Combo from `comboFrom` and builds the cheapest unfound combo. 'hint': builds only the combo the game points out. */
  combo: 'book' | 'hint' | 'none';
  /** First tick at which the bot reads the book. Before it, money goes to growth. */
  comboFrom: number;
  /** Buys only the combo core (`posRonda`, `warung`, `wifi`) while a combo line of the next star is open. */
  comboFirst?: boolean;
  /** Per-kind limits that replace the default of 3. */
  caps?: Record<string, number>;
  /** Hires staff and answers raises. */
  hire: boolean;
  /** Spends spare Orang Dalam on Kunjungan at the AI-run RTs. */
  visit: boolean;
  /** Runs Realisasi programs. */
  realisasi: boolean;
}

const shopsFirst = (s: GameState): string[] => {
  const shops = openDefs(s).filter((d) => d.shop || d.income > 0).sort((a, b) => b.income / b.cost - a.income / a.cost).map((d) => d.id);
  return [...shops, ...builderOrder(s)];
};
const safetyFirst = (s: GameState): string[] => ['posRonda', 'posSatpam', 'lampuTaman', 'bidan', 'warung', 'kebunSayur', ...builderOrder(s)];
const noNeeds = (s: GameState): string[] => builderOrder(s).filter((id) => !['posSatpam', 'kebunSayur', 'lampuTaman', 'bidan', 'sawah', 'kandangAyam', 'kolamLele', 'paud'].includes(id));
const needsFirst = (s: GameState): string[] => ['kebunSayur', 'posSatpam', 'lampuTaman', ...builderOrder(s)];

const BASE: Plan = { every: 1, buffer: 200_000, perTick: 2, upgradeAt: 2_000_000, announce: 'low', event: 'free', fund: true, order: builderOrder, combo: 'book', comboFrom: COMBO_HINT_MONTH, hire: true, visit: false, realisasi: false };
export const PLANS: Partial<Record<BotId, Plan>> = {
  builder: { ...BASE, visit: true, comboFirst: true, event: 'value' },
  shopkeeper: { ...BASE, order: shopsFirst, visit: true, comboFrom: 0 },
  safety: { ...BASE, order: safetyFirst, event: 'paid', caps: { posRonda: 2, posSatpam: 1, lampuTaman: 2, bidan: 1 } },
  cheapskate: { ...BASE, every: 4, buffer: 3_000_000, perTick: 1, upgradeAt: null, announce: 'never', hire: false },
  pencitraan: { ...BASE, order: noNeeds, announce: 'always', upgradeAt: 4_000_000 },
  honest: { ...BASE, order: needsFirst, announce: 'never', realisasi: true },
  hint: { ...BASE, combo: 'hint', event: 'value' },
};

function playRandom(c: Ctx): void {
  if (c.s.stage.current === 'rt' && c.t === 0) laySetapak(c);
  const { s } = c;
  maintain(c, null);
  fundAll(c);
  const pool = openDefs(s);
  for (let i = 0; i < 2; i++) {
    const d = pool[Math.floor(c.rnd() * pool.length)];
    if (!d || s.res.rupiah < buildCost(s, d) + 200_000) continue;
    const scope = d.scope ?? 'rt';
    for (let k = 0; k < 40; k++) {
      const p = { x: Math.floor(c.rnd() * GRID_W), y: Math.floor(c.rnd() * GRID_H) };
      if (lotAt(p.x, p.y) === scope && place(s, d.id, p.x, p.y).ok) { c.acts++; break; }
    }
  }
}

function playPlan(c: Ctx, p: Plan): void {
  const { s } = c;
  if (c.t % p.every !== 0) return;
  if (c.t === 0) laySetapak(c);
  maintain(c, p.upgradeAt);
  if (p.fund && s.stage.current !== 'rt') fundAll(c);
  if (p.visit) visitNext(c);
  keepBeds(c, p.buffer);
  keepDrains(c, p.buffer);
  moveOffRoad(c, p.buffer);
  if (p.combo === 'book' && c.t >= p.comboFrom) buildCombo(c, p.buffer);
  if (p.combo === 'hint' && nextStep(s)?.kind === 'combo') {
    const pick = easiestCombo(s);
    if (pick) buildCombo(c, p.buffer, pick.ids);
  }
  // A star that waits only on Popularitas: a player builds Pos Ronda past the usual few. When every site beside a path is taken,
  // the player swaps a Sawah for one, since a field earns little and a Pos Ronda adds Popularitas every week.
  if (s.stage.current === 'rt' && (nextStarChecklist(s) ?? []).filter((l) => !l.done).every((l) => l.goal.kind === 'sabar') && count(s, 'posRonda') < (def('posRonda').maxCount ?? 3)) {
    if (!buy(c, 'posRonda', p.buffer)) {
      const field = s.buildings.find((b) => b.def === 'sawah');
      if (field && s.res.rupiah > p.buffer + buildCost(s, def('posRonda')) && demolish(s, field).ok) buy(c, 'posRonda', p.buffer, { x: field.x, y: field.y });
    }
  }
  // The RW combo step says "First build Balai RW": a player who reads it builds that before the pieces.
  if (p.combo === 'hint' && nextStep(s)?.kind === 'rwCombo' && count(s, 'balaiRW') === 0) buy(c, 'balaiRW', p.buffer);
  // The RW combo line points to Build, Combo, so a player who reads it puts the pieces side by side.
  if ((nextStarChecklist(s) ?? []).some((l) => !l.done && l.goal.kind === 'rwCombos')) buildCombo(c, p.buffer, RW_PIECES);
  // A player who reads the checklist builds the combo before the generic list, but keeps buying the core three.
  const comboOpen = (nextStarChecklist(s) ?? []).some((l) => !l.done && (l.goal.kind === 'combos' || l.goal.kind === 'rwCombos'));
  const order = p.comboFirst && comboOpen ? p.order(s).filter((id) => ['posRonda', 'warung', 'wifi'].includes(id)) : p.order(s);
  buildFrom(c, order, p.buffer, p.perTick, p.caps);
  staffWhen(c, p);
  realisasiWhen(c, p);
  announceWhen(c, p.announce);
}

/** One tick of a bot's routine. `idle` only answers events, like a player who walked away and came back to taps. */
export function act(c: Ctx, bot: BotId, plan?: Plan): void {
  const p = plan ?? PLANS[bot];
  answerEvent(c, p?.event ?? 'free');
  promoteWhenOffered(c);
  if (bot === 'idle') return;
  claimBoardGoals(c);
  if (bot === 'random') return playRandom(c);
  if (c.s.stage.current === 'rt' && c.t === 0 && bot !== 'hint') laySetapak(c);
  playPlan(c, p!);
  if (bot === 'hint') workBoard(c, p!);
}

/** Every bot that plays claims Pak Camat's done goals: the Menu count says one waits (docs/plans/camat-board.md, T3). */
function claimBoardGoals(c: Ctx): void {
  const goals = c.s.board?.goals ?? [];
  goals.forEach((g, i) => {
    if (g.done && !g.claimed && claimBoard(c.s, i, c.fx)) c.acts++;
  });
}

/** The hint reader reads the board after its star hints and works the goals one action closes: a Bimtek, a Decor, Dana. */
function workBoard(c: Ctx, p: Plan): void {
  const { s } = c;
  // Side goals take spare money, never the star path's: from the RW on, once a month, with the kas well past the upgrade bar.
  const spare = 3 * (p.upgradeAt ?? 2_000_000);
  if (s.stage.current === 'rt' || c.t % 4 !== 0 || s.res.rupiah < spare) return;
  for (const g of s.board?.goals ?? []) {
    if (g.done) continue;
    if (g.id === 'bimtek') {
      const x = (s.staff ?? []).find((y) => !y.inem && checkBimtek(s, y).ok);
      if (x && bimtek(s, x)) return void c.acts++;
    }
    if (g.id === 'decor') {
      const d = openDefs(s).filter((x) => categoryOf(x) === 'decoration' && !x.pathIncome).sort((a, b) => buildCost(s, a) - buildCost(s, b))[0];
      if (d && buy(c, d.id, spare)) return;
    }
    if (g.id === 'fund') {
      const n = s.neighbours.find((x) => x.run !== 'player' && !x.absorbed);
      if (n && fundNeighbour(s, n) === null) return void c.acts++;
    }
  }
}

// ---------------------------------------------------------------- recorder

function goalCounts(s: GameState): { done: number; total: number } {
  const list = nextStarChecklist(s);
  return list ? { done: list.filter((l) => l.done).length, total: list.length } : { done: 0, total: 0 };
}

/** The cheapest kind the player could build now and does not own yet: the next thing worth saving for. */
function nextKeyCost(s: GameState): number {
  const costs = openDefs(s)
    .filter((d) => d.category !== 'decoration' && !d.housing && count(s, d.id) === 0 && requirementGaps(s, d, { ignoreLimit: true }).length === 0)
    .map((d) => buildCost(s, d));
  return costs.length ? Math.min(...costs) : 0;
}

/** The dearest kind the player could build now and does not own yet: the thing worth saving for. */
function dearKeyCost(s: GameState): number {
  const costs = openDefs(s)
    .filter((d) => d.category !== 'decoration' && !d.housing && count(s, d.id) === 0 && requirementGaps(s, d, { ignoreLimit: true }).length === 0)
    .map((d) => buildCost(s, d));
  return costs.length ? Math.max(...costs) : 0;
}

/**
 * Whether any action that moves the game on is affordable now: a new non-decor kind, a Rumah while five beds short,
 * the missing piece of the easiest combo, an upgrade, a repair, a permit skip or a neighbour visit. Item 1's stall
 * proxy, so a banked kas with nothing to spend it on counts as a stall.
 */
function usefulNow(s: GameState): boolean {
  const newKind = openDefs(s).filter((d) => d.category !== 'decoration' && count(s, d.id) === 0);
  if (newKind.some((d) => requirementGaps(s, d).length === 0 && s.res.rupiah >= buildCost(s, d))) return true;
  const house = def('rumah');
  if (housing(s) < population(s) + 5 && requirementGaps(s, house).length === 0 && s.res.rupiah >= buildCost(s, house)) return true;
  if (s.buildings.some((b) => checkUpgrade(s, b).ok)) return true;
  if (s.buildings.some((b) => checkRepair(s, b).ok)) return true;
  if (s.buildings.some((b) => checkSkipPermit(s, b).ok)) return true;
  if (s.neighbours.some((n) => checkVisit(s, n) === null)) return true;
  // Easiest last: its map scan is the costly check, and any other useful move already answers the question.
  const combo = easiestCombo(s);
  return !!combo && combo.ids.some((id) => count(s, id) === 0 && s.res.rupiah >= buildCost(s, def(id)));
}

export interface RunOpts {
  /** Stop when this many stars are earned across stages (9 = the end of the content). */
  stopStars?: number;
  /** Start from a state that is already played, instead of a new game. */
  from?: GameState;
  /** Receives the final state, for a run that hands over to another bot. */
  out?: { s?: GameState };
  /** Called after each tick, for probes that read the state as the bot plays. */
  onTick?: (s: GameState, t: number) => void;
}

/** Plays one bot on one seed and returns what happened, tick by tick. */
export function runBot(bot: BotId, seed: number, ticks: number, opts: RunOpts = {}, plan?: Plan): Timeline {
  setGrid('rt');
  // tests/setup.ts switches the road rule off. A bot is judged as a player is, so a building with no path beside it does not work.
  setRoadRule(true);
  const s = opts.from ?? newGame(seed);
  if (opts.from) setGrid(s.stage.current);
  const rnd = mulberry(seed * 7919 + BOTS.indexOf(bot));
  const rows: Row[] = [];
  const events: TLEvent[] = [];
  const starTicks: number[] = [];
  const stageTicks: Partial<Record<StageId, number>> = { [s.stage.current]: 0 };
  let seenCombos = new Set(s.discovered);
  let seenUnlocked = new Set(s.unlocked);
  let stars = totalStars(s);
  let pop = population(s);
  let lastGoal = goalCounts(s).done;
  let lastBoard = (s.board?.goals ?? []).filter((x) => x.done).length;
  /** The Now strip's step at the last tick, so a change of kind or text is logged once. */
  let lastStep: string | null = null;
  let t = 0;
  const noSpot = new Map<string, number>();
  /** Item 24: the buildings that stood at each promotion, read again after 5 min. */
  const oldMap: { due: number; to: StageId; uids: number[] }[] = [];
  try {
    for (; t < ticks; t++) {
      const c: Ctx = { s, fx: [], rnd, acts: 0, t, noSpot };
      const stage = s.stage.current;
      act(c, bot, plan);
      if (c.pick) events.push({ t, kind: 'pick', id: c.pick.id, choice: c.pick.choice, stage });
      if (s.stage.current !== stage) {
        events.push({ t, kind: 'promote', to: s.stage.current });
        stageTicks[s.stage.current] = t;
        oldMap.push({ due: t + OLD_MAP_TICKS, to: s.stage.current, uids: s.buildings.map((b) => b.uid) });
      }
      const sabarBefore = s.res.sabar;
      const lombaBefore = s.lomba?.held === true || s.lomba?.due === true;
      const fx = tick(s);
      c.fx.push(...fx);
      // The Now strip's step: a new kind or text is a short goal the player can see move. Tick 0 only sets the baseline.
      const step = nextStep(s);
      const stepKey = step ? `${step.kind}:${step.text}` : '';
      if (t > 0 && stepKey !== lastStep) events.push({ t, kind: 'step' });
      lastStep = stepKey;
      // The Lomba Agustusan day: held, or skipped when the bot picked no contests. Item 8's mid horizon counts it.
      if (!lombaBefore && (s.lomba?.held || s.lomba?.due)) events.push({ t, kind: 'lomba' });
      // A bot that answers an event after the tick sees it next tick, as a player would.
      for (const e of fx) {
        if (e.kind === 'event') events.push({ t, kind: 'popup', id: e.eventId });
        else if (e.kind === 'built') events.push({ t, kind: 'built', id: s.buildings.find((b) => b.uid === e.uid)?.def ?? '?' });
        else if (e.kind === 'job') events.push({ t, kind: 'job' });
        else if (e.kind === 'level') events.push({ t, kind: 'level' });
        else if (e.kind === 'report') events.push({ t, kind: 'report' });
      }
      // Blocking cards, for the popup pile-up check (decisions/popup-pileup.md): the tick's and the bot's own (an SK).
      for (const e of c.fx) if (e.kind === 'notice' && (e.fanfare || e.card)) events.push({ t, kind: 'card', id: e.title });
      // Item 24: the old map keeps paying. Sum the weekly income of the buildings that stood at the promotion and still stand.
      for (const o of oldMap) {
        if (o.due !== t) continue;
        const kept = new Set(o.uids);
        const income = s.buildings.filter((b) => kept.has(b.uid)).reduce((n, b) => n + buildingIncome(s, b), 0);
        events.push({ t, kind: 'oldMap', to: o.to, income });
      }
      const drop = s.res.sabar - sabarBefore;
      if (drop < -2) events.push({ t, kind: 'drop', res: 'sabar', amount: drop, cause: fx.some((e) => e.kind === 'pop' && e.res === 'sabar' && e.amount < 0) || fx.some((e) => e.kind === 'notice' && e.tone === 'bad') });
      for (const id of s.discovered) if (!seenCombos.has(id)) { seenCombos.add(id); events.push({ t, kind: 'combo', id }); }
      for (const id of s.unlocked) if (!seenUnlocked.has(id)) { seenUnlocked.add(id); events.push({ t, kind: 'unlock', id }); }
      const now = totalStars(s);
      while (stars < now) { stars++; starTicks.push(t); events.push({ t, kind: 'star', stage: s.stage.current, n: stars }); }
      if (s.stage.sk === 'offered' && !events.some((e) => e.kind === 'sk' && e.t === t)) events.push({ t, kind: 'sk' });
      const p = population(s);
      for (let i = pop; i < p; i++) events.push({ t, kind: 'resident' });
      pop = p;
      const g = goalCounts(s);
      // A Camat board goal done counts as a goal, as GAME-DESIGN.md's band table says (docs/plans/camat-board.md).
      const boardDone = (s.board?.goals ?? []).filter((x) => x.done).length;
      if (g.done > lastGoal || boardDone > lastBoard) events.push({ t, kind: 'goal' });
      lastGoal = g.done;
      lastBoard = boardDone;
      const m = meters(s);
      rows.push({
        t, stage: s.stage.current, stars: s.stage.stars[s.stage.current], rupiah: s.res.rupiah, sabar: s.res.sabar, viral: s.res.viral,
        odn: s.res.orangDalam, dana: s.neighbours.reduce((n, nb) => n + nb.funded, 0), stempel: s.stempel?.stock ?? 0,
        anggaran: Math.max(0, s.kel.budget - Math.max(0, s.stats.spent - s.kel.spentBase)), pop: p, beds: housing(s), buildings: s.buildings.length, aman: m.aman, sejahtera: sejahtera(m), laporan: laporan(s),
        net: monthlyNet(s), nextKey: nextKeyCost(s), dearKey: dearKeyCost(s), useful: usefulNow(s), goalsDone: g.done, goalsTotal: g.total, acts: c.acts,
      });
      opts.onTick?.(s, t);
      if (opts.stopStars && now >= opts.stopStars) { t++; break; }
    }
  } finally {
    setGrid('rt');
    setRoadRule(false);
  }
  if (opts.out) opts.out.s = s;
  const m = meters(s);
  return {
    bot, seed, rows, events, ticks: t, starTicks, stageTicks,
    end: { stage: s.stage.current, stars: s.stage.stars[s.stage.current], sejahtera: sejahtera(m), laporan: laporan(s), discovered: [...s.discovered] },
  };
}

