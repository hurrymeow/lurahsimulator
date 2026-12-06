import { keepPromise } from './requests';
import { noteProblem } from './problems';
import { realisasiBanjir } from './realisasi';
import { afterEventStaff, ensureStaff, permitQueue } from './staff';
import { STAT_MAX } from '../data/staff';
import { eModLabel, eOutcome, eResult, t, type Key } from '../i18n';
import { BANJIR_HIT_CHANCE, BANJIR_MAX_PROTECT, BANJIR_PROTECT_PER_LEVEL, BANJIR_SABAR, EVENTS, POPUP_CHANCE, MIN_REPEAT_GAP, POPUP_GAP, REPAIR_FRACTION, eventDef, type EventChoice, type EventDef, type EventOutcome as OutcomeDef } from '../data/events';
import { STAGE_EVENTS } from '../data/higher';
import { rupiah } from '../format';
import { activeCombos } from './combos';
import { def, isCover } from './content';
import { gateOpen } from './gate';
import { LOMBA } from '../data/lomba';
import { GRACE_WEEKS, WEEKS_PER_MONTH, WEEKS_PER_YEAR, inMonths, monthOfYear, weekOfYear } from './calendar';
import { banjirCut, wacanaNoReceipt } from './kel';
import type { StageEventChoice } from '../data/higher';
import { gain, type Fx } from './gain';
import { VIRAL_REPAIR_AT } from './projects';
import { EVENT_STAGE_COST, EVENT_SWING_PRICE, IURAN } from './balance';
import { chance, rand } from './rng';
import { population, price } from './state';
import { buildingIncome, buildingUpkeep } from './tick';
import type { Building, CheckResult, GameState, Resources, Staff } from './types';

/** What the kampung nets in a month: building income less upkeep, plus iuran. Prices that follow it never fall behind the economy. */
export function monthlyNet(s: GameState): number {
  return s.buildings.reduce((n, b) => n + buildingIncome(s, b) - buildingUpkeep(s, b), population(s) * IURAN);
}

/** Rupiah worth `months` of net income, floored at a small base so a poor kampung still sees a number. */
export function incomeShare(s: GameState, months: number): number {
  return Math.round((months * Math.max(monthlyNet(s), price(s, 500_000))) / 1000) * 1000;
}

/** The free first option of the event a choice belongs to. */
const FREE = new Map<EventChoice, EventChoice>();
function freeOf(c: EventChoice): EventChoice | undefined {
  if (!FREE.size) for (const e of [...EVENTS, ...STAGE_EVENTS]) for (const x of e.choices) FREE.set(x, e.choices[0]);
  return FREE.get(c);
}

export function eventCost(s: GameState, c: EventChoice): { rupiah: number; orangDalam: number } {
  const base = c.cost?.rupiah ? price(s, c.cost.rupiah) : 0;
  const scaled = c.cost?.incomeMonths ? incomeShare(s, c.cost.incomeMonths) : 0;
  // A paid side keeps its weight as the kampung grows: from the Kelurahan on it costs at least a share of a month's income,
  // and Orang Inside costs more (EVENT_STAGE_COST). A free side stays free.
  const stage = EVENT_STAGE_COST[s.stage.current as keyof typeof EVENT_STAGE_COST] ?? EVENT_STAGE_COST.rt;
  const floor = base || scaled ? (stage.months ? incomeShare(s, stage.months) : 0) : 0;
  // And the Popularitas it buys over the free option has a price too (EVENT_SWING_PRICE).
  const rate = EVENT_SWING_PRICE[s.stage.current as keyof typeof EVENT_SWING_PRICE] ?? 0;
  const swing = base || scaled ? (c.res?.sabar ?? 0) - (freeOf(c)?.res?.sabar ?? 0) : 0;
  const bought = rate && swing > 0 ? incomeShare(s, rate * swing) : 0;
  return { rupiah: Math.max(base, scaled, floor, bought), orangDalam: (c.cost?.orangDalam ?? 0) * stage.od };
}

