import { bName, cEffect, cName, cStory, t } from '../i18n';
import { COMBOS, type ComboDef } from '../data/combos';
import { STAGE_COMBOS, type StageComboDef } from '../data/higher';
import { def } from './content';
import { jobDef } from '../data/jobs';
import { jName } from '../i18n';
import { gateOpen } from './gate';
import { gain, type Fx } from './gain';
import { isWorking, withinEdges } from './state';
import { brandOf } from './brands';
import { GRID_W, type Building, type GameState, type JobId } from './types';

export interface ActiveCombo {
  combo: ComboDef;
  members: Building[];
}

const ORDER = ['rt', 'rw', 'kelurahan', 'kecamatan'];

/** Retired buildings still count as the one they merged into, at the level they stood for. */
const LEGACY: Record<string, { def: string; level: number }> = {
  gerobakBakso: { def: 'rumahMakan', level: 1 },
  warkop: { def: 'rumahMakan', level: 2 },
  warteg: { def: 'rumahMakan', level: 3 },
  tokoKelontong: { def: 'warung', level: 3 },
};
/** The building a placed one counts as, for combos. */
export const baseDef = (b: Building): string => LEGACY[b.def]?.def ?? b.def;
const levelAs = (b: Building): number => Math.max(b.level, LEGACY[b.def]?.level ?? 0);

/** One member of a combo: a building id, and the level it must reach. Written 'rumahMakan@2'. */
export interface Need {
  id: string;
  level: number;
}
export const parseNeed = (n: string): Need => {
  const [id, lv] = n.split('@');
  return { id, level: lv ? Number(lv) : 1 };
};
const fits = (b: Building, n: Need) => baseDef(b) === n.id && levelAs(b) >= n.level;
/** "Rumah Makan" or "Rumah Makan (level 2+)". */
export const needName = (n: string): string => {
  const p = parseNeed(n);
  const name = bName(def(p.id));
  return p.level > 1 ? t('combo.atLevel', { name, n: p.level }) : name;
};
/**
 * Within r tiles, counted between the nearest edges of the two lots, so a 2x2 or 3x3 building is as
 * close to its partner as its footprint looks. For two one-tile buildings it is plain Chebyshev distance.
 */
const near = withinEdges;

/** Combos that can fire now: the RT ones, plus later-stage ones whose gate is open. */
export const liveCombos = (s: GameState): ComboDef[] => [...COMBOS, ...STAGE_COMBOS.filter((c) => gateOpen(s, c.gate))];

/**
 * Tiles where placing `id` would join a live combo: a one-tile footprint within reach of an owned
 * building that fills another of the combo's needs. Level requirements are ignored.
 */
export function comboJoinTiles(s: GameState, id: string, tiles: { x: number; y: number }[]): Set<number> {
  const out = new Set<number>();
  const joins: { radius: number; partners: string[] }[] = [];
  for (const c of liveCombos(s)) {
    const needs = c.needs.map(parseNeed);
    const slot = needs.findIndex((n) => n.id === id);
    if (slot < 0) continue;
    joins.push({ radius: c.radius, partners: needs.filter((_, i) => i !== slot).map((n) => n.id) });
  }
  if (!joins.length) return out;
  for (const tile of tiles) {
    const spot = { x: tile.x, y: tile.y, def: id, small: 1 };
    if (joins.some((j) => j.partners.some((p) => s.buildings.some((b) => baseDef(b) === p && withinEdges(spot, b, j.radius))))) out.add(tile.y * GRID_W + tile.x);
  }
  return out;
}

/** Combos the Buku Combo lists: the RT ones, plus every combo of a stage the player has reached. */
export const bookCombos = (s: GameState): ComboDef[] => [...COMBOS.filter((c) => !c.retired || s.discovered.includes(c.id)), ...STAGE_COMBOS.filter((c) => gateOpen(s, { ...c.gate, stars: 0 }))];

