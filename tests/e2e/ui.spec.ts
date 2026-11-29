import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { scanLegibility } from './legibility';
import { countScreen, DENSITY_ALLOW, LIMITS, scanLabelWords, type ScreenCount } from './density';
import { scanCentring } from './vcenter';

/** The project name ends in -id or -en. See playwright.config.ts. */
const lang = (): 'id' | 'en' => (test.info().project.name.endsWith('-en') ? 'en' : 'id');
const WORDS = { id: { play: 'Main', paused: 'Jeda', close: 'Tutup', onOff: /Nyala|Mati/ }, en: { play: 'Play', paused: 'Paused', close: 'Close', onOff: /On|Off/ } };

async function start(page: Page): Promise<void> {
  await page.goto(`/?debug&lang=${lang()}`);
  await passHome(page);
  await page.evaluate(() => document.fonts.ready);
}

/** Taps Start on the home screen, then Continue if there is a save, otherwise New game. */
async function passHome(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
  await page.locator('#home-start').click();
  const cont = page.locator('#home-continue');
  if (await cont.isVisible()) await cont.click();
  else {
    // With no save, Mulai goes straight to naming; with one, it asks Continue or New game first.
    if (await page.locator('#home-new').isVisible()) await page.locator('#home-new').click();
    await page.locator('#home-begin').click();
  }
  await expect(page.locator('#home')).toHaveCount(0);
}

/** Opens a panel the way a player does: Build, Warga and Staf from the bottom dock, the rest from Menu. */
async function openPanel(page: Page, id: string): Promise<void> {
  if (id === 'build' || id === 'warga' || id === 'staff') {
    await page.locator(`#dock-${id}`).click();
    return;
  }
  // The Combo book opens from a button in the Build sheet header.
  if (id === 'combo') {
    await page.locator('#dock-build').click();
    await page.locator('#sheet #combo-open').click();
    return;
  }
  await page.locator('#menu-btn').click();
  await page.locator(`#act-${id}`).click();
}

/** Taps through every queued message. */
async function dismissModals(page: Page): Promise<void> {
  if (await page.locator('#howto').isVisible()) await page.locator('#howtoGo').click();
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    if (!(await page.locator('#modal').isVisible())) {
      // A dismissed card waits 500ms before the next queued card appears,
      // so check the queue before giving up on a hidden modal.
      const queued = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.modalQueue?.length ?? 0);
      if (!queued) return;
      await page.waitForTimeout(650);
      continue;
    }
    seen.push(`${await page.locator('#modal').getAttribute('class')}: ${(await page.locator('#modal h2').first().textContent({ timeout: 1000 }).catch(() => '?'))}`);
    if (await page.locator('#modal .card.event').isVisible()) await page.locator('#modal .card.event .btn').first().click({ timeout: 5000 });
    // Tap the dim corner: the card's own stat icons answer a tap with their name instead of closing the card, and on a slow runner one can sit at the centre.
    else await page.locator('#modal').click({ position: { x: 8, y: 8 }, timeout: 5000 });
    await page.waitForTimeout(650);
  }
  // Twelve cards in a row means one is not going away. Name them, rather than run into the test timeout.
  if (await page.locator('#modal').isVisible()) throw new Error(`cards keep coming: ${seen.join(' | ')}`);
}

/**
 * Dismisses the Sabar tip, the first one a fresh game can hit for certain.
 * A test that is not about tips needs this: a tip can land on the month before a message
 * under test and be shown first, queueing that message behind it.
 */
async function skipTips(page: Page): Promise<void> {
  await page.evaluate(() => {
    const app = (window as unknown as { pakrt: any }).pakrt;
    // An arrival is the Sabar tip's trigger, and the one this fresh game can hit for certain.
    app.s.stats.arrived = 1;
    app.refresh();
  });
  await page.locator('#modal .tap-hint').click();
  await expect(page.locator('#modal')).toBeHidden();
}

/** Runs one month, clearing a random event if it pauses the clock on the way. */
async function runMonth(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
  const event = page.locator('#modal .card.event');
  if (!(await event.isVisible())) return;
  // The first choice is always free, so an event can never soft-lock the test.
  await event.locator('.btn').first().click();
  await page.locator('#modal .tap-hint').click();
}

/** The open pop-up card sits mid-screen with centred text, the same for an event as for its result. */
async function expectCentred(page: Page, where: string): Promise<void> {
  const m = await page.evaluate(() => {
    const card = document.querySelector('#modal .card') as HTMLElement;
    const r = card.getBoundingClientRect();
    return { off: Math.abs(r.top + r.height / 2 - innerHeight / 2), full: r.height >= innerHeight * 0.85, align: getComputedStyle(card.querySelector('p')!).textAlign };
  });
  expect(m.align, `${where} text alignment`).toBe('center');
  if (!m.full) expect(m.off, `${where} is vertically centred`).toBeLessThan(3);
}

/** The coach note must never sit on top of anything it is not pointing at, or on the target itself. */
async function expectCoachClear(page: Page, selectors: string[], where: string): Promise<void> {
  const note = (await page.locator('#coach').boundingBox())!;
  for (const sel of selectors) {
    for (const el of await page.locator(sel).all()) {
      const b = await el.boundingBox();
      if (!b) continue;
      const overlap = b.x < note.x + note.width && b.x + b.width > note.x && b.y < note.y + note.height && b.y + b.height > note.y;
      expect(overlap, `${where}: the note covers ${sel}`).toBe(false);
    }
  }
}

async function expectLegible(page: Page, where: string): Promise<void> {
  const problems = await scanLegibility(page);
  expect(problems, `${where}\n${problems.map((p) => `${p.rule}: "${p.text}" (${p.detail})`).join('\n')}`).toEqual([]);
}

/** Fills the kampung with content so every panel has real text in it. */
async function seed(page: Page): Promise<void> {
  await page.evaluate(() => {
    // A busy kampung makes most tips due at once. None of these tests is about tips, and tapping through them
    // all is slow on a CI runner, so they are marked seen first.
    (window as unknown as { pakrtTips: { seeAll: () => void } }).pakrtTips.seeAll();
    const app = (window as unknown as { pakrt: any }).pakrt;
    const s = app.s;
    s.res.rupiah = 1_234_567_890;
    s.month = 14;
    const add = (def: string, x: number, y: number, status = 'active', level = 1) =>
      s.buildings.push({ uid: s.nextUid++, def, x, y, level, status, timer: 2, invested: 3_000_000, placedAt: 0 });
    add('warung', 2, 3); add('posRonda', 3, 3); add('wifi', 4, 3);
    add('indomaret', 2, 5, 'mangkrak'); add('alfamart', 3, 5, 'permit'); add('biopori', 5, 5, 'building'); add('warung', 6, 7, 'damaged');
    s.ranking.push({ year: 1, us: 90, them: 80, won: true }, { year: 2, us: 100, them: 130, won: false });
    add('parkir', 1, 3);
    for (let i = 0; i < 6; i++) app.s.residents.push({ id: s.nextResidentId++, name: 'Mbak Rizki Putri', job: 'none', pensiun: 0, fake: 0, arrived: 0 });
    app.runTick();
    app.runTick();
  });
  await dismissModals(page);
  // Anything still due (a tip added later, or a queued card) is drained here, or it lands mid-test and swallows a tap (seen at 430px).
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
    if (!(await page.locator('#modal').isVisible())) break;
    await dismissModals(page);
  }
}