export function checkChoice(s: GameState, c: EventChoice): CheckResult {
  const cost = eventCost(s, c);
  const missing: string[] = [];
  if (cost.rupiah > 0 && s.res.rupiah < cost.rupiah) missing.push(t('sim.moneyGap', { amt: rupiah(cost.rupiah - s.res.rupiah), cost: rupiah(cost.rupiah) }));
  if (cost.orangDalam > 0 && s.res.orangDalam < cost.orangDalam) missing.push(t('sim.needODn', { n: cost.orangDalam, have: Math.floor(s.res.orangDalam) }));
  return missing.length ? { ok: false, missing } : { ok: true };
}

export function banjirProtection(s: GameState): number {
  const levels = s.buildings.filter((b) => b.def === 'biopori' && b.status === 'active').reduce((n, b) => n + b.level, 0);
  const combos = activeCombos(s).reduce((n, a) => n + (a.combo.banjirProtect ?? 0), 0);
  // Kerja Bakti makes the biopori work harder for a while.
  const boost = s.modifiers.filter((m) => m.target === 'biopori').reduce((m, x) => m * x.incomeMult, 1);
  return Math.min(BANJIR_MAX_PROTECT, levels * BANJIR_PROTECT_PER_LEVEL * boost + combos + banjirCut(s) + realisasiBanjir(s));
}

/** Lapangan doubles the Lomba Agustusan prizes. The 17 Agustus combos add more. */
export function agustusMult(s: GameState): number {
  let m = s.buildings.some((b) => b.def === 'lapangan' && b.status === 'active') ? 2 : 1;
  for (const a of activeCombos(s)) m *= a.combo.agustusMult ?? 1;
  return m;
}

function eligible(s: GameState, e: EventDef): boolean {
  const w = e.when;
  if (w.chance <= 0) return false;
  if (w.minMonth !== undefined && s.month < w.minMonth) return false;
  if (w.maxMonth !== undefined && s.month > w.maxMonth) return false;
  if (w.minStars !== undefined && s.stage.stars.rt < w.minStars) return false;
  // A scheduled event (chance 1) comes on the first week of its month. A random seasonal one (the banjir in the rainy
  // months) can come in any week of its months: when a tick was a month, that was every tick of the season, and
  // keeping it to the first week made it twelve times rarer once ticks became weeks.
  if (w.months && !(w.chance < 1 ? w.months.includes(monthOfYear(s.month)) : inMonths(s.month, w.months))) return false;
  if (w.needs && !s.buildings.some((b) => b.def === w.needs && b.status === 'active')) return false;
  if (w.queue && !s.buildings.some((b) => b.status === 'permit')) return false;
  const last = s.lastEvent?.[e.id];
  // A seasonal random event comes at most once a season: its gap is at least the weeks its months span.
  const season = w.chance < 1 && w.months ? w.months.length * WEEKS_PER_MONTH : 0;
  const gap = w.chance < 1 ? Math.max(w.cooldown ?? 0, MIN_REPEAT_GAP, season) : (w.cooldown ?? 0);
  return !(gap && last !== undefined && s.month - last < gap);
}

function raise(s: GameState, fx: Fx, e: EventDef): void {
  s.pendingEvent = e.id;
  (s.lastEvent ??= {})[e.id] = s.month;
  s.lastNovelty = s.month;
  fx.push({ kind: 'event', eventId: e.id });
}

/** Months since the last random popup. Scheduled events (chance 1) and inspections do not count. */
function sinceRandomPopup(s: GameState): number {
  const times = Object.entries(s.lastEvent ?? {})
    .filter(([id]) => {
      const c = eventDef(id)?.when.chance ?? 0;
      return c > 0 && c < 1;
    })
    .map(([, m]) => m);
  return times.length ? s.month - Math.max(...times) : Infinity;
}

/** Months a random popup keeps clear of any other event, before and after (GAME-DESIGN.md target 6). */
export const EVENT_CLEAR = 3;