/** Two AI RTs in the area share a trait. */
export const sameTraitNeighbours = (s: GameState): boolean => {
  const ai = s.neighbours.filter((n) => n.run !== 'player');
  return ai.some((n, i) => ai.some((o, j) => j > i && o.trait === n.trait));
};

/**
 * Finds every working combo. One instance per anchor building.
 * Income reads this once per building, so the answer is kept until the layout, the stage or the
 * neighbours change. The key is cheap to build compared with the search it saves.
 */
/** False for a stage combo whose extra rule cannot hold yet: Grup Chat Warga needs two AI RTs, and the RW has none. */
export const ruleCanHold = (s: GameState, c: ComboDef): boolean => (c as Partial<StageComboDef>).rule !== 'sameTraitNeighbours' || sameTraitNeighbours(s);

const cache = new WeakMap<GameState, { key: number; out: ActiveCombo[] }>();

/** A number that changes whenever a building moves, appears, or changes status, or the stage or neighbours change. */
function layoutKey(s: GameState): number {
  let h = ORDER.indexOf(s.stage.current) * 31 + s.stage.stars.rt * 7 + s.stage.stars.rw * 11 + s.stage.stars.kelurahan * 13 + (s.stage.path?.length ?? 0);
  for (const n of s.neighbours) h = (Math.imul(h, 31) + n.trait.charCodeAt(0)) | 0;
  for (const b of s.buildings) h = (Math.imul(h, 31) + b.uid * 977 + b.x * 61 + b.y * 17 + b.level * 7919 + b.status.charCodeAt(0) + (b.noRoad ? 5 : 0) + (b.brand ? b.brand.charCodeAt(0) * 131 + b.brand.length : 0)) | 0;
  return h;
}

export function activeCombos(s: GameState): ActiveCombo[] {
  const key = layoutKey(s);
  const hit = cache.get(s);
  if (hit?.key === key) return hit.out;
  const out = findCombos(s);
  cache.set(s, { key, out });
  return out;
}

function findCombos(s: GameState): ActiveCombo[] {
  const working = s.buildings.filter(isWorking);
  const out: ActiveCombo[] = [];
  for (const combo of liveCombos(s)) {
    const [anchorNeed, ...rest] = combo.needs.map(parseNeed);
    const { rule, needsJob } = combo as Partial<StageComboDef>;
    if (needsJob && !s.residents.some((r) => r.job === needsJob)) continue;
    for (const anchor of working.filter((b) => fits(b, anchorNeed))) {
      if (rule === 'sameTraitNeighbours') {
        if (sameTraitNeighbours(s)) out.push({ combo, members: [anchor] });
        continue;
      }
      const members = [anchor];
      for (const need of rest) {
        // A price war needs a different brand on every member.
        const hit = working.find((b) => fits(b, need) && near(anchor, b, combo.radius) && !members.includes(b) && (combo.brands !== 'different' || members.every((m) => brandOf(m) !== brandOf(b))));
        if (!hit) break;
        members.push(hit);
      }
      if (members.length === combo.needs.length) out.push({ combo, members });
    }
  }
  return out;
}

/** Income multiplier a building gets from the combos it belongs to. */
export function comboIncomeMult(s: GameState, b: Building): number {
  let m = 1;
  for (const a of activeCombos(s)) if (a.members.includes(b)) m *= a.combo.incomeMult?.[b.def] ?? a.combo.incomeMult?.[baseDef(b)] ?? 1;
  return m;
}

/** How many combos get a blocking card before the rest chime and toast. */
export const COMBO_CARDS = 5;