test.describe('opener', () => {
  test('the goal shows one goal, expands to the next star on tap, and names the first combo at minute 4', async ({ page }) => {
    await start(page);
    const goal = page.locator('#goal');
    await expect(goal.locator('.goal-now')).toBeVisible();
    // The closed line is one plain goal: a label, no star, no have and need.
    const closed = (await goal.locator('.goal-text').textContent())!;
    expect(closed).toMatch(lang() === 'id' ? /^Target: / : /^Goal: /);
    expect(closed).not.toMatch(/★|punya|\bhave\b|goals? left|target lagi/);
    // Next star hides behind a tap on the goal line.
    await expect(goal.locator('.goal-star')).toBeHidden();
    // The How to play card is still up in this test, so press the line directly.
    await goal.locator('.goal-now').dispatchEvent('click');
    await expect(goal.locator('.goal-star')).toBeVisible();
    await expect(goal.locator('.goal-now')).toHaveAttribute('aria-expanded', 'true');
    // Opened, it lists each unmet goal for the next star with have and need.
    await expect(goal.locator('.goal-row').first()).toContainText({ id: 'punya', en: 'have' }[lang()]);
    // The first unmet goal says how to reach it; tapping another goal moves the how-to line there.
    await expect(goal.locator('.goal-how')).toHaveCount(1);
    await expect(goal.locator('.goal-how')).toContainText({ id: 'Caranya:', en: 'How:' }[lang()]);
    const goals = goal.locator('button.goal-row');
    if ((await goals.count()) > 1) {
      const first = (await goal.locator('.goal-how').textContent())!;
      await goals.nth(1).dispatchEvent('click');
      await expect(goals.nth(1)).toHaveAttribute('aria-expanded', 'true');
      await expect(goal.locator('.goal-how')).not.toHaveText(first);
    }
    expect(await scanLegibility(page)).toEqual([]);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.month = 30;
      app.s.discovered = [];
      app.refresh();
    });
    await expect(goal.locator('.goal-now')).toContainText('combo');
    // The longest line must sit inside the screen with no clipping.
    const box = (await goal.boundingBox())!;
    const vw = page.viewportSize()!.width;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vw);
    const text = goal.locator('.goal-text');
    expect(await text.evaluate((el) => getComputedStyle(el).textOverflow)).not.toBe('ellipsis');
    const lines = await text.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(lines).toBeLessThanOrEqual(2);
    expect(await scanLegibility(page)).toEqual([]);
    // Opening any sheet closes the list, so it never floats over the sheet.
    await expect(goal.locator('.goal-now')).toHaveAttribute('aria-expanded', 'true');
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.openStats());
    await expect(goal.locator('.goal-star')).toBeHidden();
    await expect(goal.locator('.goal-now')).toHaveAttribute('aria-expanded', 'false');
  });

  test('a new game walks the first Rumah, shows the goal, and Got it ends it', async ({ page }) => {
    await page.goto(`/?debug&coach&lang=${lang()}`);
    await passHome(page);
    await page.evaluate(() => document.fonts.ready);
    // A new game opens straight on the welcome note, with no How to play card first.
    await expect(page.locator('#howto')).toBeHidden();
    // The goal sits under the Emas bar from the first frame.
    await expect(page.locator('#goal')).toBeVisible();
    await expect(page.locator('#goal')).toContainText(/\d/);
    await expect(page.locator('#coach')).toBeVisible();
    // The opener points straight at Build in the bottom dock.
    await expect(page.locator('#dock-build')).toHaveClass(/coach-pulse/);
    // The note sits right above the bottom bar, next to the Build button it points at.
    const note = (await page.locator('#coach').boundingBox())!;
    const buildBox = (await page.locator('#dock-build').boundingBox())!;
    expect(buildBox.y - (note.y + note.height)).toBeLessThan(40);
    expect(buildBox.y - (note.y + note.height)).toBeGreaterThanOrEqual(0);
    await expectLegible(page, 'opener, Build step');
    await page.locator('#dock-build').click();
    const rumah = page.locator('#sheet .card-btn', { hasText: /Rumah/ }).first();
    await expect(rumah).toHaveClass(/coach-pulse/);
    // On a short phone Rumah sits below the fold of the Housing list. The note must not point at a card nobody can see.
    await expect(rumah).toBeInViewport({ ratio: 1 });
    await expectCoachClear(page, ['#sheet .tabs', '#sheet > p', '#sheet .card-btn.coach-pulse'], 'Pick step');
    await expectLegible(page, 'opener, Pick step');
    await rumah.click();
    await expect(page.locator('#coach')).toBeVisible();
    const box = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x - 1, k.y + 2);
    });
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect(page.locator('#place-ok')).toHaveClass(/coach-pulse/);
    await expectCoachClear(page, ['#place-ok', '#place-cancel'], 'Place step');
    await page.locator('#place-ok').click();
    await expect(page.locator('#coach-skip')).toHaveText(lang() === 'en' ? 'Got it' : 'Paham');
    await page.locator('#coach-skip').click();
    await expect(page.locator('#coach')).toBeHidden();
    // Got it stays dismissed: the note does not come back on the next check.
    await page.waitForTimeout(800);
    await expect(page.locator('#coach')).toBeHidden();
  });

  test('on a desktop the opener note sits inside the game column', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/?debug&coach&lang=${lang()}`);
    await passHome(page);
    await expect(page.locator('#coach')).toBeVisible();
    const note = (await page.locator('#coach').boundingBox())!;
    const col = (await page.locator('#app').boundingBox())!;
    expect(note.x).toBeGreaterThanOrEqual(col.x);
    expect(note.x + note.width).toBeLessThanOrEqual(col.x + col.width);
    // The arrow still points at Build.
    const build = (await page.locator('#dock-build').boundingBox())!;
    const ax = await page.locator('#coach').evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--ax')));
    expect(Math.abs(note.x + ax + 12 - (build.x + build.width / 2))).toBeLessThan(30);
  });

  test('the first month passes without a pop-up over the opener', async ({ page }) => {
    await page.goto(`/?debug&coach&lang=${lang()}`);
    await passHome(page);
    await expect(page.locator('#coach')).toBeVisible();
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
    await expect(page.locator('#modal')).toBeHidden();
    await expect(page.locator('#coach')).toBeVisible();
  });

  test('the opener has no Skip and taps outside the step do nothing', async ({ page }) => {
    await page.goto(`/?debug&coach&lang=${lang()}`);
    await passHome(page);
    await expect(page.locator('#coach')).toBeVisible();
    await expect(page.locator('#coach-skip')).toBeHidden();
    // Build step: another dock button does nothing.
    await page.locator('#dock-warga').click({ force: true });
    await expect(page.locator('#sheet')).toBeHidden();
    await page.locator('#dock-build').click();
    await expect(page.locator('#sheet .card-btn').first()).toBeVisible();
    // Housing step: a different tab does nothing.
    await page.locator('#sheet .tab:not([data-tab="housing"])').first().click({ force: true });
    await expect(page.locator('#sheet .card-btn', { hasText: /Rumah/ }).first()).toBeVisible();
    // Rumah step: another card, the info button and the sheet's close button do nothing (UI.md rule 10).
    const rumah = page.locator('#sheet .card-btn', { hasText: /Rumah/ }).first();
    await expect(rumah).toHaveClass(/coach-pulse/);
    const other = page.locator('#sheet .card-btn:not(.coach-pulse)');
    if (await other.count()) await other.first().click({ force: true });
    await page.locator('#sheet .build-info').first().click({ force: true });
    await page.locator('#sheet .sheet-head .btn-icon').last().click({ force: true });
    await expect(rumah).toBeVisible();
    await expect(page.locator('#place-ok')).toBeHidden();
    await rumah.click();
    // Tile step: the top-row speed control does nothing until the house is placed.
    const speed = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.speed);
    const before = await speed();
    await page.locator('#speed-btn').click({ force: true });
    expect(await speed()).toBe(before);
    await expect(page.locator('#coach')).toBeVisible();
  });
});

test.describe('tips', () => {
  test('a mechanic is taught once, on tap, with no way to switch the rest off', async ({ page }) => {
    const RANKED = { id: 'Waktunya rapor.', en: 'Report card time.' }[lang()];
    await start(page);
    await page.locator('#howtoGo').click();
    await expect(page.locator('#modal')).toBeHidden();
    // Banjir has fired: its tip waits for a tap, with no timer.
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.s.lastEvent = { banjir: 0 };
      a.refresh();
    });
    await expect(page.locator('#modal .card h2')).toHaveText({ id: 'Musim hujan datang.', en: 'Rainy months are coming.' }[lang()]);
    await expectLegible(page, 'tip');
    await page.waitForTimeout(1500);
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#modal .tap-hint').click();
    await expect(page.locator('#modal')).toBeHidden();
    // Seen once, never again, even after a reload.
    await page.reload();
    await passHome(page);
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.s.lastEvent = { banjir: 0 };
      // The first yearly ranking is the report card tip's trigger, not the month.
      a.s.ranking.push({ year: 1, us: 90, them: 80, won: true });
      a.refresh();
    });
    // One tip at a time: tap through whatever is due until the report card tip.
    for (let i = 0; i < 6; i++) {
      await expect(page.locator('#modal')).toBeVisible();
      if ((await page.locator('#modal .card h2').textContent()) === RANKED) break;
      await page.locator('#modal .tap-hint').click();
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
    }
    await expect(page.locator('#modal .card h2')).toHaveText(RANKED);
    await expect(page.locator('#modal .tip-skip')).toHaveCount(0);
    await page.locator('#modal .tap-hint').click();
    await expect(page.locator('#modal')).toBeHidden();
    // The rest still come, each on its own tap.
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.s.stats.arrived = 1;
      a.refresh();
    });
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#modal .tap-hint').click();
    await expect(page.locator('#modal')).toBeHidden();
  });
});

test.describe('combo tutorial', () => {
  test('the first shop names a combo to build, and the first combo points at the Combo list', async ({ page }) => {
    const HEAD = { id: 'Tetangga saling membantu.', en: 'Neighbours help each other.' }[lang()];
    const SAVED = { id: 'Combo tersimpan.', en: 'Combo saved.' }[lang()];
    await start(page);
    await page.locator('#howtoGo').click();
    // Opening a shop is the trigger, not the month.
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      const k = a.s.buildings.find((b: any) => b.def === 'kantorRT');
      a.s.buildings.push({ uid: a.s.nextUid++, def: 'warung', x: k.x - 1, y: k.y + 3, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      a.refresh();
    });
    const head = page.locator('#modal .card h2');
    for (let i = 0; i < 6; i++) {
      await expect(page.locator('#modal')).toBeVisible();
      if ((await head.textContent()) === HEAD) break;
      await page.locator('#modal .tap-hint').click();
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
    }
    await expect(head).toHaveText(HEAD);
    // The body names the combo and its pieces, and the picture row shows them joined by "+".
    await expect(page.locator('#modal .card')).toContainText('combo');
    expect(await page.locator('#modal .pics img').count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator('#modal .tip-skip')).toHaveCount(0);
    await expectLegible(page, 'combo tip');
    await page.locator('#modal .tap-hint').click();
    await expect(page.locator('#modal')).toBeHidden();
    // The combo is made: the next tip says where it is kept.
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.s.discovered.push('tongkrongan');
      a.refresh();
    });
    await expect(head).toHaveText(SAVED);
    await expect(page.locator('#modal .tip-skip')).toHaveCount(0);
    await expectLegible(page, 'combo saved tip');
    await page.locator('#modal .tap-hint').click();
    await expect(page.locator('#modal')).toBeHidden();
    await openPanel(page, 'combo');
    await expect(page.locator('#sheet')).toBeVisible();
  });
});

test.describe('population and houses', () => {
  test('the Build screen names both levers, and a house placed by hand fills up', async ({ page }) => {
    const POP_LINE = { en: /want to live here/, id: /ingin tinggal di sini/ }[lang()];
    const HOUSES = { en: 'Houses 3', id: 'Menampung 3' }[lang()];
    const ATTRACTS = { en: 'Attracts new residents', id: 'Menarik warga baru' }[lang()];
    await start(page);
    await dismissModals(page);
    await page.locator('#dock-build').click();
    await expect(page.locator('#sheet')).toContainText(POP_LINE);
    // The card shows the beds as a house icon and a number; the detail spells out both levers.
    const row = page.locator('#sheet .build-row', { hasText: /Rumah/ }).first();
    await expect(row.locator('.card-house')).toHaveText('3');
    await row.locator('.build-info').click();
    await expect(page.locator('#sheet')).toContainText(HOUSES);
    await expect(page.locator('#sheet')).toContainText(ATTRACTS);
    await expectLegible(page, 'Build with population numbers');
    await page.locator('#build-place').click();

    const box = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      // The map opens centred on the Kantor RT. The tile below-left of it touches the starting path, so the house works.
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x - 1, k.y + 2);
    });
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect(page.locator('#place-ok')).toBeEnabled();
    await page.locator('#place-ok').click();

    const before = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.residents.length);
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.runTick();
      a.runTick();
    });
    const after = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.residents.length);
    expect(after, 'a new house brings residents in').toBeGreaterThan(before);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.buildings.filter((b: any) => b.def === 'rumah').length)).toBe(3);
  });

  test('the tip fires when growth stalls and explains both levers once', async ({ page }) => {
    const TIP = { en: 'Beds and a reason.', id: 'Tempat dan alasan.' }[lang()];
    await start(page);
    await page.locator('#howtoGo').click();
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.runTick();
      a.runTick();
    });
    // "Fill the houses" comes first; tap through tips until this one is up.
    for (let i = 0; i < 8; i++) {
      if (!(await page.locator('#modal').isVisible())) {
        await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
        await page.waitForTimeout(50);
        continue;
      }
      if ((await page.locator('#modal .card h2').textContent()) === TIP) break;
      await page.locator('#modal .tap-hint').click();
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
      await page.waitForTimeout(50);
    }
    await expect(page.locator('#modal .card h2')).toHaveText(TIP);
    await expect(page.locator('#modal .pics')).toBeVisible();
    // The picture row says "beds" in words, not in an icon nobody can read.
    await expect(page.locator('#modal .pics')).toContainText(lang() === 'en' ? '3 beds' : '3 tempat');
    await expectLegible(page, 'houses tip');
    await page.locator('#modal .tap-hint').click();
    await expect(page.locator('#modal')).toBeHidden();
  });

  test('the Pop chip shows the live numbers', async ({ page }) => {
    const POP_LINE = { en: /want to live here/, id: /ingin tinggal di sini/ }[lang()];
    await start(page);
    await dismissModals(page);
    await page.locator('#chip-pop').click();
    await expect(page.locator('#modal .exp')).toBeVisible();
    await expect(page.locator('#modal .card p').first()).toContainText(POP_LINE);
    await expectLegible(page, 'pop explain card');
  });
});

test.describe('first wins', () => {
  test('the first house, resident and star each get a legible label that never blocks taps', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    for (const what of ['house', 'resident', 'star'] as const) {
      await page.evaluate((w) => (window as unknown as { pakrt: any }).pakrt.handleFx([{ kind: 'first', what: w }]), what);
      const tag = page.locator('.first-burst');
      await expect(tag).toBeVisible();
      await page.waitForTimeout(500);
      expect(await scanLegibility(page), `first ${what}`).toEqual([]);
      expect(await tag.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
      await tag.evaluate((el) => el.remove());
    }
  });
});

test.describe('how to play', () => {
  test('shows on first launch, is legible, pauses the game, and stays dismissed', async ({ page }) => {
    await start(page);
    await expect(page.locator('#howto')).toBeVisible();
    await expectLegible(page, 'how to play');
    await expect(page.locator('#howto .steps li')).toHaveCount(2);
    await page.locator('#howtoGo').scrollIntoViewIfNeeded();
    await page.locator('#howtoGo').click();
    await expect(page.locator('#howto')).toBeHidden();
    await page.reload();
    await passHome(page);
    await expect(page.locator('#howto')).toBeHidden();
    await page.locator('#menu-btn').click();
    await page.locator('#act-howto').click();
    await expect(page.locator('#howto')).toBeVisible();
    expect(await page.locator('#howto .steps li').count()).toBeGreaterThan(5);
    // The Menu guide is an index: every body waits behind its heading.
    for (const body of await page.locator('#howto .how-body').all()) await expect(body).toBeHidden();
    const firstRow = page.locator('#howto .how-row').first();
    await firstRow.click();
    await expect(page.locator('#howto .how-body').first()).toBeVisible();
    await expect(firstRow).toHaveAttribute('aria-expanded', 'true');
    await expectLegible(page, 'how to play guide, one step open');
    const speed = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.speed);
    expect(speed).toBe(0);
    await page.locator('#howtoGo').click();
    const after = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.speed);
    expect(after).toBe(1);
  });
});

test.describe('events, ranking, settings', () => {
  test('the year end shows the price banner card with a reason, legible', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await skipTips(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.month = 47;
      app.runTick();
    });
    // The year end can also bring the quarter report and other cards: tap through until the banner shows.
    const banner = page.locator('#modal .card.price-banner');
    // Cards wait for a quiet moment, so give each one time to land.
    for (let i = 0; i < 20 && !(await banner.isVisible()); i++) {
      await page.waitForTimeout(500);
      if (await banner.isVisible()) break;
      if (await page.locator('#modal .card.event').isVisible()) await page.locator('#modal .card.event .btn').first().click();
      else if (await page.locator('#modal').isVisible()) await page.locator('#modal').click({ position: { x: 8, y: 8 } });
    }
    await expect(banner).toBeVisible();
    await expect(banner.locator('h2')).toContainText(lang() === 'en' ? 'NOTICE: Cost of living up' : 'PERHATIAN: Biaya hidup naik');
    await expectLegible(page, 'price banner');
  });

  test('yearly report card is legible, pauses the game and dismisses on tap', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    // An arrival on the month before the report can show a tip first, so the loop below taps tips away.
    await skipTips(page);
    await seed(page);
    const title = (n: number) => ({ id: `Laporan triwulan ${n}`, en: `Quarter ${n} report` })[lang()];
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.month = 10;
      // Last quarter earned far more, so income is down: the chip shows the amount with a falling arrow, never a minus.
      app.s.quarter = { count: 0, earned: app.s.stats.earned, residents: app.s.residents.length, res: { ...app.s.res }, prevIncome: 1e15, net: {} };
    });
    // Two months to the quarter end. A tip or event can open between ticks, and WebKit shows it a frame later than
    // Chromium, so tick, then clear whatever modal is up (an event takes its free first choice), until the report lands.
    for (let i = 0; i < 40 && !(await page.locator('#modal .card.report-card').isVisible()); i++) {
      // Clear what is open: an event takes its free first choice, a tip is tapped away. A card with neither stays; the tick still runs.
      const choice = page.locator('#modal .card.event .btn').first();
      if (await choice.isVisible()) await choice.click();
      // Never tap the report itself away: it can land between the first check and this tap.
      const tap = page.locator('#modal .card:not(.report-card) .tap-hint');
      if (await tap.isVisible()) await tap.click();
      if ((await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.month)) < 12) {
        await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
      }
      await page.waitForTimeout(300);
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
    }
    await expect(page.locator('#modal .card.report-card')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#modal .card h2')).toHaveText(title(1));
    await expect(page.locator('#modal .report-grade')).toBeVisible();
    await expect(page.locator('#modal .outcome-mod', { hasText: '☆' })).toBeVisible();
    await expect(page.locator('#modal .outcome-chip').first()).toBeVisible();
    await expect(page.locator('#modal .outcome-chip .outcome-value').first()).toHaveText(/^▼ [^-]/);
    await expectLegible(page, 'report card');
    const before = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.month);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.month)).toBe(before);
    await page.locator('#modal .tap-hint').click();
    await expect(page.locator('#modal .card.report-card')).toBeHidden();
  });

  test('every event shows prices in one piece, and every result row names its resource', async ({ page }) => {
    // 25 events at about 40s on a good runner. Shared runners hit the 60s default.
    test.slow();
    await start(page);
    await dismissModals(page);
    await skipTips(page);
    await seed(page);
    const ids = ['guntingPita', 'banjir', 'cabai', 'kecamatan', 'kecamatanTertib', 'kecamatanSehat', 'kecamatanDigital', 'partTime', 'cctv', 'kkn', 'startupPilot', 'hajatan', 'pasarMalam', 'sisaAnggaran', 'magang', 'pungli', 'pangkalanOjol', 'lesGratis', 'padam', 'rapatWarga', 'hibah', 'lombaKampung', 'truckSampah', 'lubangViral', 'sembako', 'pbb', 'festivalKuliner'];
    for (const id of ids) {
      await page.evaluate((i) => {
        const app = (window as unknown as { pakrt: any }).pakrt;
        app.speed = 0;
        app.s.res.rupiah = 1e9;
        app.s.res.orangDalam = 50;
        app.s.pendingEvent = i;
        app.showEvent();
      }, id);
      const card = page.locator('#modal .card.event');
      await expect(card).toBeVisible();
      for (const price of await card.locator('.price').all()) {
        // A price on two lines would split the number from its word.
        expect(await price.evaluate((el) => el.getClientRects().length), `${id} price wraps`).toBe(1);
      }
      await expectLegible(page, `event ${id}`);
      await card.locator('.btn').last().click();
      for (const chip of await page.locator('#modal .outcome-chip').all()) {
        // A stat word is now an icon that carries the name in aria-label, with the number beside it (UI.md rule 6).
        const name = chip.locator('.outcome-name');
        const word = ((await name.textContent())?.trim() || (await name.locator('[data-stat]').first().getAttribute('aria-label'))) ?? '';
        expect(word, `${id} result row has no word`).toBeTruthy();
      }
      await expectLegible(page, `result of ${id}`);
      await page.locator('#modal .tap-hint').click();
      await expect(page.locator('#modal')).toBeHidden();
    }
  });

  test('an event right after a tip is centred, not left at the bottom', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.modal({ title: 'Tip', body: 'A tip', tone: 'info', tip: { pics: null, skip: () => {} } });
      app.s.pendingEvent = 'cabai';
      app.showEvent();
    });
    await expect(page.locator('#modal .card.event')).toBeVisible();
    await expectCentred(page, 'event after a tip');
  });

  for (const id of ['guntingPita', 'banjir', 'cabai', 'kecamatan', 'kecamatanTertib', 'kecamatanSehat', 'kecamatanDigital', 'kerjaBakti', 'musimPindahan', 'pendataanWarga', 'partTime', 'padam', 'hibah']) {
    for (const broke of [false, true]) {
      test(`event ${id}${broke ? ' while broke' : ''} is legible and has a free choice`, async ({ page }) => {
        await start(page);
        await dismissModals(page);
        await page.evaluate(([eventId, poor]) => {
          const app = (window as unknown as { pakrt: any }).pakrt;
          if (poor) { app.s.res.rupiah = 0; app.s.res.orangDalam = 0; }
          app.s.pendingEvent = eventId;
          app.showEvent();
        }, [id, broke] as const);
        await expect(page.locator('#modal .card.event')).toBeVisible();
        // Events are Inem's: her portrait brings them.
        await expect(page.locator('#modal .card.event .inem-head')).toBeVisible();
        await expectLegible(page, `event ${id}`);
        await expectCentred(page, `event ${id}`);
        // The cost shows once, as a number and icon, never also spelled out in the label.
        for (const label of await page.locator('#modal .card.event .btn').allInnerTexts()) expect(label, `event ${id} choice`).not.toMatch(/Orang (Inside|Dalam)/);
        // The game is paused until a choice is made, and the first choice always works.
        const before = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.month);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.month)).toBe(before);
        await page.locator('#modal .card.event .btn').first().click();
        // The outcome is a tap-to-dismiss popup with the stat changes.
        await expect(page.locator('#modal .card h2')).toHaveText({ id: 'Hasil kejadian', en: 'Event result' }[lang()]);
        if (id !== 'banjir' && !id.startsWith('kecamatan')) await expect(page.locator('#modal .outcome-chip, #modal .outcome-mod').first()).toBeVisible();
        await expectLegible(page, `outcome ${id}`);
        await expectCentred(page, `outcome ${id}`);
        await page.locator('#modal .tap-hint').click();
        await expect(page.locator('#modal')).toBeHidden();
        expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.pendingEvent)).toBeNull();
        await expectLegible(page, `after event ${id}`);
      });
    }
  }

  test('a pending event comes back after a reload, once the home screen is passed, never on top of it', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.pendingEvent = 'cabai';
      app.save();
    });
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.waitForTimeout(800);
    await expect(page.locator('#home')).toBeVisible();
    await expect(page.locator('#modal')).toBeHidden();
    await passHome(page);
    await expect(page.locator('#modal .card.event')).toBeVisible();
  });

  test('stats sheet shows the ranking history and Indonesia Emas', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-stats').click();
    await expect(page.locator('#sheet')).toContainText('Kampung Sebelah');
    await expect(page.locator('#sheet')).toContainText('Indonesia Emas 2045');
    await expectLegible(page, 'stats with ranking');
    // The explainers wait behind one tap.
    await expect(page.locator('#sheet .stats-how p').first()).toBeHidden();
    await page.locator('#sheet .stats-how summary').click();
    await expect(page.locator('#sheet .stats-how p').first()).toBeVisible();
    await expectLegible(page, 'stats explainers open');
    // The 2045 meter shows Sejahtera, a whole percent.
    await expect(page.locator('#emas-value')).toHaveText(/^\d{1,3}%$/);
  });

  test('developer mode loads a seeded RW game after a second tap', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    const rw = page.locator('#sheet [data-seed="rw"]');
    await rw.scrollIntoViewIfNeeded();
    await rw.click();
    await expect(rw).toHaveClass(/btn-danger/);
    await expect(page.locator('#sheet')).toBeVisible();
    await expectLegible(page, 'developer seed armed');
    await rw.click();
    await expect(page.locator('#sheet')).toBeHidden();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pakrt.save') ?? '{}'));
    expect(saved.stage.current).toBe('rw');
    expect(saved.stage.stars.rt).toBe(3);
  });

  test('developer mode loads a seeded Kecamatan game after a second tap', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    const kec = page.locator('#sheet [data-seed="kec"]');
    await kec.scrollIntoViewIfNeeded();
    await kec.click();
    await expect(kec).toHaveClass(/btn-danger/);
    await kec.click();
    await expect(page.locator('#sheet')).toBeHidden();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pakrt.save') ?? '{}'));
    expect(saved.stage.current).toBe('kecamatan');
  });

  test('every setting flips, saves, and leaves the game readable', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    const toggles = page.locator('#sheet .toggle');
    expect(await toggles.count()).toBe(5);
    for (let i = 0; i < 5; i++) {
      const t = toggles.nth(i);
      const before = await t.getAttribute('aria-checked');
      await t.click();
      expect(await t.getAttribute('aria-checked')).not.toBe(before);
      await expect(t).toContainText(WORDS[lang()].onOff);
    }
    await expectLegible(page, 'settings toggled');
    await page.locator('.sheet-head .btn-icon').click();
    await expectLegible(page, 'game with every setting flipped');
    await page.reload();
    await passHome(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    const saved = await page.locator('#sheet .toggle').evaluateAll((els) => els.map((e) => e.getAttribute('aria-checked')));
    expect(saved.length).toBe(5);
  });

  test('volume sliders start audio on first tap and persist', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    const music = page.locator('#sheet input.slider').nth(0);
    const sfx = page.locator('#sheet input.slider').nth(1);
    await expect(music).toHaveValue('50');
    await expect(sfx).toHaveValue('100');
    await music.fill('20');
    await sfx.fill('0');
    await expectLegible(page, 'settings with volume sliders');
    await page.reload();
    await passHome(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    await expect(page.locator('#sheet input.slider').nth(0)).toHaveValue('20');
    await expect(page.locator('#sheet input.slider').nth(1)).toHaveValue('0');
  });

  test('defaults to Bahasa Indonesia, switches live to English, and remembers the choice', async ({ page }) => {
    test.skip(lang() !== 'id', 'runs once, with no ?lang override');
    await page.goto('/?debug');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await passHome(page);
    await dismissModals(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('#place-ok')).toHaveAttribute('aria-label', 'Pasang');
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    await page.locator('#sheet [data-lang="en"]').click();
    await expect(page.locator('#sheet .sheet-head h2')).toHaveText('Settings');
    await expect(page.locator('#sheet [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true');
    await expectLegible(page, 'settings after switching to English');
    await page.locator('.sheet-head .btn-icon').click();
    await expect(page.locator('#place-ok')).toHaveAttribute('aria-label', 'Place');
    await expect(page.locator('#pause-btn')).toHaveAttribute('aria-label', 'Pause');
    await page.reload();
    await passHome(page);
    await expect(page.locator('#place-ok')).toHaveAttribute('aria-label', 'Place');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('large text and high contrast stay legible on busy panels', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.settings.largeText = true;
      app.settings.highContrast = true;
      app.applySettings();
    });
    await expectLegible(page, 'large text main');
    await page.locator('#menu-btn').click();
    await expectLegible(page, 'large text menu');
    await page.locator('.sheet-head .btn-icon').click();
    for (const id of ['build', 'warga', 'wacana', 'combo']) {
      await openPanel(page, id);
      await expectLegible(page, `large text ${id}`);
      await page.locator('.sheet-head .btn-icon').click();
    }
  });

  test('with effects off the game still plays and shows numbers', async ({ page }) => {
    // Each month can bring a card to tap away, so this runs close to the 60s limit on a busy CI runner.
    test.slow();
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.settings.effects = false;
      app.applySettings();
    });
    for (let i = 0; i < 12; i++) {
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
      await dismissModals(page);
      if (await page.locator('#modal .card.event .btn').first().isVisible()) await page.locator('#modal .card.event .btn').first().click();
      await dismissModals(page);
    }
    await expectLegible(page, 'effects off');
  });
});

test.describe('slim HUD and one menu', () => {
  test('main screen has only pause, speed and Menu buttons', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const ids = await page.evaluate(() =>
      [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length && b.id !== 'ticker').map((b) => b.id),
    );
    // Top: play, speed and the resources. The goal line only expands the next star. On phones tall enough for the
    // satellite view, its fold button belongs to it. Bottom: the dock.
    const sat = (page.viewportSize()?.height ?? 0) > 640 ? ['cs-sat-toggle'] : [];
    expect(ids).toEqual(['pause-btn', 'speed-btn', 'chip-rupiah', 'chip-sabar', 'chip-orangDalam', 'chip-viral', 'chip-pop', 'goal-now', ...sat, 'dock-build', 'dock-warga', 'dock-staff', 'menu-btn']);
    const hud = (await page.locator('#hud').boundingBox())!;
    expect(hud.height).toBeLessThanOrEqual(80);
  });

  test('tapping a resource chip explains it and the card dismisses on tap', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    for (const id of ['rupiah', 'sabar', 'orangDalam', 'viral', 'pop']) {
      await page.locator(`#chip-${id}`).click();
      await expect(page.locator('#modal .exp')).toBeVisible();
      await expect(page.locator('#modal .exp-row')).toHaveCount(3);
      // The card title keeps the stat's word beside the big icon: the one word-plus-icon legend.
      if (id !== 'pop') await expect(page.locator('#modal .card h2')).not.toHaveText('');
      await expectLegible(page, `${id} explain card`);
      await page.locator('#modal').click();
      await expect(page.locator('#modal')).toBeHidden();
    }
    await expect(page.locator('#chip-pop img')).toBeVisible();
    await expect(page.locator('#chip-sabar')).not.toContainText(/Sabar/);
  });

  test('menu and build mode hold game time, then resume; a manual pause stays', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const pk = (fn: string) => page.evaluate(`(() => { const a = window.pakrt; return ${fn}; })()`);
    const badge = page.locator('#auto-pause');
    await expect(badge).toBeHidden();
    expect(await pk('a.running')).toBe(true);

    // A partial month does not survive a popup: opening the menu at 7000ms
    // into an 8000ms month resets it, so closing the menu cannot tick at once.
    await pk('a.acc = 7000');
    await page.locator('#menu-btn').click();
    await expect(badge).toBeHidden();
    expect(await pk('a.running')).toBe(false);
    expect(await pk('a.speed')).toBe(1);
    await page.waitForTimeout(150);
    expect(await pk('a.acc')).toBe(0);
    await page.getByRole('button', { name: WORDS[lang()].close }).click();
    await expect(badge).toBeHidden();
    expect(await pk('a.running')).toBe(true);

    await pk("a.startPlacing('rumah')");
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText(WORDS[lang()].paused);
    expect(await pk('a.running')).toBe(false);
    await pk('a.stopPlacing()');
    await expect(badge).toBeHidden();
    expect(await pk('a.running')).toBe(true);

    await page.locator('#pause-btn').click();
    await page.locator('#menu-btn').click();
    await page.getByRole('button', { name: WORDS[lang()].close }).click();
    expect(await pk('a.speed')).toBe(0);
    expect(await pk('a.running')).toBe(false);
  });

  test('a manual pause shows PAUSED near the bottom and stops the world from moving', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const badge = page.locator('#auto-pause');
    await expect(badge).toBeHidden();
    await page.locator('#pause-btn').click();
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText(WORDS[lang()].paused);
    // Near the bottom of the map, clear of the HUD.
    const box = (await badge.boundingBox())!;
    const stage = (await page.locator('#stage').boundingBox())!;
    expect(box.y).toBeGreaterThan(stage.y + stage.height / 2);
    await expectLegible(page, 'paused pill');
    // The world clock stands still: walkers do not move while paused.
    const where = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.crowd.people.map((p: any) => `${p.fx.toFixed(3)},${p.fy.toFixed(3)}`).join('|'));
    const before = await where();
    await page.waitForTimeout(1200);
    expect(await where()).toBe(before);
    // Build mode shows it too, and play resumes on the play button.
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('rumah'));
    await expect(badge).toBeVisible();
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.stopPlacing());
    await page.locator('#pause-btn').click();
    await expect(badge).toBeHidden();
  });

  test('a popup queued while a sheet is open waits for the sheet to close', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await expect(page.locator('#sheet')).toBeVisible();
    await page.evaluate(() => { (window as unknown as { pakrt: any }).pakrt.modal({ title: 'Queued', body: 'Wait', tone: 'info' }); });
    await page.waitForTimeout(150);
    await expect(page.locator('#modal')).toBeHidden();
    await page.getByRole('button', { name: WORDS[lang()].close }).click();
    await expect(page.locator('#modal')).toBeVisible();
    await expect(page.locator('#modal h2')).toHaveText('Queued');
    await page.locator('#modal').click();
    await expect(page.locator('#modal')).toBeHidden();
  });

  test('a popup queued during a tap waits until the player is idle', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    // Tap first, then queue a card at once: the card must not appear under that tap.
    await page.locator('#speed-btn').click();
    await page.evaluate(() => { (window as unknown as { pakrt: any }).pakrt.modal({ title: 'Queued', body: 'Wait', tone: 'info' }); });
    await page.waitForTimeout(200);
    await expect(page.locator('#modal')).toBeHidden();
    await page.waitForTimeout(600);
    await expect(page.locator('#modal')).toBeVisible();
    await expect(page.locator('#modal h2')).toHaveText('Queued');
    await page.locator('#modal').click();
    await expect(page.locator('#modal')).toBeHidden();
  });

  test('tapping a walker opens their resident sheet, not the tile under them', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#pause-btn').click();
    const info = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const w = app.view.crowd.people.find((p: any) => !p.away && p.id >= 0);
      w.fx = 5.5;
      w.fy = 5.5;
      const g = app.view.project(w.fx, w.fy);
      const r = document.getElementById('map')!.getBoundingClientRect();
      const resident = app.s.residents.find((x: any) => x.id === w.id);
      return { x: r.left + g.x, y: r.top + g.y, name: resident.name };
    });
    await page.mouse.click(info.x, info.y);
    await expect(page.locator('#sheet')).toBeVisible();
    await expect(page.locator('#sheet h2')).toHaveText(info.name);
  });

  test('a walker on a Jalan Setapak blocks only their sprite, the rest of the tile still opens the path', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#pause-btn').click();
    const info = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      // The tile behind the Kantor RT is empty and on screen when the map opens.
      const x = k.x;
      const y = k.y - 1;
      app.s.buildings.push({ uid: app.s.nextUid++, def: 'jalan', x, y, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      const w = app.view.crowd.people.find((p: any) => !p.away && p.id >= 0);
      w.fx = x + 0.5;
      w.fy = y + 0.5;
      w.path = [];
      const c = app.view.tileCentre(x, y);
      const r = document.getElementById('map')!.getBoundingClientRect();
      const t = app.view.tile;
      const resident = app.s.residents.find((p: any) => p.id === w.id);
      return {
        name: resident.name,
        sprite: { x: r.left + c.x, y: r.top + c.y - t * 0.4 },
        // The left corner and the bottom of the diamond, both clear of the sprite.
        side: { x: r.left + c.x - t * 0.6, y: r.top + c.y },
        below: { x: r.left + c.x, y: r.top + c.y + t * 0.35 },
      };
    });
    for (const at of [info.side, info.below]) {
      await page.mouse.click(at.x, at.y);
      await expect(page.locator('#sheet h2')).not.toHaveText(info.name);
      await expect(page.locator('.sheet-head')).toContainText('Jalan Setapak');
      await page.locator('.sheet-head .btn-icon').click();
      await expect(page.locator('#sheet')).toBeHidden();
    }
    await page.mouse.click(info.sprite.x, info.sprite.y);
    await expect(page.locator('#sheet h2')).toHaveText(info.name);
  });

  test('pause toggles and speed cycles 1x, 2x (no 4x)', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const speed = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.speed);
    for (const want of [2, 1, 2]) {
      await page.locator('#speed-btn').click();
      expect(await speed()).toBe(want);
      await expect(page.locator('#speed-btn')).toHaveText(`${want}x`);
    }
    await page.locator('#pause-btn').click();
    expect(await speed()).toBe(0);
    await expect(page.locator('#pause-btn')).toHaveAttribute('aria-label', WORDS[lang()].play);
    await page.locator('#pause-btn').click();
    expect(await speed()).toBe(2);
  });
});

