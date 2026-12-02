import { afterEach, describe, expect, it } from 'vitest';
import { COMBOS } from '../src/data/combos';
import { cellOrigin } from '../src/sim/area';
import { promote } from '../src/sim/grow';
import { COMBO_HINT_MONTH, easiestCombo, nextStep, shortGoal } from '../src/sim/nextstep';
import { nextStarChecklist } from '../src/sim/stages';
import { addBuilding, addResident, attractTarget, housing, newGame, population, tilesOf } from '../src/sim/state';
import { GRID_H, GRID_W, setGrid } from '../src/sim/types';
import { runBot } from './scorecard/driver';

afterEach(() => setGrid('rt'));

describe('short goal', () => {
  it('starts with the first house, and never says "reach N residents": the star list does', () => {
    const s = newGame(1);
    if (!s.buildings.some((b) => b.def === 'rumah')) expect(nextStep(s)).toEqual({ kind: 'house', text: 'build your first Rumah' });
    addBuilding(s, 'rumah', 5, 5, 'active');
    const step = nextStep(s);
    expect(step === null || step.kind === 'beds').toBe(true);
    expect(shortGoal(s) ?? '').not.toMatch(/reach/i);
  });

  it('names the easiest combo once it is time and none is found', () => {
    const s = newGame(1);
    addBuilding(s, 'rumah', 5, 5, 'active');
    s.month = COMBO_HINT_MONTH - 1;
    expect(shortGoal(s) ?? '').not.toMatch(/combo/);
    s.month = COMBO_HINT_MONTH;
    expect(shortGoal(s)).toMatch(/^combo \S/);
    s.discovered.push('tongkrongan');
    expect(shortGoal(s) ?? '').not.toMatch(/combo/);
  });

  it('does not name Rapat Malam when every lot in reach of Kantor RT is taken', () => {
    const s = newGame(1);
    const kantor = s.buildings.find((b) => b.def === 'kantorRT')!;
    // Fill every tile the combo's reach covers, even a path (a building may stand over one), so its missing
    // Pos Ronda has nowhere legal to go.
    for (let y = kantor.y - 1; y <= kantor.y + 1; y++) {
      for (let x = kantor.x - 1; x <= kantor.x + 1; x++) {
        if (x === kantor.x && y === kantor.y) continue;
        addBuilding(s, 'rumah', x, y, 'active');
      }
    }
    expect(easiestCombo(s)?.name).not.toBe('Rapat Malam');
  });

  it('does not name a combo whose pieces all stand but can never meet', () => {
    // Pos Ronda, Warung and Wifi each stand, apart. With room to spare the step names Tongkrongan (cost 0: one more copy
    // beside the others closes it). With every other tile taken it must not, or it names it forever (hint, seed 6).
    const s = newGame(1);
    s.discovered = COMBOS.map((c) => c.id).filter((id) => id !== 'tongkrongan');
    while (population(s) < 8) addResident(s); // Wifi wants 8 residents
    addBuilding(s, 'posRonda', 3, 7, 'active');
    addBuilding(s, 'warung', 9, 8, 'active');
    addBuilding(s, 'wifi', 4, 9, 'active');
    expect(easiestCombo(s)?.name).toBe('Tongkrongan');
    expect(easiestCombo(s)?.cost).toBe(0);
    // A building may stand over a plain path, so the paths go too: no tile is left for a fourth piece.
    s.buildings = s.buildings.filter((b) => b.def !== 'jalan');
    const taken = new Set(s.buildings.flatMap((b) => tilesOf(b).map((q) => q.x + q.y * GRID_W)));
    for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) if (!taken.has(x + y * GRID_W)) addBuilding(s, 'rumah', x, y, 'active');
    expect(easiestCombo(s)?.name).not.toBe('Tongkrongan');
  });

  it('names the level a combo piece must reach: Sayur Segar wants a Warung at level 2', () => {
    // The builder's game at week 12 (RT 1★): the step points at Sayur Segar, which needs the Warung upgraded once.
    const out: { s?: import('../src/sim/types').GameState } = {};
    runBot('builder', 1, 12, { out });
    const pick = easiestCombo(out.s!);
    expect(pick?.name).toBe('Sayur Segar');
    expect(pick?.pieces).toBe('Kebun Sayur, Warung Sembako (level 2+)');
  });

  it('says what to wait for while a build is under way', () => {
    const s = newGame(1);
    addBuilding(s, 'rumah', 5, 5, 'active');
    addBuilding(s, 'warung', 6, 5, 'permit').timer = 1;
    expect(shortGoal(s)).toBe('Warung Sembako opens soon');
  });

  it('leads with the combo before beds once the combo is all the star still needs', () => {
    const s = newGame(1);
    for (let i = 0; i < 3; i++) addBuilding(s, 'rumah', 3 + i, 12, 'active');
    while (population(s) < Math.max(10, housing(s))) addResident(s);
    // Full beds would say "build a Rumah", but 10 residents are in: the star waits only on a combo.
    expect(shortGoal(s)).toMatch(/^combo \S/);
  });

  it('says what draws residents when beds are free but nobody comes', () => {
    const s = newGame(1);
    s.discovered.push('rapatMalam');
    for (let i = 0; i < 4; i++) addBuilding(s, 'rumah', 3 + i, 12, 'active');
    while (population(s) < attractTarget(s)) addResident(s);
    expect(population(s)).toBeLessThan(housing(s));
    expect(shortGoal(s)).toMatch(/^.+ draws residents$/);
  });

  it('does not draw a Warung Sembako that is already built', () => {
    const s = newGame(1);
    s.discovered.push('rapatMalam');
    addBuilding(s, 'warung', 8, 12, 'active');
    for (let i = 0; i < 4; i++) addBuilding(s, 'rumah', 3 + i, 12, 'active');
    while (population(s) < attractTarget(s)) addResident(s);
    expect(population(s)).toBeLessThan(housing(s));
    const step = nextStep(s);
    expect(step?.kind === 'draw' && step.text.includes('Warung Sembako')).toBe(false);
  });
});