/** True when any event just fired or a scheduled one is due within EVENT_CLEAR - 1 months. */
function crowded(s: GameState): boolean {
  const last = Object.values(s.lastEvent ?? {});
  if (last.length && s.month - Math.max(...last) < EVENT_CLEAR) return true;
  // 17 Agustus is a popup too: random events keep clear of the Lomba day, before and after.
  const wk = weekOfYear(s.month);
  const toDay = (LOMBA.dayWeek - wk + WEEKS_PER_YEAR) % WEEKS_PER_YEAR;
  const sinceDay = (wk - LOMBA.dayWeek + WEEKS_PER_YEAR) % WEEKS_PER_YEAR;
  if (s.month + toDay >= LOMBA.fromMonth && (toDay < EVENT_CLEAR || sinceDay < EVENT_CLEAR)) return true;
  for (let k = 1; k < EVENT_CLEAR; k++) {
    // A yearly one on its month, or a one-off (no months list) on the month it first comes due.
    const due = EVENTS.some((e) => e.when.chance >= 1 && (e.when.months ? inMonths(s.month + k, e.when.months) && (e.when.minMonth ?? 0) <= s.month + k : e.when.minMonth === s.month + k && !(s.lastEvent ?? {})[e.id]));
    if (due) return true;
    if (s.inspection && s.inspection.visitAt === undefined && s.inspection.warnAt === s.month + k) return true;
  }
  return false;
}

/**
 * Monthly system: maybe raise an event. At most one per month.
 * Scheduled events (chance 1) always come. Random ones share a pool: at most one popup every POPUP_GAP months,
 * picked by weight, so a longer list adds variety and not more interruptions.
 */
export function eventSystem(s: GameState, fx: Fx): void {
  if (s.pendingEvent || s.lomba?.due) return;
  const all = [...EVENTS, ...STAGE_EVENTS.filter((x) => gateOpen(s, x.gate))].filter((e) => eligible(s, e));
  const scheduled = all.find((e) => e.when.chance >= 1);
  if (scheduled) return raise(s, fx, scheduled);
  // The first banjir comes for sure in its first rainy season, in the first week that keeps clear of other popups:
  // the Selokan unlocks on it (GAME-DESIGN.md "Problem unlocks"). A season is 16 weeks, so there is always room.
  const first = all.find((e) => e.when.firstSure && s.lastEvent?.[e.id] === undefined);
  if (first && !crowded(s)) return raise(s, fx, first);
  const pool = all.filter((e) => e.when.chance < 1);
  if (!pool.length || sinceRandomPopup(s) < POPUP_GAP || crowded(s) || !chance(s, POPUP_CHANCE)) return;
  let roll = rand(s) * pool.reduce((n, e) => n + e.when.chance, 0);
  for (const e of pool) {
    roll -= e.when.chance;
    if (roll <= 0) return raise(s, fx, e);
  }
  raise(s, fx, pool[pool.length - 1]);
}

export interface EventOutcome {
  ok: boolean;
  text: string;
  missing?: string[];
  /** Net change per resource, costs included. */
  delta?: Partial<Resources>;
  /** Timed income modifier the choice started. */
  modifier?: { label: string; incomeMult: number; months: number };
}

function floodDamage(s: GameState, fx: Fx): string {
  // The first flood opens the Selokan, so the fix arrives with the water.
  noteProblem(s, 'banjir');
  const protect = banjirProtection(s);
  const sabarHit = Math.round(BANJIR_SABAR * (1 - protect));
  gain(s, fx, 'sabar', -sabarHit);
  const targets = s.buildings.filter((b) => b.status === 'active' && b.def !== 'rumah' && b.def !== 'parkir' && b.def !== 'biopori' && !isCover(def(b.def)));
  let hit = 0;
  for (const b of targets) {
    if (s.month < GRACE_WEEKS && hit >= 1) break;
    if (chance(s, BANJIR_HIT_CHANCE * (1 - protect))) {
      b.status = 'damaged';
      hit++;
      fx.push({ kind: 'pop', x: b.x, y: b.y, res: 'sabar', amount: -1 });
    }
  }
  const pct = Math.round(protect * 100);
  if (!hit) return t('sim.floodHeld', { pct, sabar: sabarHit });
  return t(hit > 1 ? 'sim.floodN' : 'sim.flood1', { n: hit, pct, sabar: sabarHit, at: VIRAL_REPAIR_AT });
}