test.describe('text is legible and never cut off', () => {
  test('first screen and welcome message', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await expectLegible(page, 'welcome');
    await dismissModals(page);
    await expectLegible(page, 'main screen');
  });

  test('every panel on a busy kampung', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await expectLegible(page, 'busy main screen');

    await page.locator('#menu-btn').click();
    await expectLegible(page, 'Menu');
    await page.locator('.sheet-head .btn-icon').click();

    const panels = [['build', 'Build'], ['warga', 'Residents'], ['wacana', 'Policies'], ['combo', 'Combo'], ['log', 'Log'], ['stats', 'Ranking'], ['settings', 'Settings']] as const;
    for (const [id, name] of panels) {
      await openPanel(page, id);
      await expect(page.locator('#sheet')).toBeVisible();
      await expectLegible(page, `${name} panel`);
      await page.locator('.sheet-head .btn-icon').click();
    }

    await page.locator('#menu-btn').click();
    await page.locator('#act-stats').click();
    await expectLegible(page, 'Stats panel');
    await page.locator('.sheet-head .btn-icon').click();

    // The toast opens the Log on tap while it shows.
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.toast());
    await page.locator('#ticker').click();
    await expectLegible(page, 'Log panel');
    await page.locator('.sheet-head .btn-icon').click();
  });

  test('building inspector for every status', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    const uids = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.buildings.map((b: any) => b.uid));
    for (const uid of uids) {
      await page.evaluate((u) => (window as unknown as { pakrt: any }).pakrt.inspect(u), uid);
      await expectLegible(page, `inspector uid ${uid}`);
      await page.locator('.sheet-head .btn-icon').click();
    }
  });

  test('placement bar with a blocked tile shows what is missing', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('wifi'));
    const box = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      // The map opens centred on the Kantor RT, so the empty tile behind it is always on screen.
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x, k.y - 1);
    });
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect(page.locator('#place-info .missing li').first()).toBeVisible();
    await expectLegible(page, 'placement with missing requirements');
  });

  test('spots beside a road get the strong tint, and a spot with no road points to the nearest one that has it', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const r = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.rupiah = 50_000_000;
      app.startPlacing('warung');
      // A new game is one RT: 13 tiles wide (RT_W).
      const W = 13;
      const v: Uint8Array = app.view.valid;
      const f: Uint8Array | null = app.view.fed;
      let fed = 0;
      let idle: { x: number; y: number } | null = null;
      for (let k = 0; k < v.length; k++) {
        if (f?.[k]) fed++;
        else if (v[k] && !idle) idle = { x: k % W, y: Math.floor(k / W) };
      }
      if (!idle) return { fed, idle: false, point: null, pointFed: false };
      app.moveGhost(idle, true);
      const p = app.view.pointTo;
      return { fed, idle: true, point: p, pointFed: !!p && !!f?.[p.y * W + p.x] };
    });
    // Spots beside a road that reaches the Kantor are marked for the strong tint.
    expect(r.fed).toBeGreaterThan(0);
    // A spot the building could stand on but where it would sit idle points to a road-fed spot.
    expect(r.idle).toBe(true);
    expect(r.point).not.toBeNull();
    expect(r.pointFed).toBe(true);
    await expect(page.locator('#place-info .warn')).toBeVisible();
    // Done placing: the overlays go with it.
    const cleared = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.stopPlacing();
      return app.view.fed === null && app.view.pointTo === null;
    });
    expect(cleared).toBe(true);
  });

  test('the placement bar turns the building before it is placed, and it keeps that facing', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('warung'));
    const box = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x - 1, k.y + 2);
    });
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect(page.locator('#place-rot')).toBeVisible();
    await expectLegible(page, 'placement bar with rotate');
    await page.locator('#place-rot').click();
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.ghost.flip)).toBe(true);
    await expect(page.locator('#place-ok')).toBeEnabled();
    await page.locator('#place-ok').click();
    const rot = await page.evaluate(() => {
      const s = (window as unknown as { pakrt: any }).pakrt.s;
      return s.buildings.filter((b: any) => b.def === 'warung').map((b: any) => b.rot);
    });
    expect(rot).toEqual([1]);
  });

  test('map tiles stay big enough to tap', async ({ page }) => {
    await start(page);
    const tile = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.tile);
    expect(tile).toBeGreaterThanOrEqual(32);
  });

  test('tapping a tall building above its tile does not open it, only its base does', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const box = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      const c = app.view.tileCentre(k.x, k.y);
      // Aim at the roof, which overlaps the tile behind on screen. Taps ignore the sprite, so this must not open it.
      return { x: c.x, y: c.y - app.view.tile * 0.9 };
    });
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect(page.locator('.sheet-head')).toHaveCount(0);
    await dismissModals(page);
    const base = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x, k.y);
    });
    await page.mouse.click(box.x + base.x, box.y + base.y);
    await expect(page.locator('.sheet-head')).toContainText('Kantor RT');
  });

  test('the click that follows a tap on a building does not close its sheet', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const box = (await page.locator('#map').boundingBox())!;
    const base = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x, k.y);
    });
    const [x, y] = [box.x + base.x, box.y + base.y];
    await page.touchscreen.tap(x, y);
    await expect(page.locator('.sheet-head')).toContainText('Kantor RT');
    // A phone fires the tap's click after pointerup, onto the scrim that has just appeared.
    await page.evaluate(() => document.getElementById('scrim')!.click());
    await page.waitForTimeout(600);
    await expect(page.locator('#sheet')).toBeVisible();
    // A deliberate tap outside, later, still closes it.
    await page.locator('#scrim').click({ position: { x: 5, y: 5 } });
    await expect(page.locator('#sheet')).toBeHidden();
  });

  test('a combo fanfare message', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const s = app.s;
      // A road row hangs off the starting path, so the three shops below it have road access.
      const k = s.buildings.find((b: any) => b.def === 'kantorRT');
      const add = (d: string, x: number, y: number) => s.buildings.push({ uid: s.nextUid++, def: d, x, y, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      for (let i = 0; i < 4; i++) add('jalan', k.x + i, k.y + 3);
      (['warung', 'posRonda', 'wifi'] as const).forEach((d, i) => add(d, k.x + i, k.y + 4));
      app.runTick();
    });
    await expect(page.locator('#modal .fanfare')).toBeVisible();
    await expectLegible(page, 'combo fanfare');
  });

  test('a long idle run never breaks the layout', async ({ page }) => {
    // Each month can bring a card to tap away, so this runs close to the 60s limit on a busy CI runner.
    test.slow();
    await start(page);
    await dismissModals(page);
    for (let i = 0; i < 40; i++) {
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
      await dismissModals(page);
      if (i % 10 === 9) await expectLegible(page, `after ${i + 1} idle months`);
    }
  });
});

test.describe('update', () => {
  test('a waiting version takes the whole home screen, with one button', async ({ page }) => {
    await page.goto(`/?debug&lang=${lang()}`);
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await expect(page.locator('#update-screen')).toBeHidden();
    await page.evaluate(() => (window as unknown as { pakrtUpdate: () => void }).pakrtUpdate());
    await expect(page.locator('#update-screen')).toBeVisible();
    await expect(page.locator('#update-screen .btn')).toHaveCount(1);
    await expect(page.locator('#update-go')).toHaveText(lang() === 'id' ? 'Perbarui sekarang' : 'Update now');
    // Nothing on the home screen is reachable behind it.
    const hit = await page.evaluate(() => {
      const b = document.getElementById('home-start')!.getBoundingClientRect();
      return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#update-screen') !== null;
    });
    expect(hit).toBe(true);
    await expectLegible(page, 'update screen');
  });

  test('during play a version waits quietly: a dot on Menu and an Update tile, never a screen', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => (window as unknown as { pakrtUpdate: () => void }).pakrtUpdate());
    await expect(page.locator('#update-screen')).toBeHidden();
    await expect(page.locator('#menu-btn .update-dot')).toBeVisible();
    const box = (await page.locator('#menu-btn').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    await page.locator('#menu-btn').click();
    await expect(page.locator('#update-tile')).toBeVisible();
    await expectLegible(page, 'menu with update tile');
  });
});
test.describe('home map preview', () => {
  /** The map box spans the screen edge to edge, on the home screen and in game, and the canvas and camera match its size. */
  const fills = async (page: Page, _inGame = false) => {
    const vw = page.viewportSize()!.width;
    const box = (await page.locator('#map').boundingBox())!;
    expect(Math.abs(box.x), 'map left edge').toBeLessThanOrEqual(1);
    expect(Math.abs(box.x + box.width - vw), 'map right edge').toBeLessThanOrEqual(1);
    const cam = await page.evaluate(() => {
      const v = (window as unknown as { pakrt: any }).pakrt.view;
      return { w: v.canvas.width / (window.devicePixelRatio || 1), viewW: v.viewW, panX: v.panX };
    });
    expect(Math.abs(cam.w - box.width), 'canvas width').toBeLessThanOrEqual(1);
    expect(cam.viewW).toBe(cam.w);
    expect(cam.panX).toBeLessThanOrEqual(0);
  };

  /** Fails when a whole edge line of the map canvas is black or empty, where the map should reach. */
  const edges = async (page: Page, where: string) => {
    await page.waitForTimeout(150);
    const dead = await page.evaluate(() => {
      const src = document.getElementById('map') as HTMLCanvasElement;
      const c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(src, 0, 0);
      const { width: w, height: h } = c;
      const lit = (x: number, y: number, dx: number, dy: number, n: number) => {
        const d = ctx.getImageData(x, y, dx || 1, dy || 1).data;
        for (let i = 0; i < n * 4; i += 4) if (d[i + 3] > 0 && d[i] + d[i + 1] + d[i + 2] > 24) return true;
        return false;
      };
      const out: string[] = [];
      if (!lit(0, 0, 1, h, h)) out.push('left');
      if (!lit(w - 1, 0, 1, h, h)) out.push('right');
      if (!lit(0, 0, w, 1, w)) out.push('top');
      if (!lit(0, h - 1, w, 1, w)) out.push('bottom');
      return out;
    });
    expect(dead, `${where}: black map edges`).toEqual([]);
  };

  test('fills the screen on launch and after Start', async ({ page }) => {
    await page.goto(`/?debug&lang=${lang()}`);
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await fills(page);
    await edges(page, 'home');
    await passHome(page);
    await fills(page, true);
    await edges(page, 'in game');
    await dismissModals(page);
    await seed(page);
    await edges(page, 'in game, seeded');
  });

  test('fills the screen in standalone display mode', async ({ page }) => {
    await page.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => (q.includes('display-mode: standalone') ? ({ ...mm(q), matches: true } as MediaQueryList) : mm(q));
    });
    await page.goto(`/?debug&lang=${lang()}`);
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await fills(page);
  });
});
test.describe('walkers and effects', () => {
  /** Walker positions, rounded so idle bobbing does not count as moving. */
  const spots = (page: Page) =>
    page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.crowd.people.map((p: any) => `${p.fx.toFixed(2)},${p.fy.toFixed(2)}`).join(' '));

  /** Sim time stays still (speed 0) while the walkers are let loose, since a pause now freezes them too. */
  const letWalk = `(() => { const a = window.pakrt; a.speed = 0; Object.defineProperty(a, 'running', { get: () => true, configurable: true }); })()`;

  test('residents walk the map and ojol riders join them', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.residents[0].job = 'ojol';
    });
    await page.evaluate(letWalk);
    await page.waitForTimeout(200);
    const people = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.crowd.people);
    expect(people.length).toBeGreaterThan(4);
    expect(people.some((p: { kind: string }) => p.kind === 'ojol')).toBe(true);
    const before = await spots(page);
    await page.waitForTimeout(4500);
    expect(await spots(page)).not.toBe(before);
    // Nobody lingers inside a building. A walker leaving or reaching a door is on its tile for a moment, so a walker only
    // counts if it is inside at two samples a second apart.
    const insideNow = () =>
      page.evaluate(() => {
        const app = (window as unknown as { pakrt: any }).pakrt;
        // The seed can drop a building on a tile the auto-jobs later pave, so a road under a building still counts as a road.
        const paved = new Set(app.s.buildings.filter((b: any) => b.def === 'jalan').map((b: any) => `${b.x},${b.y}`));
        const solid = app.s.buildings.filter((b: any) => !['biopori', 'parkir', 'jalan'].includes(b.def) && !paved.has(`${b.x},${b.y}`));
        return app.view.crowd.people.filter((p: any) => solid.some((b: any) => b.x === Math.floor(p.fx) && b.y === Math.floor(p.fy))).map((p: any) => p.id as number);
      });
    const first = await insideNow();
    await page.waitForTimeout(1000);
    const second = await insideNow();
    expect(first.filter((id: number) => second.includes(id))).toEqual([]);
  });

  test('walkers stay on paths, and a building with no path is marked and idle', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.buildings.push({ uid: app.s.nextUid++, def: 'warung', x: 0, y: 0, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      app.runTick();
    });
    await page.waitForTimeout(4000);
    const r = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const road = new Set(app.s.buildings.filter((b: any) => b.def === 'jalan').map((b: any) => `${b.x},${b.y}`));
      const off = app.view.crowd.people.filter((p: any) => p.kind !== 'ojol' && !road.has(`${Math.floor(p.fx)},${Math.floor(p.fy)}`)).length;
      const w = app.s.buildings.find((b: any) => b.def === 'warung');
      return { off, noRoad: !!w.noRoad, walkers: app.view.crowd.people.length };
    });
    expect(r.walkers).toBeGreaterThan(0);
    expect(r.off).toBe(0);
    expect(r.noRoad).toBe(true);
  });

  test('walkers stand still while paused, manually or by a menu, and walk on after', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    const run = async () => {
      const a = await spots(page);
      await page.waitForTimeout(2500);
      return a !== (await spots(page));
    };
    expect(await run()).toBe(true);
    await page.locator('#pause-btn').click();
    await page.waitForTimeout(150);
    expect(await run()).toBe(false);
    await page.locator('#menu-btn').click();
    await page.waitForTimeout(150);
    expect(await run()).toBe(false);
    await page.getByRole('button', { name: WORDS[lang()].close }).click();
    await page.locator('#pause-btn').click();
    expect(await run()).toBe(true);
  });

  test('reduce motion keeps walkers still and effects off skips particles', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.settings.reduceMotion = true;
      app.applySettings();
      app.speed = 0;
      app.handleFx([{ kind: 'pop', x: 2, y: 3, res: 'rupiah', amount: 900000 }]);
      app.view.pulse();
      app.view.burst(2, 3);
    });
    const before = await spots(page);
    await page.waitForTimeout(1500);
    expect(await spots(page)).toBe(before);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.fx.count)).toBe(0);
  });

  test('a dense Kelurahan map keeps the frame rate', async ({ page, browserName }) => {
    // CDP (CPU throttle, touch points) and the mouse wheel exist only in Chromium; WebKit nightly runs the rest.
    test.skip(browserName !== 'chromium', 'Needs CDP, which only Chromium has.');
    await start(page);
    await dismissModals(page);
    // 6x CPU throttle stands in for a mid-range phone.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const fps = (busy: boolean) =>
      page.evaluate(
        (busy) =>
          new Promise<number>((done) => {
            const app = (window as unknown as { pakrt: any }).pakrt;
            app.speed = 0; Object.defineProperty(app, 'running', { get: () => true, configurable: true });
            app.settings.effects = busy;
            app.applySettings();
            let n = 0;
            const t0 = performance.now();
            const f = (now: number) => {
              n++;
              if (n % 20 === 0) app.handleFx([{ kind: 'pop', x: 4, y: 6, res: 'rupiah', amount: 900000 }]);
              if (now - t0 < 1500) requestAnimationFrame(f);
              else done((n * 1000) / (now - t0));
            };
            requestAnimationFrame(f);
          }),
        busy,
      );
    const best = async (busy: boolean, runs = 3) => {
      let top = 0;
      for (let i = 0; i < runs; i++) top = Math.max(top, await fps(busy));
      return top;
    };
    // A packed RT first, for scale.
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const s = app.s;
      const defs = ['rumah', 'warung', 'posRonda', 'wifi', 'indomaret', 'alfamart', 'biopori'];
      let n = 0;
      const { w, h } = app.rt;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (!((x + y) % 2) && !s.buildings.some((o: any) => o.x === x && o.y === y))
            s.buildings.push({ uid: s.nextUid++, def: defs[n++ % defs.length], x, y, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      for (let i = 0; i < 16; i++) s.residents.push({ id: 900 + i, name: 'Mas Joko', job: i % 3 ? 'none' : 'ojol', pensiun: 0, fake: 0, arrived: 0 });
      s.month = 2;
    });
    const small = await best(false);
    // Then the whole Kelurahan, 4 times the tiles, with the same density.
    const size = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.promote();
      app.promote();
      const s = app.s;
      const defs = ['rumah', 'warung', 'posRonda', 'wifi', 'indomaret', 'alfamart', 'biopori'];
      let n = 0;
      const { w, h } = app.rt;
      for (let y = 0; y < h * 2; y++)
        for (let x = 0; x < w * 2; x++) {
          if ((x + y) % 2) continue;
          const b = { uid: s.nextUid++, def: defs[n++ % defs.length], x, y, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 };
          const hit = s.neighbours.find((nb: any) => Math.floor(x / w) === nb.cx && Math.floor(y / h) === nb.cy);
          if (hit) hit.buildings.push(b);
          else if (!s.buildings.some((o: any) => o.x === x && o.y === y)) s.buildings.push(b);
        }
      // The checkerboard has no paths, but a real kampung is linked: this test is about map size, not the grey no-road draw.
      for (const b of s.buildings) b.noRoad = false;
      return { count: s.buildings.length + s.neighbours.reduce((t: number, nb: any) => t + nb.buildings.length, 0), cells: s.neighbours.length };
    });
    expect(size.cells).toBe(3);
    expect(size.count).toBeGreaterThan(400);
    const big = await best(false);
    const bigBusy = await best(true, 5);
    console.log(`RT ${small.toFixed(0)} fps, Kelurahan ${big.toFixed(0)} fps, Kelurahan with effects ${bigBusy.toFixed(0)} fps`);
    // Only what is on screen costs anything, so 4 times the map must not cost more than 60% of the frames.
    expect(big, `RT ${small.toFixed(0)} fps, Kelurahan ${big.toFixed(0)} fps`).toBeGreaterThan(small * 0.4);
    // The effects overhead is fixed, and the RT test above holds it to 80%. Here it only has to stay in the same league.
    // Shared runners swing this ratio between 0.4 and 0.6, so it takes the best of five and a 0.35 floor.
    expect(bigBusy, `Kelurahan ${big.toFixed(0)} fps, with effects ${bigBusy.toFixed(0)} fps`).toBeGreaterThan(big * 0.35);
  });

  test('a speech bubble is painted after every building and window light', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    // Records the draw order: lit windows (L) and the bubble text (B). Other text (T) is floating numbers, which may sit on top.
    const order = await page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const app = (window as unknown as { pakrt: any }).pakrt;
          app.settings.effects = true;
          app.applySettings();
          app.s.month = 2;
          app.acc = 4800;
          const walker = app.view.crowd.people.find((p: any) => !p.away);
          const log: string[] = [];
          const proto = CanvasRenderingContext2D.prototype as any;
          const { fillRect, fillText, setTransform } = proto;
          proto.setTransform = function (...a: unknown[]) { log.push('F'); return setTransform.apply(this, a); };
          proto.fillRect = function (...a: unknown[]) { if (this.fillStyle === '#fde68a') log.push('L'); return fillRect.apply(this, a); };
          proto.fillText = function (text: string, ...a: unknown[]) { log.push(text === 'Layer check' ? 'B' : 'T'); return fillText.call(this, text, ...a); };
          let n = 0;
          const f = () => {
            walker.say = 'Layer check';
            walker.sayUntil = performance.now() + 5000;
            if (++n < 20) return requestAnimationFrame(f);
            Object.assign(proto, { fillRect, fillText, setTransform });
            done(log);
          };
          requestAnimationFrame(f);
        }),
    );
    expect(order.filter((o) => o === 'B').length, 'a bubble was drawn').toBeGreaterThan(0);
    expect(order.filter((o) => o === 'L').length, 'lit windows were drawn').toBeGreaterThan(0);
    let bubbled = false;
    for (const o of order) {
      if (o === 'F') bubbled = false;
      else if (o === 'B') bubbled = true;
      else if (bubbled && o === 'L') throw new Error(`"${o}" was painted over the speech bubble`);
    }
  });

  test('every overlay is on top at its own centre', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const onTop = (sel: string) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (!el) return 'missing';
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit && el.contains(hit) ? 'ok' : `covered by ${hit?.id || hit?.className || hit?.tagName}`;
      }, sel);
    await page.locator('#menu-btn').click();
    expect(await onTop('#sheet')).toBe('ok');
    await page.getByRole('button', { name: WORDS[lang()].close }).click();
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.explain('rupiah'));
    expect(await onTop('#modal .card')).toBe('ok');
    await page.locator('#modal').click();
    await expect(page.locator('#modal')).toBeHidden();
    for (const sel of ['#hud', '#bottombar', '#menu-btn']) expect(await onTop(sel), sel).toBe('ok');
  });

  test('walkers, particles and night keep the frame rate', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit in the Linux CI container uses software rendering; this FPS threshold is meaningful only in Chromium on the same CI setup.');
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      for (let i = 0; i < 20; i++) app.s.residents.push({ id: 900 + i, name: 'Mas Joko', job: i % 3 ? 'none' : 'ojol', pensiun: 0, fake: 0, arrived: 0 });
    });
    /** Frames per second over 1.5 s at night, with income every 20 frames. busy turns effects on: coins, dust, pulse, tint. */
    const fps = (busy: boolean) =>
      page.evaluate(
        (busy) =>
          new Promise<number>((done) => {
            const app = (window as unknown as { pakrt: any }).pakrt;
            app.settings.effects = busy;
            app.applySettings();
            app.s.month = 2;
            app.acc = 4800;
            let n = 0;
            const t0 = performance.now();
            const f = (now: number) => {
              n++;
              if (n % 20 === 0) {
                app.handleFx([{ kind: 'pop', x: 2, y: 3, res: 'rupiah', amount: 900000 }, { kind: 'built', uid: app.s.buildings[0].uid }]);
                app.view.pulse();
              }
              if (now - t0 < 1500) requestAnimationFrame(f);
              else done((n * 1000) / (now - t0));
            };
            requestAnimationFrame(f);
          }),
        busy,
      );
    // Best of three runs each, interleaved, so one hiccup on a shared CI machine does not decide it.
    let plain = 0;
    let busy = 0;
    for (let i = 0; i < 3; i++) {
      plain = Math.max(plain, await fps(false));
      busy = Math.max(busy, await fps(true));
    }
    // Compared with the same map with effects off, so a slow CI machine does not fail it.
    expect(busy, `effects off ${plain.toFixed(0)} fps, busy ${busy.toFixed(0)} fps`).toBeGreaterThan(plain * 0.8);
  });
});

