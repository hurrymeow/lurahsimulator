import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decide, litSpots, tintSpots, type Card } from './e2e/screen-bot';
import { score } from './e2e/screen-bot-score';
import { setLang, t } from '../src/i18n';
import { addBuilding, newGame } from '../src/sim/state';

const card = (name: string, o: Partial<Card> = {}): Card => ({ name, locked: false, owned: 0, ...o });

describe('screen-only bot', () => {
  it('the player never touches the debug handle or the sim state', () => {
    const src = readFileSync('tests/e2e/screen-bot.ts', 'utf8');
    expect(src).not.toMatch(/pakrt|\.evaluate\(\(\) => .*\.s\b/);
    expect(src).not.toMatch(/from '\.\.\/\.\.\/src\/sim\/(state|tick|stages|save)'/);
  });

  it('decides from text only', () => {
    setLang('en');
    expect(decide({ goal: 'Goal: build your first Rumah', rows: [] }, [card('Rumah')])).toMatchObject({ kind: 'build', name: 'Rumah' });
    expect(decide({ goal: 'Goal: build your first Rumah', rows: [] }, [card('Rumah', { locked: true })])).toMatchObject({ kind: 'wait' });
    expect(decide({ goal: 'Goal: Warung opens soon', rows: [] }, [card('Warung')])).toMatchObject({ kind: 'wait' });
    expect(decide({ goal: 'Goal: accept your SK', rows: [] }, [])).toMatchObject({ kind: 'sk' });
    expect(decide({ goal: 'Goal: reach 25 residents', rows: [] }, [card('Rumah')])).toMatchObject({ kind: 'cant-tell' });
    expect(decide({ goal: '', rows: [] }, [])).toMatchObject({ kind: 'cant-tell' });
  });

  it('waits for a locked building the goal names instead of building another', () => {
    setLang('en');
    const screen = { goal: '', rows: ['Kantor RT, Pos Ronda'] };
    expect(decide(screen, [card('Kantor RT', { locked: true }), card('Pos Ronda', { owned: 1 })])).toMatchObject({
      kind: 'wait',
      why: 'saving for: Kantor RT',
    });
    expect(decide(screen, [card('Kantor RT'), card('Pos Ronda', { owned: 1 })])).toMatchObject({ kind: 'build', name: 'Kantor RT' });
  });

  it('builds another combo piece, not a Rumah the how-to line names, when every piece is owned apart', () => {
    for (const lang of ['en', 'id'] as const) {
      setLang(lang);
      const rows = [t('goal.how.residents'), t('goal.comboPieces', { pieces: 'Sawah, Kebun Sayur, Rumah Makan' })];
      const cards = [card('Rumah', { owned: 12 }), card('Sawah', { owned: 1 }), card('Kebun Sayur', { owned: 1 }), card('Rumah Makan', { owned: 1 })];
      expect(decide({ goal: 'combo Pasar Pagi', rows }, cards)).toMatchObject({ kind: 'build', name: 'Sawah' });
    }
  });

  it('saves for the second of a pair the combo line names twice, instead of building a Rumah', () => {
    setLang('en');
    const rows = [t('goal.how.residents'), t('goal.comboPieces', { pieces: 'Wifi Tower, Wifi Tower' })];
    const cards = [card('Rumah', { owned: 15 }), card('Wifi Tower', { owned: 1, locked: true })];
    expect(decide({ goal: 'Goal: combo Perang Kuota', rows }, cards)).toMatchObject({ kind: 'wait', why: 'saving for: Wifi Tower' });
    expect(decide({ goal: 'Goal: combo Perang Kuota', rows }, [card('Rumah', { owned: 15 }), card('Wifi Tower', { owned: 1 })])).toMatchObject({ kind: 'build', name: 'Wifi Tower' });
  });

  it('upgrades a combo piece the line wants at a level, once it owns one', () => {
    for (const lang of ['en', 'id'] as const) {
      setLang(lang);
      const rows = [t('goal.how.residents'), t('goal.comboPieces', { pieces: `Kebun Sayur, ${t('combo.atLevel', { name: 'Warung Sembako', n: 2 })}` })];
      const owned = [card('Rumah', { owned: 12 }), card('Kebun Sayur', { owned: 1 }), card('Warung Sembako', { owned: 1 })];
      expect(decide({ goal: 'combo Sayur Segar', rows }, owned)).toMatchObject({ kind: 'upgrade', name: 'Warung Sembako' });
      // Not owned yet: build it first.
      const none = [card('Rumah', { owned: 12 }), card('Kebun Sayur', { owned: 1 }), card('Warung Sembako')];
      expect(decide({ goal: 'combo Sayur Segar', rows }, none)).toMatchObject({ kind: 'build', name: 'Warung Sembako' });
    }
  });

  it('waits instead of tapping an upgrade whose button was just off', () => {
    setLang('en');
    const rows = [t('goal.how.residents'), t('goal.comboPieces', { pieces: `Kebun Sayur, ${t('combo.atLevel', { name: 'Warung Sembako', n: 2 })}` })];
    const owned = [card('Rumah', { owned: 12 }), card('Kebun Sayur', { owned: 1 }), card('Warung Sembako', { owned: 1 })];
    const off = new Set(['Warung Sembako']);
    expect(decide({ goal: 'combo Sayur Segar', rows }, owned, new Map(), new Set(), new Set(), off)).toMatchObject({ kind: 'wait' });
    expect(decide({ goal: 'combo Sayur Segar', rows }, owned, new Map(), new Set(), new Set(), new Set())).toMatchObject({ kind: 'upgrade', name: 'Warung Sembako' });
  });

  it('builds another piece beside an already upgraded one instead of upgrading again', () => {
    setLang('en');
    const rows = [t('goal.how.residents'), t('goal.comboPieces', { pieces: `Kebun Sayur, ${t('combo.atLevel', { name: 'Warung Sembako', n: 2 })}` })];
    const owned = [card('Rumah', { owned: 12 }), card('Kebun Sayur', { owned: 1 }), card('Warung Sembako', { owned: 1 })];
    expect(decide({ goal: 'combo Sayur Segar', rows }, owned, new Map([['Warung Sembako', 2]]))).toMatchObject({ kind: 'build', name: 'Kebun Sayur' });
    expect(decide({ goal: 'combo Sayur Segar', rows }, owned, new Map())).toMatchObject({ kind: 'upgrade', name: 'Warung Sembako' });
  });

  it('builds each apart combo piece once more beside the upgraded one, then turns to the other lines', () => {
    setLang('en');
    const pieces = t('goal.comboPieces', { pieces: `Kebun Sayur, ${t('combo.atLevel', { name: 'Warung Sembako', n: 2 })}` });
    const rows = [pieces, t('goal.how.residents')];
    const owned = [card('Rumah', { owned: 12 }), card('Kebun Sayur', { owned: 1 }), card('Warung Sembako', { owned: 1 })];
    const up = new Map([['Warung Sembako', 2]]);
    expect(decide({ goal: 'combo Sayur Segar', rows }, owned, up, new Set())).toMatchObject({ kind: 'build', name: 'Kebun Sayur', near: 'Warung Sembako' });
    // The Warung the line wants at level 2 is never built again: a new one starts at level 1.
    const done = new Set([`${pieces} | Kebun Sayur`]);
    expect(decide({ goal: 'combo Sayur Segar', rows }, owned, up, done)).toMatchObject({ kind: 'build', name: 'Rumah' });
  });

  it('finds road-fed tiles by how far they brighten when a card is picked', () => {
    // A 10 x 6 grid of cells: a 3 x 3 patch moved 0.53 of the way to white (road-fed), another 0.2 (free only).
    const cols = 10;
    const ratios = new Array(60).fill(0);
    for (const [x0, y0, v] of [[1, 1, 0.53], [6, 1, 0.2]] as const) for (let y = y0; y < y0 + 3; y++) for (let x = x0; x < x0 + 3; x++) ratios[y * cols + x] = v;
    expect(litSpots([...ratios, cols], { x: 0, y: 0 })).toEqual([[15, 15]]);
  });

  it('builds a second Wifi Tower beside the first when the combo names it twice', () => {
    setLang('en');
    const rows = [t('goal.comboPieces', { pieces: 'Wifi Tower, Wifi Tower' })];
    expect(decide({ goal: 'combo Perang Kuota', rows }, [card('Wifi Tower', { owned: 2 })], new Map(), new Set())).toMatchObject({ kind: 'build', name: 'Wifi Tower', near: 'Wifi Tower' });
  });

  it('does not take Rumah for a piece of Rumah Makan', () => {
    setLang('en');
    const pieces = t('goal.comboPieces', { pieces: `Pohon Rindang, ${t('combo.atLevel', { name: 'Rumah Makan', n: 2 })}` });
    const rows = [pieces, t('goal.how.residents')];
    const owned = [card('Rumah', { owned: 30 }), card('Pohon Rindang', { owned: 1 }), card('Rumah Makan', { owned: 1 })];
    const done = new Set([`${pieces} | Pohon Rindang`, `${pieces} | Rumah Makan`]);
    const a = decide({ goal: 'combo Kafe Taman', rows }, owned, new Map([['Rumah Makan', 2]]), done);
    expect(a).toMatchObject({ kind: 'build', name: 'Rumah' });
    expect(a).not.toHaveProperty('near');
  });

  it('scores a checkpoint by whether a star line moved', () => {
    const a = newGame(1);
    const b = structuredClone(a);
    expect(score('cant-tell', a, b).verdict).toBe('cant-tell');
    expect(score('build', a, b).verdict).toBe('wrong');
    addBuilding(b, 'rumah', 3, 3, 'active');
    b.residents.push(...structuredClone(a.residents).slice(0, 2));
    expect(score('build', a, b).verdict).toBe('right');
    const waiting = structuredClone(a);
    addBuilding(waiting, 'rumah', 3, 3, 'permit');
    expect(score('wait', waiting, structuredClone(waiting)).verdict).toBe('right');
    expect(score('wait', a, structuredClone(a)).verdict).toBe('wrong');
  });

  it('passes over a new building that found no road-fed tile, and turns to the next name', () => {
    setLang('en');
    const screen = { goal: 'Goal: reach 55 residents', rows: ['★ 55 residents (have 52)', 'How: build Rumah for homes', 'Next step: PAUD attracts residents'] };
    const cards = [card('PAUD'), card('Rumah', { owned: 20 })];
    expect(decide(screen, cards, new Map(), new Set(), new Set())).toMatchObject({ kind: 'build', name: 'PAUD' });
    expect(decide(screen, cards, new Map(), new Set(), new Set(['PAUD']))).toMatchObject({ kind: 'build', name: 'Rumah' });
  });

  it('scores a wait the player could not afford as right', () => {
    const a = newGame(1);
    const b = structuredClone(a);
    expect(score('wait', a, b, true)).toEqual({ verdict: 'right', reason: 'saving: could not afford the named building' });
    expect(score('build', a, b, true).verdict).toBe('wrong');
  });
  it('taps a gold patch that came with the building in hand, not stray gold', () => {
    // A 10 x 10 cell bitmap (6px cells), the column count last, as goldCells returns it.
    const grid = (on: (x: number, y: number) => boolean): number[] => [...Array.from({ length: 100 }, (_, i) => (on(i % 10, Math.floor(i / 10)) ? 1 : 0)), 10];
    const field = (_x: number, y: number): boolean => y === 9; // a yellow field along the edge, there before and after
    const before = grid(field);
    const after = grid((x, y) => field(x, y) || (x >= 2 && x <= 4 && y >= 2 && y <= 4) || (x === 8 && y === 1));
    const spots = tintSpots(before, after, { x: 100, y: 200 });
    expect(spots[0]).toEqual([100 + 3.5 * 6, 200 + 3.5 * 6]);
    expect(spots.every(([x, y]) => x < 100 + 5 * 6 && y < 200 + 5 * 6)).toBe(true);
    expect(tintSpots(before, before, { x: 0, y: 0 })).toEqual([]);
  });
});