/** A signed rupiah change worth `months` of net income. */
function payout(s: GameState, months: number): void {
  const amt = incomeShare(s, months);
  s.res.rupiah += amt;
  if (amt > 0) s.stats.earned += amt;
}

function rollOutcome(s: GameState, list: OutcomeDef[]): OutcomeDef {
  let roll = rand(s) * list.reduce((n, o) => n + o.weight, 0);
  for (const o of list) {
    roll -= o.weight;
    if (roll <= 0) return o;
  }
  return list[list.length - 1];
}

/** Who can be sent: anyone on the staff who is not away, best for the stat first. The card shows three. */
export function sendCandidates(s: GameState, c: EventChoice): Staff[] {
  ensureStaff(s);
  const stat = c.send!.stat;
  return (s.staff ?? []).filter((x) => !x.away).sort((a, b) => b.stats[stat] - a.stats[stat] || a.id - b.id).slice(0, 3);
}

/** The odds of sending this person: base, plus or minus per point of the stat away from 50. */
export const sendChance = (c: EventChoice, x: Staff): number => Math.min(0.95, Math.max(0.05, c.send!.base + (x.stats[c.send!.stat] - 50) * c.send!.perPoint));

function applyOutcome(s: GameState, o: OutcomeDef): void {
  if (o.incomePct) payout(s, o.incomePct);
  // The desks get a push: folders come off the queue, first placed first.
  let stamp = o.stamp ?? 0;
  for (const b of permitQueue(s)) {
    if (stamp <= 0) break;
    const take = Math.min(stamp, Math.max(0, b.timer - 1));
    b.timer -= take;
    stamp -= take;
  }
  if (o.cleanAudit) s.kel.cleanAudits += o.cleanAudit;
  if (o.perWacana) s.res.sabar -= wacanaNoReceipt(s) * o.perWacana;
  for (const [k, v] of Object.entries(o.res ?? {})) s.res[k as 'sabar'] += v as number;
}