test.describe('stars', () => {
  test('Menu header shows the stage title and stars, and a tap lists what is missing', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    const head = page.locator('#stage-btn');
    await expect(head).toBeVisible();
    await expect(head).toContainText('☆☆☆');
    await expectLegible(page, 'menu stage header');
    await head.click();
    await expect(page.locator('.checklist > li')).toHaveCount(2);
    await expect(page.locator('.checklist > li').first()).toContainText(/\d/);
    await expectLegible(page, 'star checklist');
  });

  test('the third star chimes as a toast, then the SK card at 3 stars can be declined and asked for again', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const s = (window as unknown as { pakrt: any }).pakrt.s;
      s.stage.stars.rt = 2;
      s.res.sabar = 90;
      s.discovered.push('a', 'b', 'c');
      s.ranking = [{ year: 1, us: 1, them: 0, won: true }, { year: 2, us: 1, them: 0, won: true }];
      const r = s.residents[0];
      for (let i = 0; i < 55; i++) s.residents.push({ ...r, id: 500 + i });
      (window as unknown as { pakrt: any }).pakrt.runTick();
    });
    // The star toasts; the SK is the one card (decisions/popup-pileup.md).
    // Later toasts in the same tick can overwrite the ticker, so read the Log it went to.
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.log.some((n: { title: string }) => n.title.includes('3★')))).toBe(true);
    await expect(page.locator('#modal .card.fanfare h2')).toHaveText(lang() === 'en' ? 'Your SK: Pak RW!' : 'SK-mu: Pak RW!');
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#stage-btn').click();
    await page.locator('#sk-decline').click();
    await expect(page.locator('#sk-reoffer')).toBeVisible();
    await expectLegible(page, 'declined SK');
    await page.locator('#sk-reoffer').click();
    await expect(page.locator('#sk-accept')).toBeEnabled();
  });
});

test.describe('growing map', () => {
  test('at the Kelurahan the yearly Anggaran shows as its own chip, with what is left and the weeks to spend it', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    // The RT has no budget, so no chip.
    await expect(page.locator('#cs-budget')).toBeHidden();
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
      app.promote();
      app.s.kel.budget = 120_000_000;
      app.s.kel.spentBase = app.s.stats.spent;
      app.refresh();
    });
    await dismissModals(page);
    const chip = page.locator('#cs-budget');
    await expect(chip).toBeVisible();
    await expect(chip).toContainText('120jt');
    await expect(chip).toContainText(lang() === 'en' ? 'wk' : 'mgg');
    await expectLegible(page, 'Anggaran chip');
    // A tap says the rule: spend it by December or next year shrinks.
    await chip.click();
    await expect(page.locator('#ticker')).toContainText(lang() === 'en' ? 'December' : 'Desember');
  });

  test('at the Kelurahan neighbours show in the Menu, and funding one works', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
      app.promote();
      app.s.res.rupiah = 50_000_000;
      app.refresh();
    });
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-neighbours').click();
    await expect(page.locator('[data-nb-row]')).toHaveCount(2);
    await expectLegible(page, 'neighbours panel');
    const before = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.neighbours.map((n: any) => n.funded));
    // Each row opens its own detail, where the funding buttons live.
    await page.locator('[data-nb-row]').first().click();
    // The price is on the button before the tap (playtest 2026-11-25: a Dana took Rp 8,6jt unseen).
    // Sheets show "Rp" as the money icon, so the text holds the amount.
    await expect(page.locator('.sheet [data-fund="1"]')).toContainText(/\d(rb|jt)/);
    await expect(page.locator('.sheet [data-fund="6"]')).toContainText(/\d(rb|jt)/);
    await page.locator('.sheet [data-fund="1"]').click();
    const after = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.neighbours.map((n: any) => n.funded));
    expect(after[1]).toBe(before[1] + 1);
    // And the sheet shows what the Dana bought.
    await expect(page.locator('.sheet .nb-banked')).toBeVisible();
    await expectLegible(page, 'neighbours panel after funding');
    // A big Dana banks six builds.
    await page.locator('.sheet [data-fund="6"]').click();
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.neighbours[1].funded)).toBe(before[1] + 7);
    // Auto-dana: one chip cycles Off, 3, 6, 12 and the level is saved on the RT.
    await page.locator('.sheet .nb-auto .btn').click();
    await page.locator('.sheet .nb-auto .btn').click();
    await expect(page.locator('.sheet .nb-auto .btn')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.neighbours[1].autoKeep)).toBe(6);
    await expectLegible(page, 'neighbour detail with auto-dana');
  });

  test('a tap on an AI RT opens the Neighbours panel instead of a build menu', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
      app.promote();
    });
    await dismissModals(page);
    // Bring an RT of RW 2 into view, then tap it.
    const at = await page.evaluate(async () => {
      const v = (window as unknown as { pakrt: any }).pakrt.view;
      const { w, h } = (window as unknown as { pakrt: any }).pakrt.rt;
      const c = v.project(w / 2, h + h / 2);
      v.panBy(v.viewW / 2 - c.x, v.viewH / 2 - c.y);
      // Tap picking reads the last drawn frame, so let one draw after the pan.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const p = v.project(w / 2, h + h / 2);
      return { x: p.x, y: p.y };
    });
    const box = (await page.locator('#map').boundingBox())!;
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect(page.locator('.sheet')).toBeVisible();
    await expect(page.locator('[data-nb-row]')).toHaveCount(2);
  });

  test('every stage opens at full size with the player\'s Kantor RT in view', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    for (const stage of ['rw', 'kelurahan', 'kecamatan']) {
      const got = await page.evaluate(() => {
        const app = (window as unknown as { pakrt: any }).pakrt;
        app.speed = 0;
        app.promote();
        const k = app.s.buildings.find((b: any) => b.def === 'kantorRT') ?? { x: 6, y: 8 };
        const p = app.view.project(k.x, k.y);
        return { stage: app.s.stage.current, scale: app.view.scale, x: p.x, y: p.y, w: app.view.viewW, h: app.view.viewH };
      });
      expect(got.stage).toBe(stage);
      expect(got.scale, stage).toBe(2);
      expect(got.x, stage).toBeGreaterThan(0);
      expect(got.x, stage).toBeLessThan(got.w);
      expect(got.y, stage).toBeGreaterThan(0);
      expect(got.y, stage).toBeLessThan(got.h);
      await dismissModals(page);
    }
  });

  test('at the RW Kampung Sebelah is the player\'s: no Dana, a way to its lots, and builds there send letters', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
      app.s.res.rupiah = 50_000_000;
      app.refresh();
    });
    await expect(page.locator('#modal')).toContainText('Kampung Sebelah');
    await dismissModals(page);
    await openPanel(page, 'neighbours');
    await expect(page.locator('[data-nb-row]')).toHaveCount(1);
    await expect(page.locator('#nb-auto-all')).toHaveCount(0);
    await expectLegible(page, 'neighbours panel at the RW');
    await page.locator('[data-nb-row]').first().click();
    await expect(page.locator('.sheet [data-fund], #nb-visit')).toHaveCount(0);
    await expectLegible(page, 'Kampung Sebelah detail at the RW');
    await page.locator('#nb-goto').click();
    await expect(page.locator('#sheet')).toBeHidden();
    // A Warung on its free lots is placed like at home, and sends letters.
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('warung'));
    const spot = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const n = app.s.neighbours[0];
      const busy = (x: number, y: number) => app.s.buildings.some((b: any) => Math.abs(b.x - x) < 2 && Math.abs(b.y - y) < 2);
      const cx = n.cx * app.rt.w + Math.floor(app.rt.w / 2);
      const cy = Math.floor(app.rt.h / 2);
      for (let r = 2; r < 6; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++)
            if (!busy(cx + dx, cy + dy)) {
              const c = app.view.tileCentre(cx + dx, cy + dy);
              const m = document.getElementById('map')!.getBoundingClientRect();
              if (c.x > 20 && c.y > 80 && c.x < m.width - 20 && c.y < m.height - 80) return { sx: m.left + c.x, sy: m.top + c.y };
            }
      return null;
    });
    expect(spot).not.toBeNull();
    await page.mouse.click(spot!.sx, spot!.sy);
    await expect(page.locator('#place-ok')).toBeEnabled();
    await page.locator('#place-ok').click();
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.stempel.backlog)).toBeGreaterThan(0);
  });

  test('the AI RT tutorial walks RW 2, Menu, Neighbours, Dana and the next ways to help', async ({ page }) => {
    // A game past the first build and the 2nd RT, reopened with the coach on.
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      localStorage.setItem('pakrt.coach', 'done');
      localStorage.setItem('pakrt.coach.rt2', 'done');
      localStorage.setItem('pakrt.tips', JSON.stringify({ seen: ['orang', 'house', 'combo', 'comboFound', 'jobs', 'wacana', 'trouble', 'banjir', 'road', 'ranking', 'letters', 'sebelahStars'] }));
      (window as unknown as { pakrt: any }).pakrt.save();
    });
    await page.goto(`/?debug&coach&lang=${lang()}`);
    await passHome(page);
    await page.evaluate(() => document.fonts.ready);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
      app.promote();
      app.s.res.rupiah = 50_000_000;
      app.refresh();
    });
    // It waits behind the promotion notices.
    await expect(page.locator('#modal')).toBeVisible();
    await expect(page.locator('#coach')).toBeHidden();
    await dismissModals(page);
    // Meet RW 2: the map moves there, and time holds until Got it.
    await expect(page.locator('#coach')).toContainText('RW 2');
    const seen = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const n = app.s.neighbours.find((x: any) => x.run !== 'player');
      const p = app.view.project(n.cx * app.rt.w + app.rt.w / 2, n.cy * app.rt.h + app.rt.h / 2);
      return { dx: Math.abs(p.x - app.view.viewW / 2), dy: Math.abs(p.y - app.view.viewH / 2), w: app.view.viewW, h: app.view.viewH, held: app.held };
    });
    expect(seen.dx).toBeLessThan(seen.w / 3);
    expect(seen.dy).toBeLessThan(seen.h / 3);
    expect(seen.held).toBe(true);
    await expectLegible(page, 'AI RT arrival note');
    await page.locator('#coach-skip').click();
    // The note walks Menu, Neighbours and a row, pointing at each.
    await expect(page.locator('#menu-btn')).toHaveClass(/coach-pulse/);
    await expectCoachClear(page, ['#menu-btn'], 'AI RT menu step');
    await expectLegible(page, 'AI RT menu note');
    await page.locator('#menu-btn').click();
    await expect(page.locator('#act-neighbours')).toHaveClass(/coach-pulse/);
    await expectCoachClear(page, ['#act-neighbours'], 'AI RT neighbours step');
    await expectLegible(page, 'AI RT neighbours note');
    await page.locator('#act-neighbours').click();
    await expect(page.locator('[data-nb-row]').first()).toHaveClass(/coach-pulse/);
    await expectCoachClear(page, ['[data-nb-row]'], 'AI RT row step');
    await expectLegible(page, 'AI RT row note');
    await page.locator('[data-nb-row]').first().click();
    // Dana: the note stays until an RT is funded.
    await expect(page.locator('#sheet [data-fund="1"]')).toHaveClass(/coach-pulse/);
    await expect(page.locator('#coach')).toContainText('Dana');
    await expectCoachClear(page, ['#sheet [data-fund]'], 'AI RT Dana step');
    await expectLegible(page, 'AI RT Dana note');
    await page.locator('#sheet [data-fund="1"]').click();
    await expect(page.locator('#coach')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.neighbours.some((n: any) => n.everFunded))).toBe(true);
    // The other ways to help: a card once the sheet is closed.
    await page.locator('#sheet .sheet-head .btn-icon').last().click();
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
    await expect(page.locator('#modal')).toContainText(lang() === 'en' ? 'Two more ways to help' : 'Dua cara lain membantu');
    await expectLegible(page, 'AI RT help card');
    await dismissModals(page);
    await expect(page.locator('#coach')).toBeHidden();
  });

  test('the 2nd RT tutorial walks arrival, first build, letters and stars', async ({ page }) => {
    // A game past the first build, reopened with the coach on.
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      localStorage.setItem('pakrt.coach', 'done');
      // A player at the RW has met the RT stage's tips.
      localStorage.setItem('pakrt.tips', JSON.stringify({ seen: ['orang', 'house', 'combo', 'comboFound', 'jobs', 'wacana', 'trouble', 'banjir', 'road', 'ranking'] }));
      (window as unknown as { pakrt: any }).pakrt.save();
    });
    await page.goto(`/?debug&coach&lang=${lang()}`);
    await passHome(page);
    await page.evaluate(() => document.fonts.ready);
    await dismissModals(page);
    await expect(page.locator('#coach')).toBeHidden();
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
      app.s.res.rupiah = 50_000_000;
      app.refresh();
    });
    // It waits behind the promotion notice.
    await expect(page.locator('#modal')).toBeVisible();
    await expect(page.locator('#coach')).toBeHidden();
    await dismissModals(page);
    // Arrive: the map moves to Kampung Sebelah, and time holds until Got it.
    await expect(page.locator('#coach')).toContainText('Kampung Sebelah');
    const seen = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const n = app.s.neighbours[0];
      const p = app.view.project(n.cx * app.rt.w + app.rt.w / 2, app.rt.h / 2);
      return { dx: Math.abs(p.x - app.view.viewW / 2), w: app.view.viewW, held: app.held };
    });
    expect(seen.dx).toBeLessThan(seen.w / 3);
    expect(seen.held).toBe(true);
    await expectLegible(page, '2nd RT arrival note');
    await page.locator('#coach-skip').click();
    // First build: the note points at Build, and clears only by building in Kampung Sebelah.
    await expect(page.locator('#dock-build')).toHaveClass(/coach-pulse/);
    await expect(page.locator('#coach-skip')).toBeHidden();
    await expectCoachClear(page, ['#dock-build'], '2nd RT build step');
    await expectLegible(page, '2nd RT build note');
    await page.locator('#dock-build').click();
    await expect(page.locator('#coach')).toBeHidden();
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('warung'));
    await expect(page.locator('#coach')).toContainText('Kampung Sebelah');
    const spot = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const n = app.s.neighbours[0];
      const left = n.cx * app.rt.w;
      const busy = (x: number, y: number) => app.s.buildings.some((b: any) => Math.abs(b.x - x) < 2 && Math.abs(b.y - y) < 2);
      for (let y = 2; y < app.rt.h - 2; y++)
        for (let x = left + 2; x < left + app.rt.w - 2; x++)
          if (!busy(x, y)) {
            const c = app.view.tileCentre(x, y);
            const m = document.getElementById('map')!.getBoundingClientRect();
            if (c.x > 20 && c.y > 100 && c.x < m.width - 20 && c.y < m.height - 160) return { sx: m.left + c.x, sy: m.top + c.y };
          }
      return null;
    });
    expect(spot).not.toBeNull();
    await page.mouse.click(spot!.sx, spot!.sy);
    await expect(page.locator('#place-ok')).toBeEnabled();
    await page.locator('#place-ok').click();
    await expect(page.locator('#coach')).toBeHidden();
    // Letters: the first letter brings its card at the next refresh, as a running clock would.
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
    await expect(page.locator('#modal')).toContainText(lang() === 'en' ? 'Builds here need a stamp' : 'Bangun di sini perlu stempel');
    await expectLegible(page, '2nd RT letters card');
    await dismissModals(page);
    // Stars: the first building to open there brings its card.
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      for (const b of app.s.buildings) if (b.def === 'warung') b.status = 'active';
      app.refresh();
    });
    await expect(page.locator('#modal')).toContainText(lang() === 'en' ? 'earns its own stars' : 'punya bintang sendiri');
    await expectLegible(page, '2nd RT stars card');
    await dismissModals(page);
    // It stays finished after the player has built.
    await expect(page.locator('#coach')).toBeHidden();
  });

  test('at the Kelurahan Kampung Sebelah leaves the Neighbours panel, and RW 2 brings the AI RTs', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const kampung = 'Kampung Sebelah';
    const promote = () => page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
    });
    await promote();
    await expect(page.locator('#modal')).toContainText(kampung);
    await dismissModals(page);
    await promote();
    await expect(page.locator('#modal')).toContainText('RW 2');
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#act-neighbours').click();
    await expect(page.locator('[data-nb-row]')).toHaveCount(2);
    await expect(page.locator('.sheet')).not.toContainText(kampung);
    await expectLegible(page, 'neighbours panel at the Kelurahan');
  });

  test('AI RTs lay Jalan Setapak and their warga walk it, never onto the player lots', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.promote();
      app.promote();
      for (const n of app.s.neighbours) if (n.run !== 'player') n.autoKeep = 6;
      app.s.res.rupiah = 1e9;
      for (let i = 0; i < 18; i++) { app.s.pendingEvent = null; app.runTick(); }
      app.refresh();
    });
    await dismissModals(page);
    const paths = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.neighbours.filter((n: any) => n.run !== 'player').map((n: any) => n.buildings.filter((b: any) => b.def === 'jalan').length));
    for (const n of paths) expect(n).toBeGreaterThan(0);
    // Let a few frames run so the walkers appear and take a step.
    await page.waitForTimeout(1500);
    const walkers = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const rtW = app.rt.w;
      const rtH = app.rt.h;
      return app.view.crowd.people.filter((p: any) => p.id <= -100).map((p: any) => ({ cx: Math.floor(p.fx / rtW), cy: Math.floor(p.fy / rtH) }));
    });
    expect(walkers.length).toBeGreaterThan(0);
    for (const w of walkers) expect(w.cx + w.cy).toBeGreaterThan(0);
  });

  test('an AI RT takes a Kunjungan, Go to RT shows its lots, and the player can build there', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.promote();
      app.promote();
      app.s.res.orangDalam = 5;
      app.s.res.rupiah = 50_000_000;
      app.refresh();
    });
    await dismissModals(page);
    await openPanel(page, 'neighbours');
    await page.locator('[data-nb-row]').first().click();
    // Takeover is retired: no Ambil alih, no Serahkan.
    await expect(page.locator('.sheet [data-takeover], .sheet [data-handback]')).toHaveCount(0);
    await expectLegible(page, 'neighbour detail with Kunjungan');
    const built = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.neighbours[1].buildings.length);
    const before = await built();
    await page.locator('#nb-visit').click();
    expect(await built()).toBeGreaterThan(before);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.res.orangDalam)).toBe(4);
    // A second visit waits a quarter, and says so.
    await expect(page.locator('#nb-visit')).toBeDisabled();
    await expect(page.locator('.sheet')).toContainText(lang() === 'en' ? 'Again in 12 weeks' : 'Lagi dalam 12 minggu');
    // Go to RT closes the sheet and centres the map on the RT.
    await page.locator('#nb-goto').click();
    await expect(page.locator('#sheet')).toBeHidden();
    const centred = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const n = app.s.neighbours[1];
      const p = app.view.project(n.cx * app.rt.w + app.rt.w / 2, n.cy * app.rt.h + app.rt.h / 2);
      return { dx: Math.abs(p.x - app.view.viewW / 2), dy: Math.abs(p.y - app.view.viewH / 2), w: app.view.viewW, h: app.view.viewH };
    });
    expect(centred.dx).toBeLessThan(centred.w / 3);
    expect(centred.dy).toBeLessThan(centred.h / 3);
    // A Warung on a free tile of the AI RT is placed like any other, and is the player's.
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('warung'));
    const spot = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const n = app.s.neighbours[1];
      const busy = (x: number, y: number) => [...app.s.buildings, ...n.buildings].some((b: any) => b.x === x && b.y === y);
      const cx = n.cx * app.rt.w + Math.floor(app.rt.w / 2);
      const cy = n.cy * app.rt.h + Math.floor(app.rt.h / 2);
      for (let r = 2; r < 6; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++)
            if (!busy(cx + dx, cy + dy) && !busy(cx + dx + 1, cy + dy) && !busy(cx + dx, cy + dy + 1)) {
              const c = app.view.tileCentre(cx + dx, cy + dy);
              const m = document.getElementById('map')!.getBoundingClientRect();
              if (c.x > 20 && c.y > 80 && c.x < m.width - 20 && c.y < m.height - 80) return { x: cx + dx, y: cy + dy, sx: m.left + c.x, sy: m.top + c.y };
            }
      return null;
    });
    expect(spot).not.toBeNull();
    await page.mouse.click(spot!.sx, spot!.sy);
    await expect(page.locator('#place-ok')).toBeEnabled();
    await page.locator('#place-ok').click();
    expect(await page.evaluate(({ x, y }) => (window as unknown as { pakrt: any }).pakrt.s.buildings.some((b: any) => b.def === 'warung' && b.x === x && b.y === y), spot!)).toBe(true);
  });
});

