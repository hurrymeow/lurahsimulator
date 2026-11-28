import { RW_COMBOS } from '../data/higher/rw';
import { cellOf, isSeam, rwOf } from './area';
import { promote } from './grow';
import { STAGES } from '../data/stages';
import { bName, t, tr, type Key } from '../i18n';
import { def, hasDef } from './content';
import { first } from './firsts';
import { amanAcross, kecSystem, kelStars, weeksSinceRazia } from './kec';
import { gain, type Fx } from './gain';
import { population } from './state';
import type { GameState, Goal, StageDef, StageId, Stars } from './types';

export function stageDef(id: StageId): StageDef {
  const d = STAGES.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown stage ${id}`);
  return d;
}

export const currentStage = (s: GameState): StageDef => stageDef(s.stage.current);
export const starsOf = (s: GameState, id: StageId = s.stage.current): Stars => s.stage.stars[id];

export interface GoalProgress {
  have: number;
  need: number;
  /** The goal is met while `have` is below `need`, as with pinjol under 25%. */
  under?: boolean;
}

/** Stars of every RW on a Kelurahan map. Yours is the one you earned. An AI RW is as good as its weakest RT. */
function rwStars(s: GameState): number[] {
  const out = new Map<string, number>([['0,0', s.stage.stars.rw]]);
  for (const n of s.neighbours) {
    const { rx, ry } = rwOf(n.cx, n.cy);
    const key = `${rx},${ry}`;
    if (key !== '0,0') out.set(key, Math.min(out.get(key) ?? 3, n.stars));
  }
  return [...out.values()];
}

/** One check per goal kind. The mapped type makes a missing kind a compile error. */
const GOAL_CHECKS: { [K in Goal['kind']]: (s: GameState, g: Extract<Goal, { kind: K }>) => number } = {
  residents: (s) => population(s),
  combos: (s) => Math.max(s.discovered.length, s.comboShare ?? 0),
  rankWins: (s) => s.ranking.filter((r) => r.won).length,
  winStreak: (s) => {
    let n = 0;
    for (let i = s.ranking.length - 1; i >= 0 && s.ranking[i].won; i--) n++;
    return n;
  },
  sabar: (s) => Math.floor(s.res.sabar),
  rwCombos: (s) => s.discovered.filter((id) => RW_COMBOS.some((c) => c.id === id)).length,
  stempelClear: (s) => s.stempel.clear,
  rtsAtStars: (s, g) => [s.stage.stars.rt, ...s.neighbours.map((n) => n.stars)].filter((x) => x >= g.stars).length,
  rwsAtStars: (s, g) => rwStars(s).filter((x) => x >= g.stars).length,
  sebelahAtStars: (s) => s.neighbours.find((n) => n.cx === 1 && n.cy === 0)?.stars ?? 0,
  // What the player has built there since it joined, not the Kantor RT and Rumah it came with.
  sebelahBuilds: (s) => {
    const n = s.neighbours.find((x) => x.cx === 1 && x.cy === 0);
    const here = s.buildings.filter((b) => b.status === 'active' && !def(b.def).pathIncome && !isSeam(b.x, b.y) && cellOf(b.x, b.y).cx === 1 && cellOf(b.x, b.y).cy === 0);
    return Math.max(0, here.length - (n?.joined ?? 0));
  },
  rw2AtStars: (s) => {
    const row = s.neighbours.filter((n) => n.cy === 1);
    return row.length ? Math.min(...row.map((n) => n.stars)) : 0;
  },
  // Every ranking won in that stage since the promotion into it, as at the RT.
  tierWins: (s, g) => s.ranking.filter((r) => r.won && (r.tier ?? 'rt') === g.tier).length,
  noDebtMonths: (s) => s.debtFree,
  serapanMonths: (s) => s.kel.serapanRun,
  realisasiDone: (s) => (s.realisasi ?? []).filter((r) => (r.stage ?? 'rt') === s.stage.current && r.landsAt <= s.month).length,
  cleanAudits: (s) => s.kel.cleanAudits,
  kelsAtStars: (s, g) => kelStars(s).filter((x) => x >= g.stars).length,
  built: (s, g) => s.buildings.filter((b) => b.def === g.def && b.status === 'active').length,
  pinjolUnder: (s) => Math.round(s.kec?.pinjol ?? 0),
  amanWeeks: (s) => s.kec?.amanRun ?? 0,
  amanNow: (s) => amanAcross(s),
  noRaziaWeeks: (s) => weeksSinceRazia(s),
};

/** Goals met from below: the line is done while `have` stays under `need`. */
const UNDER = new Set<Goal['kind']>(['pinjolUnder']);

/** One plain line per goal kind that names the action, shown under the goal the player taps open. */
export const GOAL_HOW: Record<Goal['kind'], Key> = {
  residents: 'goal.how.residents',
  combos: 'goal.how.combos',
  rankWins: 'goal.how.rankWins',
  winStreak: 'goal.how.winStreak',
  sabar: 'goal.how.sabar',
  rwCombos: 'goal.how.rwCombos',
  stempelClear: 'goal.how.stempelClear',
  rtsAtStars: 'goal.how.rtsAtStars',
  rwsAtStars: 'goal.how.rwsAtStars',
  sebelahAtStars: 'goal.how.sebelahAtStars',
  sebelahBuilds: 'goal.how.sebelahBuilds',
  rw2AtStars: 'goal.how.rw2AtStars',
  tierWins: 'goal.how.tierWins',
  noDebtMonths: 'goal.how.noDebtMonths',
  serapanMonths: 'goal.how.serapanMonths',
  realisasiDone: 'goal.how.realisasiDone',
  cleanAudits: 'goal.how.cleanAudits',
  kelsAtStars: 'goal.how.kelsAtStars',
  built: 'goal.how.built',
  pinjolUnder: 'goal.how.pinjolUnder',
  amanWeeks: 'goal.how.amanWeeks',
  amanNow: 'goal.how.amanNow',
  noRaziaWeeks: 'goal.how.noRaziaWeeks',
};

const GOAL_KEYS: Record<Goal['kind'], Key> = {
  residents: 'stage.goal.residents',
  combos: 'stage.goal.combos',
  rankWins: 'stage.goal.rankWins',
  winStreak: 'stage.goal.winStreak',
  sabar: 'stage.goal.sabar',
  rwCombos: 'stage.goal.rwCombos',
  stempelClear: 'stage.goal.stempelClear',
  rtsAtStars: 'stage.goal.rtsAtStars',
  rwsAtStars: 'stage.goal.rwsAtStars',
  sebelahAtStars: 'stage.goal.sebelahAtStars',
  sebelahBuilds: 'stage.goal.sebelahBuilds',
  rw2AtStars: 'stage.goal.rw2AtStars',
  tierWins: 'stage.goal.tierWins',
  noDebtMonths: 'stage.goal.noDebtMonths',
  serapanMonths: 'stage.goal.serapanMonths',
  realisasiDone: 'stage.goal.realisasiDone',
  cleanAudits: 'stage.goal.cleanAudits',
  kelsAtStars: 'stage.goal.kelsAtStars',
  built: 'stage.goal.built',
  pinjolUnder: 'stage.goal.pinjolUnder',
  amanWeeks: 'stage.goal.amanWeeks',
  amanNow: 'stage.goal.amanNow',
  noRaziaWeeks: 'stage.goal.noRaziaWeeks',
};

export function goalProgress(s: GameState, g: Goal): GoalProgress {
  const check = GOAL_CHECKS[g.kind] as (s: GameState, g: Goal) => number;
  return UNDER.has(g.kind) ? { have: check(s, g), need: g.n, under: true } : { have: check(s, g), need: g.n };
}

export interface ChecklistLine {
  goal: Goal;
  done: boolean;
  /** The goal is unmet but in no danger right now, such as the Stempel backlog under its limit. */
  holding: boolean;
  /** Says exactly what is missing, for example "25 residents (have 18)". */
  text: string;
  /** The goal alone as a short phrase with no have and need, for example "reach 25 residents". */
  short: string;
}

/** The checklist for the next star, or null at 3 stars. */
export function nextStarChecklist(s: GameState, id: StageId = s.stage.current): ChecklistLine[] | null {
  return starChecklist(s, id, starsOf(s, id));
}

/** The checklist for the star after `stars`, read from `s`, which can be an AI RT's view. Null at 3 stars. */
export function starChecklist(s: GameState, id: StageId, stars: Stars): ChecklistLine[] | null {
  if (stars === 3) return null;
  return stageDef(id).stars[stars].goals.map((goal) => {
    const { have, need, under } = goalProgress(s, goal);
    const done = under ? have < need : have >= need;
    const name = goal.kind === 'built' ? (hasDef(goal.def) ? bName(def(goal.def)) : goal.def) : '';
    const vars = { ...goal, n: need, have, name, backlog: s.stempel.backlog };
    return { goal, done, holding: goal.kind === 'stempelClear' && !done && s.stempel.backlog < goal.under, text: t(GOAL_KEYS[goal.kind], vars), short: t(`stage.goalShort.${goal.kind}` as Key, vars) };
  });
}

export const starsEarnable = (s: GameState, id: StageId = s.stage.current): boolean => nextStarChecklist(s, id)?.every((l) => l.done) ?? false;

/** Stage title for a star count, for example "RT Rintisan" at 1 star. */
export const stageTitle = (id: StageId, stars: number): string => tr(`stage.${id}.title${stars}`, stageDef(id).titles[stars]);

/** The SK's ceremony card: the post it names, and (in the app) its own accept button. */
export function skNotice(s: GameState): Fx[number] {
  const next = currentStage(s).next;
  return { kind: 'notice', title: t('sim.skTitle', { title: next ? stageTitle(next, 0) : '' }), body: t('sim.skBody'), tone: 'good', fanfare: true, sk: true };
}

/** Monthly system: earns the next star when its checklist is done. At most one star a month, so each gets its fanfare. */
export function stageSystem(s: GameState, fx: Fx): void {
  const id = s.stage.current;
  const have = s.stage.stars[id];
  kecSystem(s);
  // Saves that were at 3★ before the next stage opened (Kelurahan, before Kecamatan) get their SK now.
  if (have === 3 && stageDef(id).next && s.stage.sk === undefined && canPromote(s)) {
    s.stage.sk = 'offered';
    fx.push(skNotice(s));
  }
  if (have === 3 || !starsEarnable(s, id)) return;
  const star = stageDef(id).stars[have];
  const stars = (have + 1) as Stars;
  s.stage.stars[id] = stars;
  for (const unlock of star.unlocks) if (!s.unlocked.includes(unlock)) s.unlocked.push(unlock);
  for (const [res, v] of Object.entries(star.reward ?? {})) gain(s, fx, res as 'sabar', v as number);
  const opens = star.unlocks.map((u) => bName(def(u))).join(', ');
  fx.push({ kind: 'notice', title: t('sim.starTitle', { stars, title: stageTitle(id, stars) }), body: opens ? t('sim.starBody', { list: opens }) : t('sim.starBodyNone'), tone: 'good', ...(stars === 3 && stageDef(id).next ? { chime: true } : { fanfare: true }) });
  // The third star chimes: the SK card that follows is its payoff, so two cards do not land together (decisions/popup-pileup.md).
  first(s, fx, 'star');
  if (stars === 3 && stageDef(id).next) {
    s.stage.sk = 'offered';
    fx.push(skNotice(s));
  }
  s.lastNovelty = s.month;
}

/** The SK can only be accepted once the next stage is marked playable in the data. */
export const canPromote = (s: GameState): boolean => {
  const next = currentStage(s).next;
  return s.stage.stars[s.stage.current] === 3 && !!next && STAGES.some((d) => d.id === next && d.playable === true);
};

/** Accepting the SK raises the stage and grows the map (see promote in grow.ts). */
export function acceptSK(s: GameState, fx: Fx = [], path?: 'kelurahan'): boolean {
  if (!canPromote(s)) return false;
  // The Kelurahan promotion is where the player picks a path. Kelurahan is the default.
  if (currentStage(s).next === 'kelurahan') s.stage.path = path ?? 'kelurahan';
  promote(s, fx);
  delete s.stage.sk;
  return true;
}

export function declineSK(s: GameState): void {
  if (s.stage.stars[s.stage.current] === 3) s.stage.sk = 'declined';
}

export function reofferSK(s: GameState): void {
  if (s.stage.sk === 'declined') s.stage.sk = 'offered';
}