export function resolveEvent(s: GameState, fx: Fx, choiceIdx: number, staffId?: number): EventOutcome {
  const e = s.pendingEvent ? eventDef(s.pendingEvent) : undefined;
  const c = e?.choices[choiceIdx];
  if (!e || !c) return { ok: false, text: t('sim.noEvent') };
  const check = checkChoice(s, c);
  if (!check.ok) return { ok: false, text: t('sim.cantAfford'), missing: check.missing };
  const before = { ...s.res };
  const cost = eventCost(s, c);
  s.res.rupiah -= cost.rupiah;
  s.stats.spent += cost.rupiah;
  s.res.orangDalam -= cost.orangDalam;
  if (c.incomePct) payout(s, c.incomePct);
  // Advice: the outcome is rolled now and revealed in the result popup.
  // Sending someone: their stat sets the odds, and a success teaches them a point of it.
  const sent = c.send ? (sendCandidates(s, c).find((x) => x.id === staffId) ?? sendCandidates(s, c)[0]) : undefined;
  let rolled = c.outcomes && !c.send ? rollOutcome(s, c.outcomes) : undefined;
  if (c.send && c.outcomes) {
    const win = !!sent && rand(s) < sendChance(c, sent);
    rolled = c.outcomes[win ? 0 : 1];
    if (win && sent) sent.stats[c.send.stat] = Math.min(STAT_MAX, sent.stats[c.send.stat] + 1);
  }
  // Urusan Pribadi: being sent counts toward a promise to send them, win or lose.
  if (sent) keepPromise(s, sent, 'utus', fx);
  if (rolled) applyOutcome(s, rolled);
  for (const [k, v] of Object.entries(c.res ?? {})) s.res[k as 'sabar'] += v as number;
  if (c.inspectPrep && s.inspection) s.inspection.prep += c.inspectPrep;
  const efx = (c as StageEventChoice).fx;
  if (efx?.letterMult) s.rw.letterMult = { mult: efx.letterMult, until: s.month + (efx.months ?? 1) };
  // One calendar month, and the quarterly ranking that closes it (the event comes in a quarter's last month).
  if (efx?.lombaScoreMult) s.kel.lomba = { mult: efx.lombaScoreMult, until: s.month + (efx.months ?? 1) * WEEKS_PER_MONTH };
  if (efx?.cleanAudit) s.kel.cleanAudits += efx.cleanAudit;
  if (efx?.sabarPerWacanaNoReceipt) {
    const bare = wacanaNoReceipt(s);
    s.res.sabar -= bare * efx.sabarPerWacanaNoReceipt;
    // Showing everything counts as clean only when nothing is missing.
    if (!bare) s.kel.cleanAudits++;
  }
  if (efx?.popReportPct) s.rw.popReport = { pct: efx.popReportPct, until: s.month + (efx.months ?? 1) };
  if (c.modifier) s.modifiers.push({ id: `${e.id}-${s.month}`, label: eModLabel(e, choiceIdx, c.modifier.label), target: c.modifier.target, incomeMult: c.modifier.incomeMult, monthsLeft: c.modifier.months });
  const said = c.special === 'banjir' ? floodDamage(s, fx) : rolled ? eOutcome(e, choiceIdx, c.outcomes!.indexOf(rolled), rolled) : eResult(e, choiceIdx, c);
  // The result names who went and the stat that decided it.
  const text = sent && c.send ? `${t('event.sent', { name: sent.name, stat: t(`staff.stat.${c.send.stat}` as Key), n: sent.stats[c.send.stat] })} ${said}` : said;
  s.pendingEvent = null;
  afterEventStaff(s);
  const delta: Partial<Resources> = {};
  for (const k of Object.keys(before) as (keyof Resources)[]) if (s.res[k] !== before[k]) delta[k] = s.res[k] - before[k];
  const mod = c.modifier && { label: eModLabel(e, choiceIdx, c.modifier.label), incomeMult: c.modifier.incomeMult, months: c.modifier.months };
  return { ok: true, text, delta, modifier: mod };
}

export function repairCost(s: GameState, b: Building): number {
  return s.res.viral >= VIRAL_REPAIR_AT ? 0 : price(s, def(b.def).cost * REPAIR_FRACTION);
}

export function checkRepair(s: GameState, b: Building): CheckResult {
  if (b.status !== 'damaged') return { ok: false, missing: [t('sim.notDamaged')] };
  const cost = repairCost(s, b);
  if (s.res.rupiah >= cost) return { ok: true };
  return { ok: false, missing: [t('sim.repairGap', { amt: rupiah(cost - s.res.rupiah), cost: rupiah(cost), at: VIRAL_REPAIR_AT, have: Math.floor(s.res.viral) })] };
}

export function repair(s: GameState, b: Building): CheckResult {
  const check = checkRepair(s, b);
  if (!check.ok) return check;
  const cost = repairCost(s, b);
  s.res.rupiah -= cost;
  s.stats.spent += cost;
  b.status = 'active';
  return check;
}


/** Every damaged building and cracked path (not Mangkrak, which restarts), cheapest first. */
export const damagedList = (s: GameState): Building[] =>
  s.buildings.filter((b) => b.status === 'damaged').sort((a, b) => repairCost(s, a) - repairCost(s, b));

/** Repairs the damaged list cheapest first, as far as the Rupiah goes. Returns what it fixed and what is left. */
export function repairAll(s: GameState): { fixed: Building[]; left: number; spent: number } {
  const before = s.res.rupiah;
  const fixed: Building[] = [];
  const list = damagedList(s);
  for (const b of list) if (repair(s, b).ok) fixed.push(b);
  return { fixed, left: list.length - fixed.length, spent: before - s.res.rupiah };
}