test.describe('Lomba Agustusan', () => {
  test('the panitia card opens the panel; on 17 Agustus the mini-games play through to the prizes', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const app = (fn: string) => page.evaluate(`(() => { const a = window.pakrt; return ${fn}; })()`);
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.s.res.rupiah = 50_000_000;
      a.s.res.sabar = 60;
      const k = a.s.buildings.find((b: any) => b.def === 'kantorRT');
      a.s.buildings.push({ uid: a.s.nextUid++, def: 'lapangan', x: k.x - 4, y: k.y + 3, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      a.s.month = 18; // the next tick is week 19, when the panitia forms
      a.s.pendingEvent = null;
      a.runTick();
    });
    // The panitia's card, with a button straight to the panel.
    const open = page.locator('#modal .modal-open[data-open="lomba"]');
    for (let i = 0; i < 12 && !(await open.isVisible()); i++) {
      await page.waitForTimeout(650);
      if (!(await page.locator('#modal').isVisible()) || (await open.isVisible())) continue;
      if (await page.locator('#modal .card.event').isVisible()) await page.locator('#modal .card.event .btn').first().click();
      else await page.locator('#modal').click();
    }
    await expect(open).toBeVisible();
    await expectLegible(page, 'panitia card');
    await open.click();
    await expect(page.locator('#sheet .lomba-contest')).toHaveCount(4);
    for (const id of ['panjatPinang', 'balapKarung', 'makanKerupuk']) await page.locator(`#sheet [data-contest="${id}"] .btn`).click();
    await page.locator('#sheet [data-stage="dangdut"]').click();
    await expect(page.locator('#sheet [data-stage="dangdut"]')).toHaveAttribute('aria-pressed', 'true');
    await expectLegible(page, 'lomba panel');
    await page.locator('.sheet-head .btn-icon').click();
    // Weeks pass to 17 Agustus; then time waits for the day screen.
    for (let i = 0; i < 12; i++) await page.evaluate(() => { const a = (window as unknown as { pakrt: any }).pakrt; a.s.pendingEvent = null; a.runTick(); });
    expect(await app('a.s.lomba.due')).toBe(true);
    const day = page.locator('#lomba-day');
    for (let i = 0; i < 20 && !(await day.isVisible()); i++) {
      await page.waitForTimeout(400);
      if (await page.locator('#modal .card.event').isVisible()) await page.locator('#modal .card.event .btn').first().click();
      else if (await page.locator('#modal').isVisible()) await page.locator('#modal').click();
    }
    await expect(day).toBeVisible();
    await expect(day.locator('.inem-head')).toBeVisible();
    await expectLegible(page, 'lomba day');
    await day.locator('.lomba-go').click();
    // Panjat Pinang: tap when the marker is inside the green band, as a player would.
    await expect(page.locator('#lomba-climb')).toBeVisible();
    await expectLegible(page, 'panjat pinang');
    await page.evaluate(() => new Promise<void>((done) => {
      const step = () => {
        const btn = document.getElementById('lomba-climb') as HTMLButtonElement | null;
        if (!btn) return done();
        const pos = Number(btn.dataset.pos);
        const lo = Number(btn.dataset.lo);
        const hi = Number(btn.dataset.hi);
        if (pos > lo + 0.02 && pos < hi - 0.02) btn.click();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }));
    await expect(day.locator('.lomba-outcome.win')).toBeVisible();
    await day.locator('.lomba-go').click();
    // Balap Karung: tap fast until the race ends. It ends on a timer, so a slow browser (WebKit in CI) may fit fewer
    // than 40 taps; a tap that loses the race to the result page is fine, any other click failure is not.
    const mashBtn = page.locator('#lomba-mash');
    await expect(mashBtn).toBeVisible();
    for (let i = 0; i < 40 && !(await day.locator('.lomba-outcome').count()); i++) {
      try {
        await mashBtn.click({ delay: 0, timeout: 2000 });
      } catch (e) {
        if (!(await day.locator('.lomba-outcome').count())) throw e;
      }
    }
    await expect(day.locator('.lomba-outcome')).toBeVisible({ timeout: 8000 });
    await day.locator('.lomba-go').click();
    // Makan Kerupuk: the odds decide.
    await page.locator('#lomba-roll').click();
    await expect(day.locator('.lomba-outcome')).toBeVisible();
    await day.locator('.lomba-go').click();
    await expect(page.locator('#lomba-done')).toBeVisible();
    await expectLegible(page, 'lomba prizes');
    await page.locator('#lomba-done').click();
    await expect(day).toHaveCount(0);
    expect(await app('a.s.lomba.held')).toBe(true);
    expect(await app('a.s.gigs.includes("agustus")')).toBe(true);
    // Inem's gig card follows (she headlined); after it, time runs again.
    await dismissModals(page);
    expect(await app('a.running')).toBe(true);
  });
});

// Pak Camat's board (docs/plans/camat-board.md, T2): a Menu tile with a count, one sheet, a done goal claims once.
test.describe("Pak Camat's board", () => {
  test('the Menu tile opens the board, and a done goal pays once', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    const od = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.res.orangDalam as number);
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.speed = 0;
      const m = a.s.month;
      a.s.board = {
        goals: [
          { id: 'bimtek', since: m, base: 0, done: true, claimed: false },
          { id: 'fund', since: m, base: 0, done: false, claimed: false },
          { id: 'aman', since: m, base: 3, done: false, claimed: false },
        ],
        tally: { bimtek: 1, fund: 1 },
      };
      a.refresh();
    });
    // Three goals went up since the board was last opened: Menu and the tile both say so.
    await expect(page.locator('#menu-btn .count-tag')).toBeVisible();
    await page.locator('#menu-btn').click();
    await expect(page.locator('#act-board .count-tag')).toHaveText('3');
    await page.locator('#act-board').click();
    await expect(page.locator('#sheet .board-goal')).toHaveCount(3);
    await expect(page.locator('#sheet .board-goal[data-goal="fund"] .meta').first()).toContainText('1/2');
    // UI.md rule 14: one primary, the claim on the done goal.
    await expect(page.locator('#sheet .btn-primary')).toHaveCount(1);
    await expectLegible(page, 'camat board');
    const r = await countScreen(page, 'board', '#sheet');
    expect(r).not.toBeNull();
    for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) expect(r![k], `board ${k}`).toBeLessThanOrEqual(LIMITS[k]);
    expect(await scanLabelWords(page)).toEqual([]);
    const before = await od();
    await page.locator('#sheet .board-goal[data-goal="bimtek"] .board-claim').click();
    await expect(page.locator('#sheet .board-goal[data-goal="bimtek"]')).toHaveAttribute('data-state', 'claimed');
    await expect(page.locator('#sheet .board-claim')).toHaveCount(0);
    expect(await od()).toBe(before + 1);
    // Opened and claimed: nothing waits any more.
    await page.locator('#sheet .sheet-head .btn-icon').last().click();
    await page.locator('#menu-btn').click();
    await expect(page.locator('#act-board .count-tag')).toHaveCount(0);
    await page.locator('#act-board').click();
    await expect(page.locator('#sheet .board-claim')).toHaveCount(0);
    expect(await od()).toBe(before + 1);
  });
});

test.describe('RW stage', () => {
  test('the SK is a ceremony: its card accepts it, and while it waits the goal pill brings the card back', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.stage.stars.rt = 3;
      app.s.stage.sk = 'offered';
      app.refresh();
    });
    await dismissModals(page);
    // The card was closed: the goal pill names the SK, and a tap on it brings the ceremony card back.
    await expect(page.locator('#goal .goal-text')).toHaveText(lang() === 'en' ? 'Goal: accept your SK' : 'Target: terima SK-mu');
    await page.locator('#goal-now').click();
    await expect(page.locator('#modal .card.fanfare h2')).toHaveText(lang() === 'en' ? 'Your SK: Pak RW!' : 'SK-mu: Pak RW!');
    await expect(page.locator('#sk-accept-card')).toBeVisible();
    // The fanfare card pops in (0.35s scale): measure it once it has landed.
    await page.waitForTimeout(500);
    await expectLegible(page, 'SK ceremony card');
    await page.locator('#sk-accept-card').click();
    await dismissModals(page);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.stage.current)).toBe('rw');
  });

  test('accepting the SK plays its own beat: the stamp lands, the camera pulls back, and no card shows until it ends', async ({ page }) => {
    await page.goto(`/?debug&beat&lang=${lang()}`);
    await passHome(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.stage.stars.rt = 3;
      app.s.stage.sk = 'offered';
      app.showSK();
    });
    await page.locator('#sk-accept-card').click();
    const beat = page.locator('#promo-beat');
    await expect(beat).toBeVisible();
    await expect(beat.locator('.promo-sk-title')).toHaveText('Pak RW');
    await expect(beat.locator('.promo-stamp')).toHaveText(lang() === 'en' ? 'APPROVED' : 'SAH');
    // The stamp has landed: measure the letter while no card covers it.
    await page.waitForTimeout(600);
    await expectLegible(page, 'SK beat');
    await expect(page.locator('#modal')).toBeHidden();
    // The beat ends on its own; then the promotion's card may show.
    await expect(beat).toHaveCount(0, { timeout: 5000 });
    // The camera pulled back to the overview of the grown map.
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.scale)).toBe(1);
    await expect(page.locator('#modal .card.fanfare')).toBeVisible();
    await dismissModals(page);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.stage.current)).toBe('rw');
  });

  test('a tap skips the SK beat', async ({ page }) => {
    await page.goto(`/?debug&beat&lang=${lang()}`);
    await passHome(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.stage.stars.rt = 3;
      app.s.stage.sk = 'offered';
      app.showSK();
    });
    await page.locator('#sk-accept-card').click();
    await page.locator('#promo-beat').click();
    await expect(page.locator('#promo-beat')).toHaveCount(0);
    await expect(page.locator('#modal .card.fanfare')).toBeVisible();
  });

  test('the SK opens a playable RW, and its panels list the RW content legibly', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.stage.stars.rt = 3;
      app.s.stage.sk = 'offered';
      app.refresh();
    });
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#stage-btn').click();
    await page.locator('#sk-accept').click();
    await dismissModals(page);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.stage.current)).toBe('rw');
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.stage.stars.rw = 2;
      app.s.res.rupiah = 80_000_000;
      app.s.residents.slice(0, 3).forEach((r: any) => (r.manual = true));
      const add = (def: string, x: number, y: number) => app.s.buildings.push({ uid: app.s.nextUid++, def, x, y, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      add('balaiRW', 12, 0); add('posyandu', 13, 0); add('portal', 12, 1); add('pasarKaget', 13, 1); add('gapura', 12, 2);
      app.refresh();
    });
    await dismissModals(page);

    await page.locator('#dock-build').click();
    // Build is split into tabs, so walk them until every RW building has shown up.
    const seen = new Set<string>();
    const tabs = await page.locator('.sheet .tabs [data-tab]').count();
    for (let i = 0; i < tabs; i++) {
      await page.locator('.sheet .tabs [data-tab]').nth(i).click();
      for (const name of ['Balai RW', 'Posyandu', 'Portal', 'Pasar Kaget', 'Gapura']) {
        if (await page.locator('.sheet .card-title strong', { hasText: new RegExp(`^${name}$`) }).count()) seen.add(name);
      }
      if (i === tabs - 1 || seen.size === 5) await expectLegible(page, `RW build menu tab ${i}`);
    }
    expect([...seen].sort()).toEqual(['Balai RW', 'Gapura', 'Pasar Kaget', 'Portal', 'Posyandu']);
    const closeBox = await page.locator('#sheet .sheet-head .btn-icon').boundingBox();
    const openBox = await page.locator('.sheet #combo-open').boundingBox();
    expect(openBox!.height).toBeGreaterThanOrEqual(48);
    expect(openBox!.x + openBox!.width).toBeLessThanOrEqual(closeBox!.x);
    await page.locator('.sheet #combo-open').click();
    expect((await page.locator('#sheet .sheet-head .btn-icon').boundingBox())!.x).toBe(closeBox!.x);
    const backBox = await page.locator('#combo-back').boundingBox();
    expect(backBox!.x + backBox!.width).toBeLessThanOrEqual(closeBox!.x);
    await page.locator('.sheet .ls-tile').first().click();
    await expect(page.locator('.sheet').getByText(lang() === 'en' ? /Needs .* within/ : /Butuh .* dalam jarak/).first()).toBeVisible();
    await expectLegible(page, 'RW Combo');
    await page.locator('.sheet-head #combo-back').click();
    await page.locator('#sheet .sheet-head .btn-icon').click();

    await page.locator('#dock-warga').click();
    await page.locator('.sheet .ls-chip').first().click();
    await expect(page.locator('.sheet').getByText('Kader Posyandu').first()).toBeVisible();
    await expectLegible(page, 'RW job picker');
  });
});

test.describe('Kelurahan stage', () => {
  test('the RW SK offers the Kelurahan', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.stage.stars.rt = 3;
      app.s.stage.sk = 'offered';
      app.refresh();
    });
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#stage-btn').click();
    await page.locator('#sk-accept').click();
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.stage.stars.rw = 3;
      app.s.stage.sk = 'offered';
      app.refresh();
    });
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#stage-btn').click();
    await expect(page.locator('#sk-accept-kelurahan')).toBeEnabled();
    await expectLegible(page, 'path choice');
    await page.locator('#sk-accept-kelurahan').click();
    await dismissModals(page);
    const got = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      return { stage: app.s.stage.current, path: app.s.stage.path };
    });
    expect(got).toEqual({ stage: 'kelurahan', path: 'kelurahan' });
  });
});

test.describe('home screen', () => {
  const W = { id: { start: 'Mulai', wipe: 'Hapus dan mulai ulang' }, en: { start: 'Start', wipe: 'Wipe and start over' } };

  test('no How to Play or tip card covers it on launch, fresh or with a save', async ({ page }) => {
    const nothingOver = async () => {
      await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
      // Refresh runs the tip check, as the game loop does while home is open.
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
      await expect(page.locator('#home')).toBeVisible();
      await expect(page.locator('#howto')).toBeHidden();
      await expect(page.locator('#modal')).toBeHidden();
    };
    await page.goto(`/?debug&lang=${lang()}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await nothingOver();
    // A save whose kampung is due the Warga-and-jobs tip, not yet seen.
    await passHome(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const s = app.s;
      s.month = 3;
      s.buildings.push({ uid: s.nextUid++, def: 'wifi', x: 2, y: 3, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      // One has taken a wifi job: the tip's trigger.
      for (let i = 0; i < 3; i++) s.residents.push({ id: s.nextResidentId++, name: 'Mbak Rizki Putri', job: i ? 'none' : 'ojol', pensiun: 0, fake: 0, arrived: 0 });
      app.save();
      localStorage.removeItem('pakrt.tips');
    });
    await page.reload();
    await nothingOver();
    // The tip waits for the map: it shows on the first refresh after the player continues.
    await passHome(page);
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.refresh());
    await expect(page.locator('#modal.tip-modal')).toBeVisible();
  });

  test('shows the map, only Start and a gear, and asks Continue or New game', async ({ page }) => {
    await page.goto(`/?debug&lang=${lang()}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#goal')).toBeHidden();
    await expect(page.locator('#home .home-title')).toHaveText(await page.title());
    await expect(page.locator('#home button:visible')).toHaveCount(2);
    await expect(page.locator('#home-start')).toHaveText(W[lang()].start);
    const vh = page.viewportSize()!.height;
    const box = (await page.locator('#home-start').boundingBox())!;
    expect(box.y).toBeGreaterThan((vh * 2) / 3);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.running)).toBe(false);
    await expectLegible(page, 'home');
    await page.locator('#home-start').click();
    // No save yet: nothing to choose, so Mulai goes straight to naming (2 taps to the map, playtest 2026-11-25).
    await expect(page.locator('#home-continue')).toHaveCount(0);
    await expect(page.locator('#home-new')).toHaveCount(0);
    // New game asks who the player is first; the dice fill both names.
    await expect(page.locator('#home-name')).not.toHaveValue('');
    await expect(page.locator('#home-kampung')).not.toHaveValue('');
    await expectLegible(page, 'home naming');
    // UI.md rule 14: Mulai is the only filled button, Pak/Bu is a choice, the dice are icon buttons.
    await expect(page.locator('#home .btn-primary')).toHaveCount(1);
    await expect(page.locator('#home-begin')).toHaveClass(/btn-primary/);
    await expect(page.locator('.name-prefix')).toHaveCount(0);
    const dice = page.locator('#home .name-row .btn-icon');
    await expect(dice).toHaveCount(2);
    await expect(dice.first()).toHaveAttribute('aria-label', /.+/);
    await page.locator('#home-name').fill('');
    await dice.first().click();
    await expect(page.locator('#home-name')).not.toHaveValue('');
    await page.locator('[data-title="Bu"]').click();
    await expect(page.locator('[data-title="Bu"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#home .btn-primary')).toHaveCount(1);
    await page.locator('#home-name').fill('Sari');
    await page.locator('#home-kampung').fill('Melati');
    await page.locator('#home-begin').click();
    await expect(page.locator('#home')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.player)).toEqual({ title: 'Bu', name: 'Sari', kampung: 'Kampung Melati' });
    // Bangun is the primary button until the first build, as Cara main says to tap it; Menu is plain until then.
    await expect(page.locator('#dock-build')).toHaveClass(/btn-primary/);
    await expect(page.locator('#menu-btn')).not.toHaveClass(/btn-primary/);
    await expect(page.locator('#howto')).toBeVisible();
  });

  test('Continue keeps the save, New game asks before it wipes it', async ({ page }) => {
    await start(page);
    await page.locator('#howtoGo').click();
    await page.evaluate(() => {
      const a = (window as unknown as { pakrt: any }).pakrt;
      a.s.res.rupiah = 777_000;
      a.save();
    });
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.locator('#home-start').click();
    await expect(page.locator('#home-continue')).toBeVisible();
    await expectLegible(page, 'home choice, with save');
    await page.locator('#home-new').click();
    await expect(page.locator('#home-wipe')).toHaveText(W[lang()].wipe);
    await expectLegible(page, 'home wipe confirm');
    await page.locator('#home .btn:not(.btn-danger):not(.home-gear)').click();
    await page.locator('#home-continue').click();
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.res.rupiah)).toBe(777_000);
    await expect(page.locator('#howto')).toBeHidden();
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.locator('#home-start').click();
    await page.locator('#home-new').click();
    await page.locator('#home-wipe').click();
    await page.locator('#home-begin').click();
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.res.rupiah)).not.toBe(777_000);
    await expect(page.locator('#howto')).toBeVisible();
  });

  test('Install shows under Start only when the browser offers it, and hides once used', async ({ page }) => {
    await page.goto(`/?debug&lang=${lang()}`);
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#home-install')).toBeHidden();
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt') as Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
      e.prompt = async () => { (window as unknown as { asked: boolean }).asked = true; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    await expect(page.locator('#home-install')).toBeVisible();
    const start = (await page.locator('#home-start').boundingBox())!;
    const install = (await page.locator('#home-install').boundingBox())!;
    expect(install.y).toBeGreaterThan(start.y);
    await expectLegible(page, 'home with install');
    await page.locator('#home-install').click();
    await expect(page.locator('#home-install')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { asked?: boolean }).asked)).toBe(true);
  });

  test('the gear opens Settings over the home screen', async ({ page }) => {
    await page.goto(`/?debug&lang=${lang()}`);
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.locator('#home-gear').click();
    await expect(page.locator('#sheet')).toBeVisible();
    await expectLegible(page, 'settings over home');
  });
});