/** Announces every working combo the player has not seen yet. Runs monthly and right after a move. */
export function discoverCombos(s: GameState, fx: Fx): void {
  for (const a of activeCombos(s)) {
    if (s.discovered.includes(a.combo.id)) continue;
    const centre = a.members[0];
    s.discovered.push(a.combo.id);
    s.lastNovelty = s.month;
    for (const m of a.members) fx.push({ kind: 'built', uid: m.uid });
    fx.push({
      kind: 'notice',
      title: t('combo.notice', { name: cName(a.combo) }),
      body: t('combo.noticeBody', { story: cStory(a.combo), effect: cEffect(a.combo) }),
      tone: 'good',
      // The first few combos teach, so each gets its card. After that a combo chimes and toasts; the Buku Combo keeps its
      // story and pictures (decisions/fewer-cards.md).
      ...(s.discovered.length <= COMBO_CARDS ? { fanfare: true } : { chime: true }),
      // The buildings that made it, at the level they stand, shown on the card.
      pics: a.members.map((m) => ({ def: m.def, level: m.level })),
      x: centre.x,
      y: centre.y,
    });
  }
}

/** How many working copies of one combo add their monthly effect. */
export const COMBO_STACK_MAX = 3;

/** Monthly system: applies combo effects and announces first discoveries. */
export function comboSystem(s: GameState, fx: Fx): void {
  const seen: Record<string, number> = {};
  for (const a of activeCombos(s)) {
    // A pile of one kind (30 wifi towers, 30 price wars) still counts a few times, so a spam never swamps a meter.
    seen[a.combo.id] = (seen[a.combo.id] ?? 0) + 1;
    if (seen[a.combo.id] > COMBO_STACK_MAX) continue;
    const centre = a.members[0];
    for (const [res, v] of Object.entries(a.combo.perMonth ?? {})) gain(s, fx, res as 'sabar', v as number, centre);
  }
  discoverCombos(s, fx);
}

export const comboMemberNames = (c: ComboDef) => c.needs.map(needName);

export interface ComboStatus {
  /** active: working in town now. found: seen before but not working now. todo: never seen. */
  state: 'active' | 'found' | 'todo';
  /** Names of what is not in town yet: buildings that are not working, or the job. Empty when all are there. */
  missing: string[];
}

/** Where a combo stands in this town, for the Buku Combo and the star checklist. */
export function comboStatus(s: GameState, c: ComboDef): ComboStatus {
  if (activeCombos(s).some((a) => a.combo.id === c.id)) return { state: 'active', missing: [] };
  const working = s.buildings.filter(isWorking);
  const pool = [...working];
  const missing: string[] = [];
  for (const id of c.needs) {
    const i = pool.findIndex((b) => fits(b, parseNeed(id)));
    if (i >= 0) pool.splice(i, 1);
    else missing.push(needName(id));
  }
  const job = (c as Partial<StageComboDef>).needsJob;
  if (job && !s.residents.some((r) => r.job === job)) {
    const jd = jobDef(job as JobId);
    missing.push(jd ? jName(jd) : job);
  }
  return { state: s.discovered.includes(c.id) ? 'found' : 'todo', missing };
}

/** One plain line: which buildings, how close, and any extra rule. */
export function comboConditions(c: ComboDef): string {
  const sc = c as Partial<StageComboDef>;
  const names = comboMemberNames(c).join(' + ');
  const r = c.radius >= 99 ? t('combo.anywhere') : c.radius > 1 ? t('combo.tileN', { n: c.radius }) : t('combo.tile1');
  const extra = [sc.rule === 'sameTraitNeighbours' ? t('combo.ruleTrait') : '', sc.needsJob ? t('combo.ruleJob', { job: jobDef(sc.needsJob as JobId) ? jName(jobDef(sc.needsJob as JobId)!) : sc.needsJob }) : ''].filter(Boolean).join(' ');
  return [t('combo.needs', { names, r }), extra].filter(Boolean).join(' ');
}

/** Status line, for example "Active in town" or "Not in town yet. Missing: Wifi". */
export function comboStatusText(st: ComboStatus): string {
  const base = t(`combo.state.${st.state}` as 'combo.state.active');
  return st.missing.length ? `${base}. ${t('combo.missing', { names: st.missing.join(', ') })}` : st.state === 'active' ? base : `${base}. ${t('combo.placeClose')}`;
}