describe('stempel next step', () => {
  /** A player RW at 0 stars. With `built`, the player has 3 working buildings in Kampung Sebelah, meeting sebelahBuilds. */
  function rw(built: boolean) {
    const s = newGame(1);
    promote(s, []);
    if (built) for (const i of [2, 3, 4]) addBuilding(s, 'warung', cellOrigin(1, 0).x + i, cellOrigin(1, 0).y + 1, 'active', 0);
    return s;
  }

  it('says nothing while the RW star waits on Stempel and no letter is waiting', () => {
    const s = rw(true);
    s.stempel.backlog = 0;
    expect(nextStep(s)).toBeNull();
  });

  it('points at Stempel once letters pile up and the RW star waits only on it', () => {
    const s = rw(true);
    s.stempel.backlog = 4;
    expect(nextStep(s)).toEqual({ kind: 'stempel', text: 'clear letters: run a Calo' });
  });

  it('keeps the old hint when the RW star still needs funded RTs', () => {
    const s = rw(false);
    s.stempel.backlog = 4;
    expect(nextStep(s)?.kind).not.toBe('stempel');
  });
});

describe('RW combo next step', () => {
  it('names an RW combo and its pieces while the RW star still needs one, never Grup Chat Warga at the RW', () => {
    const s = newGame(1);
    promote(s, []);
    s.stage.stars.rw = 1;
    s.res.rupiah = 1e9;
    const step = nextStep(s);
    expect(step?.kind).toBe('rwCombo');
    expect(step?.text).toMatch(/^combo (Pos Siaga|Jalan Ditutup)$/);
    expect(step?.detail).toMatch(/^(First build Balai RW, then place side by side|Place side by side): /);
  });
});

describe('Kampung Sebelah next step', () => {
  it('names Kampung Sebelah\'s first unmet goal while the RW star waits on its stars: houses when it is short of warga', () => {
    const s = newGame(1);
    promote(s, []);
    s.stage.stars.rw = 1;
    s.discovered.push('posSiaga');
    s.res.rupiah = 1e9;
    const lines = nextStarChecklist(s) ?? [];
    expect(lines.find((l) => l.goal.kind === 'sebelahAtStars')?.done).toBe(false);
    expect(lines.find((l) => l.goal.kind === 'rwCombos')?.done).toBe(true);
    expect(nextStep(s)).toEqual({ kind: 'sebelah', text: 'build Rumah in Kampung Sebelah' });
  });
});