test.describe('build mode', () => {
  test('Build splits into category tabs that stay legible', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#dock-build').click();
    const tabs = page.locator('#sheet .tabs .tab');
    expect(await tabs.count()).toBeGreaterThan(2);
    await expect(page.locator('#sheet .tabs .tab[aria-pressed="true"]')).toHaveCount(1);
    await expectLegible(page, 'build tabs');
    // The four starting tabs share one row, so the first Rumah card stays on screen.
    if ((await tabs.count()) <= 4) {
      const tops = await tabs.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(new Set(tops).size, `tab tops ${tops}`).toBe(1);
    }
    // Jalan Setapak lives in Decor, not on the first tab.
    await expect(page.locator('#sheet .card-btn', { hasText: /Jalan Setapak/ })).toHaveCount(0);
    // The detail says "no permit" once: the blurb and the meta line must not both carry it.
    await page.locator('#sheet .build-row', { hasText: /Rumah/ }).first().locator('.build-info').click();
    expect(((await page.locator('#sheet').innerText()).match(/no permit|tanpa izin/gi) ?? []).length).toBe(1);
    await page.locator('#build-back').click();
    await page.locator('#sheet .tabs .tab[data-tab="decoration"]').click();
    // Jalan Setapak leads the Decor tab, since nothing works without a path.
    await expect(page.locator('#sheet .card-btn').first()).toContainText(/Jalan Setapak/);
    await expect(page.locator('#sheet .tabs .tab[data-tab="decoration"]')).toHaveAttribute('aria-pressed', 'true');
    await expectLegible(page, 'decor tab');
  });

  test('Place and Cancel sit right under the chosen tile', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('rumah'));
    // Nothing is dropped under the thumb: no buttons float until a tile is tapped.
    await expect(page.locator('#place-float')).toBeHidden();
    // Showing the placement bar resizes the map on the next ResizeObserver callback, which moves every tile. Wait until the
    // map box and the target tile hold still for two frames, so the tap lands where it was aimed.
    const settled = () => page.evaluate(() => new Promise<string>((done) => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      const read = () => { const r = document.getElementById('map')!.getBoundingClientRect(); const c = app.view.tileCentre(k.x, k.y - 1); return `${r.x},${r.y},${r.width},${r.height},${c.x},${c.y}`; };
      const first = read();
      requestAnimationFrame(() => requestAnimationFrame(() => done(first === read() ? first : '')));
    }));
    await expect.poll(settled).not.toBe('');
    const box = (await page.locator('#map').boundingBox())!;
    const aim = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x, k.y - 1);
    });
    await page.mouse.click(box.x + aim.x, box.y + aim.y);
    const float = page.locator('#place-float');
    await expect(float).toBeVisible();
    const fb = (await float.boundingBox())!;
    // Measure against the tile the ghost sits on now, read after the float shows: on failure the message says where both were.
    const now = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const g = app.view.ghost;
      return app.view.tileCentre(g.x, g.y);
    });
    const where = JSON.stringify({ fb, at, box: now });
    // Below the tile, or above it when the tile sits near the bottom edge. Never over the tile itself.
    const cy = now.y + at.y;
    expect(fb.y + fb.height <= cy - 4 || fb.y >= cy - 4, where).toBe(true);
    expect(Math.abs(fb.y + fb.height / 2 - cy), where).toBeLessThan(160);
    expect(fb.y, where).toBeGreaterThanOrEqual(now.y);
    expect(fb.y + fb.height, where).toBeLessThanOrEqual(now.y + now.height);
    expect(Math.abs(fb.x + fb.width / 2 - (now.x + at.x)), where).toBeLessThan(fb.width);
    await expectLegible(page, 'place buttons under the tile');
    await page.locator('#place-ok').click();
    await expect(float).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.buildings.filter((b: any) => b.def === 'rumah').length)).toBe(3);
  });

  test('the Place and Cancel float is under its tile in the same frame it appears', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    // Move the ghost and read the float in one JavaScript turn: no animation frame runs in between. It used to show at the
    // map's top-left corner for a frame before it was placed, which made the test above flaky.
    const r = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.startPlacing('rumah');
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      app.moveGhost({ x: k.x, y: k.y - 1 });
      const f = document.getElementById('place-float')!.getBoundingClientRect();
      const m = document.getElementById('map')!.getBoundingClientRect();
      const c = app.view.tileCentre(app.view.ghost.x, app.view.ghost.y);
      return { hidden: document.getElementById('place-float')!.hidden, midX: f.x + f.width / 2 - m.x, midY: f.y + f.height / 2 - m.y, tileX: c.x, tileY: c.y };
    });
    expect(r.hidden).toBe(false);
    expect(Math.abs(r.midY - r.tileY), JSON.stringify(r)).toBeLessThan(160);
    expect(Math.abs(r.midX - r.tileX), JSON.stringify(r)).toBeLessThan(200);
  });

  test('picking a building drops nothing until a free tile is tapped; then the ghost can be dragged', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('rumah'));
    const g = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const v = app.view;
      const lit = v.valid ? v.valid.reduce((n: number, x: number) => n + x, 0) : 0;
      return { ghost: v.ghost, lit, best: app.bestSpot() };
    });
    // No ghost in the middle of the view: the free spots glow, and the bar says to tap one.
    expect(g.ghost).toBeNull();
    expect(g.lit).toBeGreaterThan(0);
    await expect(page.locator('#place-info')).toContainText(lang() === 'en' ? 'Tap a glowing free tile' : 'Ketuk petak kosong');
    await expect(page.locator('#place-float')).toBeHidden();
    await expectLegible(page, 'build mode before a tap');
    // A tap on a free tile puts it there.
    const box = (await page.locator('#map').boundingBox())!;
    const tap = await page.evaluate((b) => (window as unknown as { pakrt: any }).pakrt.view.tileCentre(b.x, b.y), g.best);
    await page.mouse.click(box.x + tap.x, box.y + tap.y);
    const placed = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.ghost);
    expect({ x: placed.x, y: placed.y, ok: placed.ok }).toEqual({ x: g.best.x, y: g.best.y, ok: true });
    await expect(page.locator('#place-ok')).toBeEnabled();
    // Drag the ghost one tile along x: the map stays put and the ghost follows.
    const pts = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const gh = app.view.ghost;
      return { from: app.view.tileCentre(gh.x, gh.y), to: app.view.tileCentre(gh.x + 1, gh.y), start: { x: gh.x, y: gh.y } };
    });
    await page.mouse.move(box.x + pts.from.x, box.y + pts.from.y);
    await page.mouse.down();
    await page.mouse.move(box.x + (pts.from.x + pts.to.x) / 2, box.y + (pts.from.y + pts.to.y) / 2, { steps: 4 });
    await page.mouse.move(box.x + pts.to.x, box.y + pts.to.y, { steps: 4 });
    await page.mouse.up();
    const moved = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.ghost);
    expect(moved.x).toBe(pts.start.x + 1);
    expect(moved.y).toBe(pts.start.y);
    await expectLegible(page, 'ghost after a tap');
  });

  test('the build info button opens the detail and places from it', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#dock-build').click();
    await page.locator('#sheet .tab[data-tab="housing"]').click();
    const rumah = page.locator('#sheet .build-row', { hasText: /Rumah/ }).first();
    await rumah.locator('.build-info').click();
    await expect(page.locator('#sheet')).toContainText(lang() === 'en' ? 'Houses residents and attracts new ones.' : 'Menampung warga dan menarik warga baru.');
    await expect(page.locator('#build-place')).toBeVisible();
    await expectLegible(page, 'build detail');
    await page.locator('#build-place').click();
    await expect(page.locator('#sheet')).toBeHidden();
  });

  test('build cards show how many are owned, and new buildings carry a NEW tag', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#dock-build').click();
    await page.locator('#sheet .tab[data-tab="housing"]').click();
    const rumah = page.locator('#sheet .card-btn', { hasText: /Rumah/ }).first();
    const have = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.buildings.filter((b: any) => b.def === 'rumah').length);
    await expect(rumah.locator('.owned')).toHaveText(`×${have}`);
    await expect(rumah.locator('.owned')).toHaveAttribute('aria-label', lang() === 'en' ? `${have} owned` : `${have} dimiliki`);
    await page.locator('.sheet-head .btn-icon').click();
    // Something opens: the dock's Build button and its card both say NEW.
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.stage.stars.rt = 1;
      app.s.residents.push(...Array.from({ length: 12 }, (_, i) => ({ ...app.s.residents[0], id: 9000 + i })));
      app.refresh();
    });
    await expect(page.locator('#dock-build .new-tag')).toBeVisible();
    await expectLegible(page, 'dock NEW tag');
    await page.locator('#dock-build').click();
    await expect(page.locator('#sheet .new-tag').first()).toBeVisible();
    await expectLegible(page, 'build sheet with NEW tags');
    // Opening the sheet alone does not count as seeing the new cards (UI.md checklist item 4).
    await page.locator('.sheet-head .btn-icon').click();
    await expect(page.locator('#dock-build .new-tag')).toBeVisible();
    // A NEW card tapped is seen at once: its tag goes, and the others stay until they are looked at.
    await page.locator('#dock-build').click();
    const tagged = page.locator('#sheet .build-row:has(.card-btn .new-tag)');
    const before = await tagged.count();
    const first = tagged.first();
    const id = await first.getAttribute('data-def');
    await first.locator('.build-info').click();
    await page.locator('#build-back').click();
    await expect(page.locator(`#sheet .build-row[data-def="${id}"] .new-tag`)).toHaveCount(0);
    // Each tab in turn, held on screen for 2s: everything is seen and the dock's NEW goes.
    for (const tab of await page.locator('#sheet .build-tabs .tab').all()) {
      await tab.click();
      const ids = await page.locator('#sheet .build-row:has(.card-btn .new-tag)').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.def!));
      for (const def of ids) {
        const row = page.locator(`#sheet .build-row[data-def="${def}"]`);
        await row.scrollIntoViewIfNeeded();
        await expect(row.locator('.new-tag')).toHaveCount(0, { timeout: 5000 });
      }
    }
    expect(before).toBeGreaterThan(0);
    await page.locator('.sheet-head .btn-icon').click();
    await expect(page.locator('#dock-build .new-tag')).toHaveCount(0);
  });

  test('a chain building shows its brand, a franchise line, and can be renamed', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const uid = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      app.s.res.rupiah = 50_000_000;
      app.startPlacing('rumahMakan');
      app.moveGhost(app.bestSpot());
      app.confirmPlace();
      return app.s.buildings.filter((b: any) => b.def === 'rumahMakan').at(-1)?.uid ?? (k && null);
    });
    expect(uid).not.toBeNull();
    await page.evaluate((u) => (window as unknown as { pakrt: any }).pakrt.inspect(u), uid);
    await expect(page.locator('.brand-row')).toBeVisible();
    await expectLegible(page, 'inspector with brand and name');
    const before = await page.locator('#sheet h2').textContent();
    await page.locator('#sheet .brand-row .btn').click();
    await expect(page.locator('#sheet h2')).not.toHaveText(before ?? '');
    await expect(page.locator('.name-row')).toBeHidden();
    await page.locator('.insp-pencil').click();
    await page.locator('.name-input').fill('Warung Kenangan');
    await page.locator('.name-row .btn').click();
    await expect(page.locator('#sheet h2')).toHaveText('Warung Kenangan');
    await expectLegible(page, 'inspector after rename');
  });

  test('each policy offers Wacana and Realisasi, and the 2045 meter explains Sejahtera', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => { (window as unknown as { pakrt: any }).pakrt.s.res.rupiah = 50_000_000; });
    await openPanel(page, 'wacana');
    await expect(page.locator('#sheet .wac-row')).toHaveCount(5);
    await expectLegible(page, 'wacana list');
    await page.locator('#sheet .wac-row').last().click();
    await expect(page.locator('#sheet [data-col="announce"]')).toBeVisible();
    await expect(page.locator('#sheet [data-col="realisasi"]')).toBeVisible();
    await expect(page.locator('#sheet .btn-primary')).toHaveCount(1);
    await expectLegible(page, 'wacana detail');
    // Announcing keeps the detail open, so repeating it is one tap.
    await page.locator('#sheet [data-col="announce"] .btn').click();
    await expect(page.locator('#sheet [data-col="announce"]')).toBeVisible();
    await page.locator('#sheet [data-col="realisasi"] .btn-primary').click();
    await expect(page.locator('#sheet [data-col="realisasi"] .good')).toBeVisible();
    await page.locator('#sheet .sheet-head .btn-icon').first().click();
    await expect(page.locator('#sheet .wac-row')).toHaveCount(5);
    await page.locator('.sheet-head .btn-icon').click();
    await page.locator('#emas').click();
    await expect(page.locator('#modal .card')).toContainText('Perut');
    // The meter line shows an icon for each meter, not the word beside its number, and a tap on one names it.
    for (const m of ['perut', 'kerja', 'aman']) await expect(page.locator(`#modal .card [data-stat="${m}"]`)).toHaveCount(1);
    expect(await page.locator('#modal .card').textContent()).not.toMatch(/(Perut|Kerja|Aman) \d/);
    await page.locator('#modal .card [data-stat="kerja"]').click();
    await expect(page.locator('.stat-toast')).toContainText('Kerja');
    // Inem only brings events and her own news, not every card.
    await expect(page.locator('#modal .inem-head')).toHaveCount(0);
    await expectLegible(page, 'sejahtera card');
  });

  test('each Wacana column names its lead, and only Inem means no Change button', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await openPanel(page, 'wacana');
    await page.locator('#sheet .wac-row').first().click();
    const pics = page.locator('#sheet .wac-pic');
    await expect(pics).toHaveCount(2);
    await expect(pics.nth(0)).toContainText('Inem');
    await expect(pics.nth(1)).toContainText('Inem');
    await expect(page.locator('#sheet [data-pic-next]')).toHaveCount(0);
    await expectLegible(page, 'wacana lead rows');
  });

  test('the Staff panel shows Inem, posts a lowongan and hires an applicant, all legible', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.rupiah = 50_000_000;
      app.s.stage.stars.rt = 1;
      app.refresh();
    });
    await openPanel(page, 'staff');
    await expect(page.locator('#sheet .staff-card.inem')).toBeVisible();
    await expectLegible(page, 'staff panel');
    await page.locator('#sheet .staff-role[data-role="hansip"] .btn').click();
    await page.locator('#sheet .staff-channel[data-channel="online"] .btn').click();
    await expect(page.locator('#sheet .staff-req')).toBeVisible();
    await page.locator('.sheet-head .btn-icon').click();
    // The applicants arrive after the wait; a month at a time, clearing any message on the way.
    for (let i = 0; i < 3; i++) {
      if (await page.evaluate(() => ((window as unknown as { pakrt: any }).pakrt.s.lowongan?.applicants?.length ?? 0) > 0)) break;
      await runMonth(page);
      await dismissModals(page);
    }
    await openPanel(page, 'staff');
    await expect(page.locator('#sheet .staff-applicant').first()).toBeVisible();
    await expectLegible(page, 'staff applicants');
    await page.locator('#sheet .staff-applicant .btn-primary').first().click();
    await expect(page.locator('#sheet .staff-card')).toHaveCount(2);
    await expectLegible(page, 'staff after hire');
  });

  test('applicants arrive as a card that opens Staff, wait there, and show a count on the Menu', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.rupiah = 50_000_000;
      app.s.stage.stars.rt = 1;
      app.refresh();
    });
    await openPanel(page, 'staff');
    // Online: the second channel, with the shorter wait.
    await page.locator('#sheet .staff-role[data-role="hansip"] .btn').click();
    await page.locator('#sheet .staff-channel[data-channel="online"] .btn').click();
    await page.locator('.sheet-head .btn-icon').click();
    const waiting = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.lowongan?.applicants?.length ?? 0);
    for (let i = 0; i < 3 && !(await waiting()); i++) await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
    expect(await waiting()).toBeGreaterThan(0);
    // Tap through any other cards until the applicants' card, then use its button.
    const open = page.locator('#modal .modal-open[data-open="staff"]');
    for (let i = 0; i < 12 && !(await open.isVisible()); i++) {
      await page.waitForTimeout(650);
      if (!(await page.locator('#modal').isVisible())) continue;
      if (await open.isVisible()) break;
      if (await page.locator('#modal .card.event').isVisible()) await page.locator('#modal .card.event .btn').first().click();
      else await page.locator('#modal').click();
    }
    await expect(open).toBeVisible();
    await expectLegible(page, 'applicants card');
    await open.click();
    await expect(page.locator('#modal')).toBeHidden();
    await expect(page.locator('#sheet .staff-applicant').first()).toBeVisible();
    const n = await waiting();
    await page.locator('.sheet-head .btn-icon').click();
    // They wait: half a year later they are all still there, and the Menu shows how many.
    for (let i = 0; i < 6; i++) {
      await runMonth(page);
      await dismissModals(page);
    }
    expect(await waiting()).toBe(n);
    await expect(page.locator('#dock-staff .count-tag')).toHaveText(String(n));
    // Applicants count on the Staf dock button, never on Menu. Menu counts only its own panels:
    // at RT 1★ that is Pak Camat's board (goals new or done and unclaimed).
    const menuCount = async () => {
      const board = await page.evaluate(() => {
        const b = (window as unknown as { pakrt: any }).pakrt.s.board;
        return b ? b.goals.filter((g: any) => !g.claimed && (g.done || g.since > (b.seen ?? -1))).length : 0;
      });
      if (board) await expect(page.locator('#menu-btn .count-tag')).toHaveText(String(board));
      else await expect(page.locator('#menu-btn .count-tag')).toHaveCount(0);
    };
    await menuCount();
    await expectLegible(page, 'dock with applicants');
    await page.locator('#dock-staff').click();
    await page.locator('#sheet .staff-applicant .btn-primary').first().click();
    await expect(page.locator('#sheet .staff-card')).toHaveCount(2);
    await page.locator('.sheet-head .btn-icon').click();
    await menuCount();
  });

  test('a personal request shows on the row, reads as a speech bubble, and yes adds a heart', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.rupiah = 50_000_000;
      app.s.staff.push({ id: 77, name: 'Mbak Rina', stars: 2, stats: { rajin: 40, lobi: 40, jujur: 50, gaul: 40 }, salary: 1_000_000, role: 'hansip', xp: 30, level: 3, hiredAt: 0,
        request: { kind: 'loan', line: 0, due: app.s.month + 4, amt: 1_500_000 } });
      app.refresh();
    });
    await openPanel(page, 'staff');
    const row = page.locator('#sheet .staff-card[data-staff="77"]');
    await expect(row.locator('.staff-chip')).toHaveText(lang() === 'en' ? 'Has a personal matter' : 'Ada urusan pribadi');
    await row.locator('.staff-open').click();
    await expect(page.locator('#sheet .staff-request')).toContainText('Martabak Matcha');
    await expectLegible(page, 'personal request');
    const kas = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.res.rupiah);
    await page.locator('#req-yes').click();
    const after = await page.evaluate(() => {
      const x = (window as unknown as { pakrt: any }).pakrt.s.staff.find((o: any) => o.id === 77);
      return { akrab: x.akrab, loan: !!x.loan, request: !!x.request, kas: (window as unknown as { pakrt: any }).pakrt.s.res.rupiah };
    });
    expect(after).toEqual({ akrab: 1, loan: true, request: false, kas: kas - 1_500_000 });
    await expect(page.locator('#sheet .staff-akrab')).toBeVisible();
  });

  test('no to a personal request reads as a refused request, never a refused raise', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.staff.push({ id: 78, name: 'Mbak Rina', stars: 2, stats: { rajin: 40, lobi: 40, jujur: 50, gaul: 40 }, salary: 1_000_000, role: 'hansip', xp: 30, level: 3, hiredAt: 0,
        request: { kind: 'loan', line: 0, due: app.s.month + 4, amt: 1_500_000 } });
      app.refresh();
    });
    await openPanel(page, 'staff');
    const row = page.locator('#sheet .staff-card[data-staff="78"]');
    await row.locator('.staff-open').click();
    await page.locator('#req-no').click();
    const en = lang() === 'en';
    await expect(page.locator('#sheet')).toContainText(en ? 'Request refused.' : 'Permintaan ditolak.');
    await expect(page.locator('#sheet')).not.toContainText(en ? 'Raise refused' : 'Kenaikan ditolak');
  });

  test('each staff row opens its detail; raise and let go work there', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.rupiah = 50_000_000;
      app.s.stage.stars.rt = 1;
      app.refresh();
    });
    await openPanel(page, 'staff');
    // Hire: post online, wait for applicants, hire the first.
    await page.locator('#sheet .staff-role[data-role="hansip"] .btn').click();
    await expectLegible(page, 'staff channel view');
    await page.locator('#sheet .staff-channel[data-channel="online"] .btn').click();
    for (let i = 0; i < 3; i++) {
      if (await page.evaluate(() => ((window as unknown as { pakrt: any }).pakrt.s.lowongan?.applicants?.length ?? 0) > 0)) break;
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
    }
    await page.locator('.sheet-head .btn-icon').click();
    await dismissModals(page);
    await openPanel(page, 'staff');
    await page.locator('#sheet .staff-applicant .btn-primary').first().click();
    const hired = page.locator('#sheet .staff-card:not(.inem)');
    await expect(hired).toHaveCount(1);
    // One main button per card, besides the name block that opens the detail view.
    for (const card of await page.locator('#sheet .staff-card').all()) expect(await card.locator('.btn').count()).toBeLessThanOrEqual(1);
    // Raise: asked for one, the row shows a chip and the detail view gives it.
    const salary = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.staff.find((x: any) => !x.inem).salary as number);
    const before = await salary();
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.staff.find((x: any) => !x.inem).raiseAsked = true;
      app.refresh();
    });
    await page.locator('.sheet-head .btn-icon').click();
    await openPanel(page, 'staff');
    await expect(hired.locator('.staff-chip')).toBeVisible();
    await hired.locator('.staff-open').click();
    await page.locator('#sheet .staff-actions .btn-primary').click();
    expect(await salary()).toBeGreaterThan(before);
    // Let go: the rare action sits in the detail view, which stays open after the raise.
    await expect(page.locator('#sheet .staff-detail')).toBeVisible();
    await expectLegible(page, 'staff detail');
    await page.locator('#sheet .staff-fire .btn').click();
    await expect(page.locator('#sheet .staff-card')).toHaveCount(1);
  });

  test('a building waiting for a permit shows its Orang Dalam button without scrolling', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const uid = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.orangDalam = 3;
      app.s.stage.stars.rt = 2;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      const uid = app.s.nextUid++;
      app.s.buildings.push({ uid, def: 'kosan', x: k.x + 2, y: k.y + 1, level: 1, status: 'permit', timer: 3, invested: 0, placedAt: 0 });
      app.refresh();
      app.inspect(uid);
      return uid;
    });
    const skip = page.locator('#sheet .btn-primary').first();
    await expect(skip).toBeInViewport({ ratio: 1 });
    await expectLegible(page, 'permit panel');
    await skip.click();
    expect(await page.evaluate((u) => (window as unknown as { pakrt: any }).pakrt.s.buildings.find((b: any) => b.uid === u).status, uid)).toBe('building');
  });

  test('a building site under construction still opens its panel on tap', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const uid = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.orangDalam = 3;
      app.s.stage.stars.rt = 2;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      const uid = app.s.nextUid++;
      app.s.buildings.push({ uid, def: 'kosan', x: k.x + 2, y: k.y + 1, level: 1, status: 'permit', timer: 2, invested: 0, placedAt: 0 });
      app.refresh();
      app.inspect(uid);
      return uid;
    });
    await page.locator('#sheet .btn-primary').first().click();
    // Halfway through the build, so the building is drawn at a partial height.
    await page.evaluate((u) => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.buildings.find((b: any) => b.uid === u).timer = 1;
      app.refresh();
    }, uid);
    await expect.poll(() => page.evaluate((u) => (window as unknown as { pakrt: any }).pakrt.s.buildings.find((b: any) => b.uid === u).status, uid)).toBe('building');
    await page.locator('.sheet-head .btn-icon').click();
    await dismissModals(page);
    const at = await page.evaluate((u) => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const b = app.s.buildings.find((o: any) => o.uid === u);
      const r = document.getElementById('map')!.getBoundingClientRect();
      const c = app.view.tileCentre(b.x, b.y);
      return { x: r.left + c.x, y: r.top + c.y };
    }, uid);
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('#sheet')).toBeVisible();
    await expect(page.locator('#sheet h2').first()).toContainText('Kos');
    expect(errors).toEqual([]);
  });

  test('the satellite view folds away to a small button, and the choice survives a reload', async ({ page }) => {
    // Below 640px tall the satellite view is not shown at all, so use a phone tall enough for it.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 760 });
    await start(page);
    await dismissModals(page);
    const sat = page.locator('#cs-sat');
    const fold = page.locator('#cs-sat-toggle');
    await expect(sat).toBeVisible();
    await fold.click();
    await expect(sat).toBeHidden();
    await expect(fold).toBeVisible();
    await expect(fold).toHaveAttribute('aria-pressed', 'true');
    await expectLegible(page, 'satellite folded');
    await page.reload();
    await passHome(page);
    await dismissModals(page);
    await expect(page.locator('#cs-sat')).toBeHidden();
    await page.locator('#cs-sat-toggle').click();
    await expect(page.locator('#cs-sat')).toBeVisible();
  });

  test('a combo pop-up shows the buildings that made it', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    // Feed a real combo notice through the fx path, as a month would.
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.handleFx([{ kind: 'notice', title: 'Combo: Rapat Malam', body: 'Story. Effect.', tone: 'good', fanfare: true, pics: [{ def: 'kantorRT', level: 1 }, { def: 'posRonda', level: 1 }] }]);
    });
    await expect(page.locator('#modal .combo-pics img')).toHaveCount(2);
    await expectLegible(page, 'combo pop-up with buildings');
  });

  test('a tukang parkir can be tertibkan from his panel with Orang Dalam', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const uid = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      const uid = app.s.nextUid++;
      app.s.buildings.push({ uid, def: 'parkir', x: k.x + 2, y: k.y + 2, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      app.s.res.orangDalam = 2;
      app.refresh();
      app.inspect(uid);
      return uid;
    });
    const btn = page.locator('#sheet .btn', { hasText: /Tertibkan/ });
    await expect(btn).toBeEnabled();
    await expectLegible(page, 'tukang parkir panel');
    await btn.click();
    const left = await page.evaluate((u) => (window as unknown as { pakrt: any }).pakrt.s.buildings.some((b: any) => b.uid === u), uid);
    expect(left).toBe(false);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.res.orangDalam)).toBe(1);
  });

  test('a mouse crossing the map to Place reaches it, and the building goes up', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const count = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.buildings.filter((b: any) => b.def === 'rumah').length);
    const before = await count();
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('rumah'));
    const map = (await page.locator('#map').boundingBox())!;
    // Put the building on a tile first: nothing is placed until a tap.
    const tap = await page.evaluate(() => { const a = (window as unknown as { pakrt: any }).pakrt; const b = a.bestSpot(); return a.view.tileCentre(b.x, b.y); });
    await page.mouse.click(map.x + tap.x, map.y + tap.y);
    await page.mouse.move(map.x + 20, map.y + map.height - 20);
    const ok = (await page.locator('#place-ok').boundingBox())!;
    // The cursor sweeps over many tiles on its way; the button must not run from it.
    await page.mouse.move(ok.x + ok.width / 2, ok.y + ok.height / 2, { steps: 25 });
    expect(await page.locator('#place-ok').boundingBox()).toEqual(ok);
    await page.mouse.click(ok.x + ok.width / 2, ok.y + ok.height / 2);
    expect(await count()).toBe(before + 1);
  });

  test('a path takes a start tile, an end tile and Yes', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const roads = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.buildings.filter((b: any) => b.def === 'jalan').length);
    const had = await roads();
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.startPlacing('jalan'));
    const box = (await page.locator('#map').boundingBox())!;
    const tap = async (dx: number, dy: number) => {
      const at = await page.evaluate(([x, y]) => {
        const app = (window as unknown as { pakrt: any }).pakrt;
        const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
        return app.view.tileCentre(k.x + x, k.y + y);
      }, [dx, dy]);
      await page.mouse.click(box.x + at.x, box.y + at.y);
    };
    await tap(-2, 3);
    await expect(page.locator('#place-float')).toBeHidden();
    await tap(2, 3);
    await expect(page.locator('#place-ok')).toHaveAttribute('aria-label', lang() === 'en' ? 'Yes' : 'Ya');
    await expect(page.locator('#place-ok')).toBeEnabled();
    await expectLegible(page, 'path preview');
    await page.locator('#place-ok').click();
    expect(await roads()).toBe(had + 5);
  });

  test('Decor stays in hand: place, confirm, place another, until Cancel', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const trees = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.buildings.filter((b: any) => b.def === 'pohonRindang').length);
    const had = await trees();
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.stage.stars.rt = 1;
      app.s.res.rupiah = 50_000_000;
      if (!app.s.unlocked.includes('pohonRindang')) app.s.unlocked.push('pohonRindang');
      app.startPlacing('pohonRindang');
    });
    const box = (await page.locator('#map').boundingBox())!;
    const tap = async (dx: number, dy: number) => {
      const at = await page.evaluate(([x, y]) => {
        const app = (window as unknown as { pakrt: any }).pakrt;
        const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
        return app.view.tileCentre(k.x + x, k.y + y);
      }, [dx, dy]);
      await page.mouse.click(box.x + at.x, box.y + at.y);
    };
    await tap(-2, 3);
    await page.locator('#place-ok').click();
    expect(await trees()).toBe(had + 1);
    // Still in build mode with the next tree in hand: the bar says so, and the menu stays hidden.
    await expect(page.locator('#placebar')).toBeVisible();
    await expect(page.locator('#place-info')).toContainText(lang() === 'en' ? 'Tap another spot' : 'Ketuk tempat lain');
    await expectLegible(page, 'decor again');
    await tap(2, 3);
    await page.locator('#place-ok').click();
    expect(await trees()).toBe(had + 2);
    await page.locator('#place-exit').click();
    await expect(page.locator('#placebar')).toBeHidden();
    await expect(page.locator('#mainbar')).toBeVisible();
  });
});

test.describe('moving and turning', () => {
  test('a placed building moves and turns for free from its inspector', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const pk = <T,>(code: string) => page.evaluate((c) => new Function('a', `return ${c}`)((window as unknown as { pakrt: unknown }).pakrt), code) as Promise<T>;
    const uid = await pk<number>("a.s.buildings.find((b) => b.def === 'rumah').uid");
    const cash = await pk<number>('a.s.res.rupiah');
    await pk(`a.inspect(${uid})`);
    await expect(page.locator('#sheet .action-row .btn')).toHaveCount(2);
    await expectLegible(page, 'inspector with move and rotate');
    await page.locator('#sheet .action-row .btn').nth(1).click();
    expect(await pk(`a.s.buildings.find((b) => b.uid === ${uid}).rot`)).toBe(1);

    await page.locator('#sheet .action-row .btn').nth(0).click();
    await expect(page.locator('#place-float')).toBeVisible();
    const box = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x, k.y - 1);
    });
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect(page.locator('#place-ok')).toBeEnabled();
    await page.locator('#place-ok').click();
    const k = await pk<{ x: number; y: number }>("a.s.buildings.find((b) => b.def === 'kantorRT')");
    expect(await pk<number>(`a.s.buildings.find((b) => b.uid === ${uid}).y`)).toBe(k.y - 1);
    expect(await pk<number>('a.s.res.rupiah')).toBe(cash);
  });

  test('a levelled house keeps its own sprite while it is being moved', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const pk = <T,>(code: string) => page.evaluate((c) => new Function('a', `return ${c}`)((window as unknown as { pakrt: unknown }).pakrt), code) as Promise<T>;
    const uid = await pk<number>("(() => { const b = a.s.buildings.find((o) => o.def === 'rumah'); b.level = 3; return b.uid; })()");
    const look = () => pk<{ level: number; variant: string; want: string }>(`(() => { const g = a.view.ghost; return { level: g.level, variant: g.variant, want: a.view.variant(a.s.buildings.find((b) => b.uid === ${uid})) }; })()`);
    await pk(`a.startMoving(${uid})`);
    let g = await look();
    expect(g.level).toBe(3);
    expect(g.variant).toBe(g.want);
    // Still the same house after the ghost is tapped onto a new tile.
    const box = (await page.locator('#map').boundingBox())!;
    const at = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      return app.view.tileCentre(k.x, k.y - 1);
    });
    await page.mouse.click(box.x + at.x, box.y + at.y);
    g = await look();
    expect(g.level).toBe(3);
    expect(g.variant).toBe(g.want);
  });
});

test.describe('every building while it moves', () => {
  test('every building, at every level, shows its own look and level pips on the map and while it is moved', async ({ page }) => {
    test.setTimeout(240_000);
    await start(page);
    await dismissModals(page);
    const bad = await page.evaluate(async () => {
      const w = window as unknown as { pakrt: any; pakrtDefs: () => any[] };
      const app = w.pakrt;
      const view = app.view;
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      // Record where level pips are drawn each frame.
      const pips: string[] = [];
      const real = view.levelPips.bind(view);
      view.levelPips = (ctx: unknown, x: number, y: number, level: number) => {
        pips.push(`${x},${y},${level}`);
        real(ctx, x, y, level);
      };
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      const out: string[] = [];
      for (const d of w.pakrtDefs()) {
        if (d.pathIncome) continue;
        for (let level = 1; level <= d.maxLevel; level++) {
          const b = { uid: app.s.nextUid++, def: d.id, x: k.x + 2, y: k.y + 2, level, status: 'active', timer: 0, invested: 0, placedAt: 0, rot: level % 2 };
          app.s.buildings.push(b);
          const want = view.look(b);
          // A long building is w x h on the map; its pips sit on its far corner.
          const fw = want.w;
          const fh = want.h;
          const tag = `${d.id} level ${level}`;
          view.centreOn(b.x + (fw - 1) / 2, b.y + (fh - 1) / 2);
          // Standing on the map: its pips show its level.
          pips.length = 0;
          await frame();
          if (level > 1 && !pips.includes(`${b.x + fw - 1},${b.y + fh - 1},${level}`)) out.push(`${tag}: no level pips on the map`);
          const same = (where: string) => {
            const g = view.ghost;
            for (const key of ['sprite', 'variant', 'n', 'w', 'h', 'level', 'flip'])
              if (g?.[key] !== want[key]) out.push(`${tag} ${where}: ghost ${key} ${g?.[key]}, map ${want[key]}`);
          };
          // Picked up: the ghost is the same picture, and carries the same pips.
          app.startMoving(b.uid);
          same('picked up');
          pips.length = 0;
          await frame();
          if (level > 1 && !pips.includes(`${b.x + fw - 1},${b.y + fh - 1},${level}`)) out.push(`${tag}: no level pips while moving`);
          // Carried to another tile, it stays the same building.
          app.moveGhost({ x: b.x + Math.floor((fw - 1) / 2) + 1, y: b.y + Math.floor((fh - 1) / 2) });
          same('carried');
          app.stopPlacing();
          app.s.buildings = app.s.buildings.filter((o: any) => o !== b);
        }
      }
      return out;
    });
    expect(bad).toEqual([]);
  });
});

test.describe('zoom, big lots and the Warga list', () => {
  test('after picking a job, the Warga list stays on that resident', async ({ page }) => {
    await start(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      for (let i = 0; i < 30; i++) app.s.residents.push({ id: app.s.nextResidentId++, name: `Pak Budi ${i}`, job: 'none', pensiun: 0, fake: 0, arrived: 0 });
    });
    await dismissModals(page);
    await page.evaluate(() => { const app = (window as any).pakrt; app.actions.find((a: any) => a.id === 'warga').open(app); });
    const row = page.locator('#sheet [data-rid]').nth(25);
    const id = await row.getAttribute('data-rid');
    await row.scrollIntoViewIfNeeded();
    await row.click();
    // "No job" is always allowed, and picking it sends the player back to the list.
    await page.locator('#sheet .action .btn').first().click();
    const back = page.locator(`#sheet [data-rid="${id}"]`);
    await expect(back).toBeInViewport();
    await expect(back).toBeFocused();
    expect(await page.locator('#sheet').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  });

  test('the Buku Combo filters its grid and a tile opens the whole entry; Warga groups and filters people', async ({ page }) => {
    await start(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.residents.push({ id: app.s.nextResidentId++, name: 'Pak Idle', job: 'none', pensiun: 0, fake: 0, arrived: 0 });
    });
    await dismissModals(page);
    await openPanel(page, 'combo');
    const tiles = page.locator('#sheet .ls-tile');
    const all = await tiles.count();
    expect(all).toBeGreaterThan(4);
    // One card per row, the full width of the sheet.
    const [a, b] = [(await tiles.nth(0).boundingBox())!, (await tiles.nth(1).boundingBox())!];
    expect(b.y).toBeGreaterThan(a.y + a.height - 1);
    expect(Math.abs(a.x - b.x)).toBeLessThan(1);
    expect(a.width).toBeGreaterThan(page.viewportSize()!.width * 0.8);
    // The effect keeps to two lines on the tile.
    const desc = tiles.first().locator('.ls-desc');
    const lines = await desc.evaluate((el) => Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)));
    expect(lines).toBeLessThanOrEqual(2);
    // A card opens the whole entry below it, and again closes it.
    await tiles.first().click();
    await expect(page.locator('#sheet .ls-detail')).toBeVisible();
    expect(await tiles.first().evaluate((el) => el.nextElementSibling?.classList.contains('ls-detail'))).toBe(true);
    await expect(tiles.first()).toHaveAttribute('aria-expanded', 'true');
    await expectLegible(page, 'Buku Combo entry');
    await tiles.first().click();
    await expect(page.locator('#sheet .ls-detail')).toBeHidden();
    // Each filter shows only its state, and the counts add up.
    let sum = 0;
    for (const k of ['active', 'found', 'todo']) {
      await page.locator(`#sheet [data-filter="${k}"]`).click();
      await expect(page.locator(`#sheet [data-filter="${k}"]`)).toHaveAttribute('aria-pressed', 'true');
      const n = await tiles.count();
      if (n) expect(await page.locator(`#sheet .ls-tile:not(.${k})`).count()).toBe(0);
      sum += n;
    }
    expect(sum).toBe(all);
    await page.locator('.sheet-head .btn-icon').click();

    await openPanel(page, 'warga');
    const people = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.residents.length);
    await expect(page.locator('#sheet .ls-chip')).toHaveCount(people);
    await expect(page.locator('#sheet .ls-group.idle')).toHaveCount(1);
    await page.locator('#sheet [data-filter="idle"]').click();
    await expect(page.locator('#sheet .ls-group')).toHaveCount(1);
    await expect(page.locator('#sheet .ls-chip', { hasText: 'Pak Idle' })).toBeVisible();
    // Warga carry no stars: those belong to staff. Experience is a line in a resident's own sheet.
    await expect(page.locator('#sheet [data-filter="level"]')).toHaveCount(0);
    await expect(page.locator('#sheet .ls-stars')).toHaveCount(0);
    await page.locator('#sheet .ls-chip').first().click();
    await expect(page.locator('#res-xp')).toBeVisible();
    await expectLegible(page, 'resident experience line');
  });

  test('stat words become icons, combo tiles show data chips, and Rp amounts stay words', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await openPanel(page, 'combo');
    const tile = page.locator('#sheet .ls-tile').first();
    // Tongkrongan, the first combo: warung income, plus two per-month stats.
    await expect(tile.locator('.ls-desc .ls-amt')).toHaveCount(3);
    await expect(tile.locator('.ls-desc')).toContainText(/x1[,.]5/);
    await expect(tile).toHaveAttribute('aria-label', /Tongkrongan/);
    await tile.click();
    const detail = page.locator('#sheet .ls-detail');
    await expect(detail).toBeVisible();
    // The detail effect is running text, so the observer iconifies its stat words.
    await expect(detail.locator('[data-stat]')).toHaveCount(2);
    const detailText = await detail.textContent();
    expect(detailText).not.toContain('Popularitas');
    // Tapping an icon shows its one-line name, and the toast itself stays plain.
    await detail.locator('[data-stat]').first().click();
    await expect(page.locator('.stat-toast')).toBeVisible();
    await expect(page.locator('.stat-toast')).toHaveAttribute('data-plain', '');
    await page.locator('.sheet-head .btn-icon').click();
    await openPanel(page, 'wacana');
    await page.locator('#sheet [data-wacana="digital"]').click();
    // Kerja +5 in a policy's effect is the Kerja icon and the number.
    await expect(page.locator('#sheet [data-col="realisasi"] [data-stat="kerja"]')).toHaveCount(1);
    expect(await page.locator('#sheet').textContent()).not.toMatch(/Kerja \+?\d/);
    // Money in running text is the coin and the amount, never "Rp".
    await expect(page.locator('#sheet .stat-pair', { hasText: /40(rb|k)/ }).first()).toBeVisible();
    await expect(page.locator('#sheet .stat-pair', { hasText: /40(rb|k)/ }).first().locator('[data-stat="rupiah"]')).toHaveCount(1);
    expect(await page.locator('#sheet').textContent()).not.toMatch(/Rp ?\d/);
  });

  test('the goal opens on tap to every goal left and closes again', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const text = page.locator('#goal .goal-text');
    const now = page.locator('#goal-now');
    await expect(now).toHaveAttribute('data-more', 'true');
    await now.click();
    await expect(now).toHaveAttribute('aria-expanded', 'true');
    expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await now.click();
    await expect(now).toHaveAttribute('aria-expanded', 'false');
  });

  test('wheel and pinch zoom in and out in whole steps, and a pinch is not a tap', async ({ page, browserName }) => {
    // CDP (CPU throttle, touch points) and the mouse wheel exist only in Chromium; WebKit nightly runs the rest.
    test.skip(browserName !== 'chromium', 'Needs CDP, which only Chromium has.');
    await start(page);
    await dismissModals(page);
    const scale = () => page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.scale as number);
    const box = (await page.locator('#map').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const s0 = await scale();
    await page.mouse.move(cx, cy);
    await page.mouse.wheel(0, -120);
    await expect.poll(scale).toBe(s0 + 1);
    await page.mouse.wheel(0, 120);
    await page.mouse.wheel(0, 120);
    await expect.poll(scale).toBe(s0 - 1);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', d: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] });
    const before = await scale();
    await touch('touchStart', 20);
    for (const d of [30, 40, 50, 60]) await touch('touchMove', d);
    await touch('touchEnd', 0);
    await expect.poll(scale).toBeGreaterThan(before);
    await expect(page.locator('#modal')).toBeHidden();
    await expect(page.locator('#sheet')).toBeHidden();
    await expectLegible(page, 'zoomed map');
  });

  test('a 3x3 Lapangan opens from a tap on its middle at default and zoomed-in scale', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      app.s.buildings.push({ uid: 9001, def: 'lapangan', x: k.x - 4, y: k.y - 4, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      app.refresh();
    });
    for (const zoom of [0, 1]) {
      if (zoom) await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.zoomBy(1));
      await page.waitForTimeout(150);
      // The middle tile of the field, not the building's own corner tile.
      const at = await page.evaluate(() => {
        const app = (window as unknown as { pakrt: any }).pakrt;
        const b = app.s.buildings.find((o: any) => o.uid === 9001);
        // Zoomed in, a short view can leave the field above the top edge. Nudge it just inside, no more.
        const r = document.getElementById('map')!.getBoundingClientRect();
        const c0 = app.view.tileCentre(b.x + 1, b.y + 1);
        if (c0.y < 40) app.view.panBy(0, 40 - c0.y);
        // Keep it clear of the frame's satellite view in the top-right corner.
        const sat = document.getElementById('cs-sat')!.getBoundingClientRect();
        const c1 = app.view.tileCentre(b.x + 1, b.y + 1);
        if (sat.width && c1.y < sat.bottom - r.top + 16 && c1.x > sat.left - r.left - 24) app.view.panBy(sat.left - r.left - 24 - c1.x, 0);
        const c = app.view.tileCentre(b.x + 1, b.y + 1);
        return { x: r.left + c.x, y: r.top + c.y };
      });
      await page.mouse.click(at.x, at.y);
      await expect(page.locator('#sheet')).toBeVisible();
      await expect(page.locator('#sheet h2').first()).toContainText('Lapangan');
      await page.locator('#sheet .sheet-head .btn-icon').click();
    }
  });
});

test.describe('map taps', () => {
  test('a tap on a building hidden behind a taller one still opens it', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const at = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const k = app.s.buildings.find((b: any) => b.def === 'kantorRT');
      const mk = (uid: number, def: string, x: number, y: number) => ({ uid, def, x, y, level: 1, status: 'active', timer: 0, invested: 0, placedAt: 0 });
      // The Warung sits behind; a taller Kantor RT one tile down-screen of it covers its sprite.
      app.s.buildings.push(mk(9101, 'warung', k.x - 5, k.y - 5), mk(9102, 'kantorRT', k.x - 4, k.y - 4));
      app.refresh();
      const r = document.getElementById('map')!.getBoundingClientRect();
      const c = app.view.tileCentre(k.x - 5, k.y - 5);
      return { x: r.left + c.x, y: r.top + c.y };
    });
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('#sheet h2').first()).toContainText(lang() === 'en' ? 'Warung' : 'Warung');
  });
});

test.describe('level art and menu icons', () => {
  test('upgrading the last piece of a combo lights it up at once, with its card', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const uid = await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      const s = app.s;
      s.res.rupiah = 1e9;
      // Sayur Segar needs a Kebun Sayur beside a Warung at level 2. An empty corner, the Warung at 1.
      const add = (def: string, x: number, y: number, level: number) => {
        const b = { uid: s.nextUid++, def, x, y, level, status: 'active', timer: 0, invested: 0, placedAt: s.month };
        s.buildings.push(b);
        return b;
      };
      const w = add('warung', 0, 0, 1);
      add('kebunSayur', 1, 0, 1);
      app.inspect(w.uid);
      return w.uid;
    });
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.discovered.includes('sayurSegar'))).toBe(false);
    await page.locator('#sheet .btn', { hasText: lang() === 'en' ? 'Upgrade to Lv 2' : 'Naikkan ke Lv 2' }).click();
    expect(await page.evaluate((u) => (window as unknown as { pakrt: any }).pakrt.s.buildings.find((b: any) => b.uid === u).level, uid)).toBe(2);
    expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.s.discovered.includes('sayurSegar'))).toBe(true);
    // The card comes at the next quiet moment, without a week passing.
    await page.locator('#sheet .sheet-head .btn-icon').last().click();
    await expect(page.locator('#modal')).toContainText('Sayur Segar');
  });

  test('the panel shows the level as a roof badge, the next level as a diff, and nothing extra at the top level', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const open = (level: number) => page.evaluate((lv) => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.res.rupiah = 1e9;
      const b = app.s.buildings.find((o: any) => o.def === 'rumah');
      b.level = lv;
      // Fill every bed, so this house cannot be torn down.
      const beds = app.s.buildings.reduce((n: number, o: any) => n + (o.noRoad ? 0 : ({ rumah: [3, 4, 5] } as any)[o.def]?.[o.level - 1] ?? 0), 0);
      while (app.s.residents.length < beds) app.s.residents.push({ id: app.s.nextResidentId++, name: 'Bu Sri', job: 'none', pensiun: 0, fake: 0, arrived: 0 });
      app.inspect(b.uid);
    }, level);
    await open(2);
    const badge = page.locator('#sheet h2 .level-badge');
    await expect(badge).toHaveAttribute('data-level', '2');
    await expect(badge).toHaveAttribute('data-state', 'up');
    expect(await badge.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    await expect(page.locator('#sheet .level-strip')).toHaveCount(0);
    // One source for the numbers: the description, the occupancy and the diff all read level 2.
    await expect(page.locator('#sheet .inspect-head .effect')).toContainText(lang() === 'en' ? 'Houses 4 residents' : 'Menampung 4 warga');
    await expect(page.locator('#sheet .occupancy')).toContainText('/4');
    await expect(page.locator('#sheet .btn', { hasText: lang() === 'en' ? 'Upgrade to Lv 3' : 'Naikkan ke Lv 3' })).toBeEnabled();
    await expect(page.locator('#sheet .upgrade-diff')).toContainText('4 → 5');
    await expectLegible(page, 'building panel with an upgrade');

    await open(3);
    await expect(badge).toHaveAttribute('data-state', 'max');
    await expect(page.locator('#sheet .btn', { hasText: lang() === 'en' ? 'Upgrade' : 'Naikkan' })).toHaveCount(0);
    await expect(page.locator('#sheet')).not.toContainText(lang() === 'en' ? 'Max level' : 'Level maks');
    await expect(page.locator('#sheet .inspect-head .status')).toHaveCount(0);
    // A disabled Bongkar says why in one grey line, not a red list.
    await expect(page.locator('#sheet .missing')).toHaveCount(0);
    await expect(page.locator('#sheet .reason').last()).toContainText(lang() === 'en' ? 'Move them to another house first' : 'Pindahkan dulu ke rumah lain');
    await expectLegible(page, 'building panel at the top level');
  });

  test('every menu tile has a drawn icon', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    const imgs = page.locator('#sheet .tile img');
    expect(await imgs.count()).toBeGreaterThan(5);
    for (const img of await imgs.all()) {
      expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth >= 32)).toBe(true);
      expect(await img.getAttribute('width')).toBe('32');
    }
    await expectLegible(page, 'menu with icons');
  });
});

test.describe('sheets keep their place', () => {
  test('the Build tab row does not jump when switching tabs', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await skipTips(page);
    await seed(page);
    await page.evaluate(() => ((window as unknown as { pakrt: any }).pakrt.speed = 0));
    await page.locator('#dock-build').click();
    const tabs = page.locator('.sheet .tabs .tab');
    const n = await tabs.count();
    expect(n).toBeGreaterThan(1);
    let top: number | undefined;
    for (let i = 0; i < n; i++) {
      await tabs.nth(i).click();
      const y = (await tabs.first().boundingBox())!.y;
      top ??= y;
      expect(Math.abs(y - top), `tab ${i} moved the tab row`).toBeLessThanOrEqual(1);
    }
  });

  test('the SK choices stack at the same width', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await skipTips(page);
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.stage.stars.rt = 3;
      app.s.stage.sk = 'offered';
      app.refresh();
    });
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await page.locator('#stage-btn').click();
    const widths = await page.locator('.sheet > .btn').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
    expect(widths.length).toBeGreaterThan(1);
    expect(new Set(widths).size, `button widths ${widths}`).toBe(1);
    await expectLegible(page, 'stage sheet');
  });
});

test.describe('console frame and theme', () => {
  test('two slim top rows, a goal pill, an equal dock, in light by default, then dark and back', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const tall = page.viewportSize()!.height > 640;
    // Row 1 is time (play, speed, date, 2045), row 2 is money (the resources).
    const r1 = (await page.locator('#cs-row1').boundingBox())!;
    const r2 = (await page.locator('#cs-row2').boundingBox())!;
    for (const id of ['#pause-btn', '#speed-btn', '#cs-date', '#emas']) {
      const b = (await page.locator(id).boundingBox())!;
      expect(b.y >= r1.y - 1 && b.y + b.height <= r1.y + r1.height + 1, `${id} in the time row`).toBe(true);
    }
    expect((await page.locator('#hud').boundingBox())!.y).toBeGreaterThanOrEqual(r2.y - 1);
    // Each top row stays one slim line, about half the old 48 to 60px rows.
    expect(r1.height).toBeLessThanOrEqual(34);
    expect(r2.height).toBeLessThanOrEqual(34);
    // Play/pause and speed are one size, side by side.
    const pb = (await page.locator('#pause-btn').boundingBox())!;
    const sb = (await page.locator('#speed-btn').boundingBox())!;
    expect(Math.round(pb.width)).toBe(Math.round(sb.width));
    expect(Math.round(pb.height)).toBe(Math.round(sb.height));
    expect(Math.round(pb.y)).toBe(Math.round(sb.y));
    // The goal floats on the map, not in a row of its own.
    const goal = (await page.locator('#goal').boundingBox())!;
    const map = (await page.locator('#map').boundingBox())!;
    expect(goal.y).toBeGreaterThanOrEqual(map.y);
    await (tall ? expect(page.locator('#cs-sat')).toBeVisible() : expect(page.locator('#cs-sat')).toBeHidden());
    // The dock: Build keeps a third of the bar, then three equal buttons, Warga, Staf and Menu.
    const dock = await Promise.all(['#dock-warga', '#dock-staff', '#menu-btn'].map(async (id) => (await page.locator(id).boundingBox())!));
    const build = (await page.locator('#dock-build').boundingBox())!;
    const bar = (await page.locator('#mainbar').boundingBox())!;
    expect(Math.abs(build.width - (bar.width - 12) / 3)).toBeLessThanOrEqual(1);
    expect(Math.abs(build.height - dock[0].height)).toBeLessThanOrEqual(1);
    for (const d of dock) {
      expect(Math.abs(d.width - dock[0].width)).toBeLessThanOrEqual(1);
      expect(Math.abs(d.height - dock[0].height)).toBeLessThanOrEqual(1);
    }
    // Build, Warga and Staf live in the dock only, so the Menu does not list them twice.
    await page.locator('#menu-btn').click();
    await expect(page.locator('#act-build')).toHaveCount(0);
    await expect(page.locator('#act-warga')).toHaveCount(0);
    await expect(page.locator('#act-staff')).toHaveCount(0);
    await page.locator('.sheet-head .btn-icon').click();
    // No rail, quick tabs or SYSTEM button from earlier frames.
    for (const id of ['#cs-rail', '#cs-tabs', '#cs-system', '#cs-title']) await expect(page.locator(id)).toHaveCount(0);
    const dark = () => page.evaluate(() => document.documentElement.classList.contains('theme-dark'));
    expect(await dark()).toBe(false);
    await expectLegible(page, 'console frame, light');
    expect(map.width).toBeGreaterThanOrEqual(page.viewportSize()!.width - 1);
    if (tall) {
      const sat = (await page.locator('#cs-sat-map').boundingBox())!;
      const before = await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.ox);
      await page.mouse.click(sat.x + 4, sat.y + 4);
      expect(await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.view.ox)).not.toBe(before);
    }
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    await page.locator('#sheet [data-theme="dark"]').click();
    await expect(page.locator('#sheet [data-theme="dark"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await dark()).toBe(true);
    await expectLegible(page, 'settings, dark theme');
    await page.locator('.sheet-head .btn-icon').click();
    await expectLegible(page, 'console frame, dark');
    await page.reload();
    await passHome(page);
    expect(await dark()).toBe(true);
    await page.locator('#menu-btn').click();
    await page.locator('#act-settings').click();
    await page.locator('#sheet [data-theme="light"]').click();
    expect(await dark()).toBe(false);
  });

  test('light and dark share the same layout and sizes', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    const boxes = () => page.evaluate(() =>
      ['cs-row1', 'cs-row2', 'hud', 'goal', 'emas', 'stage', 'map', 'cs-sat', 'bottombar', 'pause-btn', 'speed-btn', 'dock-build', 'dock-warga', 'dock-staff', 'menu-btn'].map((id) => {
        const r = document.getElementById(id)!.getBoundingClientRect();
        return `${id} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`;
      }),
    );
    const light = await boxes();
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.settings.theme = 'dark';
      app.applySettings();
    });
    expect(await page.evaluate(() => document.documentElement.classList.contains('theme-dark'))).toBe(true);
    expect(await boxes()).toEqual(light);
  });

  test('a notice shows as a toast over the map, fades, and stays in the Log', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.notice({ title: 'Toast test', body: 'It fades.', tone: 'info' }));
    const toast = page.locator('#ticker');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('Toast test');
    // It floats inside the map, not in a band of its own.
    const tb = (await toast.boundingBox())!;
    const mb = (await page.locator('#map').boundingBox())!;
    expect(tb.y).toBeGreaterThanOrEqual(mb.y);
    expect(tb.y + tb.height).toBeLessThanOrEqual(mb.y + mb.height + 1);
    await expectLegible(page, 'notice toast');
    await expect(toast).toBeHidden({ timeout: 6000 });
    await page.locator('#menu-btn').click();
    await page.locator('#act-log').click();
    await expect(page.locator('#sheet')).toContainText('Toast test');
  });

  test('every panel opens: Build, Warga and Staf from the dock, the rest from Menu', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    for (const id of ['build', 'wacana', 'log', 'stats', 'warga', 'staff', 'settings']) {
      await openPanel(page, id);
      await expect(page.locator('#sheet')).toBeVisible();
      await page.locator('.sheet-head .btn-icon').click();
      await expect(page.locator('#sheet')).toBeHidden();
    }
  });
  test('the phone back gesture closes the top panel and asks before leaving', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    for (const id of ['build', 'log', 'settings']) {
      await openPanel(page, id);
      await expect(page.locator('#sheet')).toBeVisible();
      await page.goBack();
      await expect(page.locator('#sheet')).toBeHidden();
      await expect(page.locator('#back-hint')).toBeHidden();
    }
    // On the bare map the first back only warns, and the page stays put.
    await page.goBack();
    await expect(page.locator('#back-hint')).toBeVisible();
    await expect(page.locator('#map')).toBeVisible();
  });
});

// UI.md rule 18: a label sits in the vertical middle of its button, pill or bar.
test.describe('vertical centring', () => {
  test('labels sit in the middle of buttons, pills and bars on every main screen', async ({ page }) => {
    test.setTimeout(180_000);
    const off: string[] = [];
    const check = async (where: string) => {
      for (const o of await scanCentring(page)) off.push(`${where}: "${o.text}" ${o.above}px above, ${o.below}px below`);
    };
    const close = async () => {
      if (await page.locator('#sheet').isVisible()) await page.locator('#sheet .sheet-head .btn-icon').last().click();
    };
    await page.goto(`/?debug&lang=${lang()}`);
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.evaluate(() => document.fonts.ready);
    await check('home');
    // No save: Mulai goes straight to naming.
    await page.locator('#home-start').click();
    await check('setup');
    await page.locator('#home-begin').click();
    await dismissModals(page);
    await check('main screen');
    await seed(page);
    await dismissModals(page);
    await page.locator('#goal-now').click();
    await check('goal list open');
    await page.locator('#goal-now').click();
    for (const id of ['build', 'warga', 'staff', 'wacana', 'stats', 'settings']) {
      await openPanel(page, id);
      await check(id);
      await close();
      await dismissModals(page);
    }
    // The promotion card, where Hari saw the labels hug the top (2026-11-01).
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.speed = 0;
      app.s.stage.stars[app.s.stage.current] = 3;
      app.s.stage.sk = 'offered';
      app.refresh();
    });
    await dismissModals(page);
    await page.locator('#menu-btn').click();
    await check('menu');
    await page.locator('#stage-btn').click();
    await page.locator('#sk-decline').scrollIntoViewIfNeeded();
    await check('promotion');
    await close();
    await page.evaluate(() => {
      const app = (window as unknown as { pakrt: any }).pakrt;
      app.s.pendingEvent = 'hajatan';
      app.showEvent();
    });
    await expect(page.locator('#modal .card.event')).toBeVisible();
    await check('event card');
    expect(off, off.join('\n')).toEqual([]);
  });
});

// UI.md rule 15: a tab set holds one kind of thing. Collections open from a header button, never as a tab.
test.describe('tab sets', () => {
  test('each tab set holds one kind of thing', async ({ page }) => {
    await start(page);
    await dismissModals(page);
    await seed(page);
    await dismissModals(page);
    const kinds = async (list: string) => page.locator(list).evaluate((el) => [...new Set([...el.children].filter((c) => !(c as HTMLElement).hidden && !c.classList.contains('ls-empty')).map((c) => c.className.split(' ')[0]))]);
    // Build: every tab lists buildings to place, and only buildings.
    await openPanel(page, 'build');
    const tabs = page.locator('#sheet .build-tabs .tab');
    for (let i = 0; i < (await tabs.count()); i++) {
      await tabs.nth(i).click();
      expect(await kinds('#sheet .build-list'), `Build tab ${i + 1}`).toEqual(['build-row']);
    }
    // The Combo book is a collection: a header button, not a tab. Its filters show combo tiles only.
    await expect(page.locator('#sheet .build-tabs #combo-open')).toHaveCount(0);
    await page.locator('#sheet #combo-open').click();
    const filters = page.locator('#sheet .ls-tabs .tab');
    for (let i = 0; i < (await filters.count()); i++) {
      await filters.nth(i).click();
      const k = await kinds('#sheet .ls-grid');
      expect(k.filter((c) => c !== 'ls-detail'), `Combo filter ${i + 1}`).toEqual(k.length ? ['ls-tile'] : []);
    }
    await page.locator('#sheet .sheet-head .btn-icon').last().click();
    // Warga: both filters list groups of people.
    await openPanel(page, 'warga');
    const wf = page.locator('#sheet .ls-tabs .tab');
    for (let i = 0; i < (await wf.count()); i++) {
      await wf.nth(i).click();
      const k = await kinds('#sheet .ls-groups');
      expect(k, `Warga filter ${i + 1}`).toEqual(k.length ? ['ls-group'] : []);
    }
  });
});

// UI.md rules 13 and 14, counted on every sheet, pop-up and the home screens. Screens that still fail are in
// DENSITY_ALLOW with a cap at today's counts, so a screen can only get better. When one is fixed, delete its entry.
test.describe('density and hierarchy', () => {
  test('every screen stays inside the word and primary-button limits', async ({ page }) => {
    test.setTimeout(240_000);
    page.setDefaultTimeout(8000);
    const rows: ScreenCount[] = [];
    // UI.md rule 16: buttons, tabs, chips and pills hold 6 words or fewer, checked on the same screens.
    const long: string[] = [];
    const take = async (screen: string, sel: string) => {
      const r = await countScreen(page, screen, sel);
      if (r) rows.push(r);
      for (const l of await scanLabelWords(page)) if (!long.some((x) => x.endsWith(`"${l.text}"`))) long.push(`${screen}: ${l.words} words "${l.text}"`);
    };
    const dismiss = async () => {
      for (let i = 0; i < 20; i++) {
        if (await page.locator('#howto').isVisible()) {
          await take('howto', '#howto');
          await page.locator('#howtoGo').click();
          await page.waitForTimeout(300);
        } else if (await page.locator('#modal').isVisible()) {
          const title = ((await page.locator('#modal h2').first().textContent().catch(() => '')) ?? '').trim().slice(0, 24);
          await take(`modal ${title}`, '#modal');
          if (await page.locator('#modal .card.event').isVisible()) await page.locator('#modal .card.event .btn').first().click();
          else await page.locator('#modal').click({ position: { x: 8, y: 8 } });
          await page.waitForTimeout(600);
        } else return;
      }
    };
    const closeSheet = async () => {
      // A few Menu entries open a full screen or a card instead of the sheet. Nothing to close then.
      if (await page.locator('#sheet').isVisible()) await page.locator('#sheet .sheet-head .btn-icon').last().click();
      await page.waitForTimeout(250);
    };
    await page.goto(`/?debug&lang=${lang()}`);
    await page.waitForFunction(() => (window as unknown as { pakrt?: unknown }).pakrt);
    await page.evaluate(() => document.fonts.ready);
    await take('home', '#home');
    // No save: Mulai goes straight to naming, so there is no choose screen to take.
    await page.locator('#home-start').click();
    await take('setup', '#home');
    await page.locator('#home-begin').click();
    await dismiss();
    await page.evaluate(() => (window as unknown as { pakrtTips: { seeAll(): void } }).pakrtTips.seeAll());
    await page.evaluate(async () => { await (window as unknown as { pakrt: any }).pakrt.loadSeed('kel'); });
    await page.waitForTimeout(800);
    await dismiss();
    await page.locator('#menu-btn').click();
    await take('menu', '#sheet');
    const ids = await page.$$eval('#sheet [id^="act-"]', (els) => els.map((e) => e.id.slice(4)));
    await closeSheet();
    for (const id of [...ids, 'build', 'warga', 'staff']) {
      await dismiss();
      if (id === 'build' || id === 'warga' || id === 'staff') await page.locator(`#dock-${id}`).click();
      else {
        await page.locator('#menu-btn').click();
        await page.waitForTimeout(200);
        await page.locator(`#act-${id}`).click();
      }
      await page.waitForTimeout(400);
      if (await page.locator('#sheet').isVisible()) await take(id, '#sheet');
      if (id === 'build') {
        const tabs = await page.$$('#sheet .tabs .tab');
        for (let i = 1; i < tabs.length; i++) {
          await tabs[i].click();
          await page.waitForTimeout(200);
          await take(`build tab ${i + 1}`, '#sheet');
        }
      }
      if (id === 'wacana') {
        await page.locator('#sheet .wac-row').first().click();
        await take('wacana detail', '#sheet');
      }
      await closeSheet();
    }
    for (let i = 0; i < 60; i++) {
      await page.evaluate(() => (window as unknown as { pakrt: any }).pakrt.runTick());
      if (await page.locator('#modal .card.event').isVisible()) {
        await take('event', '#modal');
        await page.locator('#modal .card.event .btn').first().click();
        await page.waitForTimeout(400);
        await take('event result', '#modal');
        break;
      }
      if (await page.locator('#modal').isVisible()) {
        await page.locator('#modal').click({ position: { x: 8, y: 8 } });
        await page.waitForTimeout(500);
      }
    }
    expect(rows.length, 'screens counted').toBeGreaterThan(10);
    if (process.env.DENSITY_OUT) (await import('node:fs')).writeFileSync(`${process.env.DENSITY_OUT}-${test.info().project.name}.json`, JSON.stringify(rows, null, 1));
    const over: string[] = [];
    for (const r of rows) {
      const cap = { ...LIMITS, ...DENSITY_ALLOW[r.screen] };
      for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
        if (r[k] > cap[k]) over.push(`${r.screen}: ${k} ${r[k]} > ${cap[k]}`);
      }
    }
    expect(over, 'screens over the UI.md rule 13 and 14 limits (or their allowlist cap)').toEqual([]);
    expect(long, 'labels over the UI.md rule 16 limit of 6 words').toEqual([]);
  });
});
