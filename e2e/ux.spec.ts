import { expect, test, type Page } from '@playwright/test';

// Every mountain should look and read the same way: no text running off the screen or
// out of its panel, no two labels on top of each other. For each mountain this walks
// through base camp, the climb HUD (with the longest status line), a hut or camp, an
// encounter, the summit and the result screen, checking the text on screen and saving
// a screenshot of each (CI uploads them).

const MOUNTAINS = ['fuji', 'kilimanjaro', 'montBlanc', 'matterhorn', 'aconcagua', 'denali', 'k2', 'everest'];
const ALL_SUMMITS = ['Mount Fuji', 'Kilimanjaro', 'Mont Blanc', 'Matterhorn', 'Aconcagua', 'Denali', 'K2'];

/**
 * Problems with the visible text of a scene, or of one panel in it: text outside `box`,
 * or two texts overlapping by more than a few pixels. Runs in the page.
 */
const textProblems = (page: Page, sceneKey: string, panel?: string, box = [0, 0, 1280, 720]) =>
  page.evaluate(
    ([sceneKey, panel, box]) => {
      const s = (window as any).__game.scene.getScene(sceneKey);
      const flat = (list: any[]): any[] => list.flatMap((o) => (o.list ? flat(o.list) : [o]));
      const root = panel ? s[panel].list : s.children.list.filter((o: any) => o.scrollFactorX === 0 || s.scene.key !== 'Climb');
      const texts = flat(root)
        .filter((o: any) => o.type === 'Text' && o.visible && o.alpha > 0 && o.text && (!o.parentContainer || o.parentContainer.visible))
        .map((o: any) => ({ t: o.text.split('\n')[0], b: o.getBounds() }));
      const [x0, y0, x1, y1] = box as number[];
      const out = texts.filter(({ b }) => b.left < x0 - 1 || b.top < y0 - 1 || b.right > x1 + 1 || b.bottom > y1 + 1).map(({ t, b }) => `outside: "${t}" ${Math.round(b.left)},${Math.round(b.top)}–${Math.round(b.right)},${Math.round(b.bottom)}`);
      const overlaps: string[] = [];
      for (let i = 0; i < texts.length; i++)
        for (let j = i + 1; j < texts.length; j++) {
          const a = texts[i].b;
          const b = texts[j].b;
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (w > 3 && h > 3) overlaps.push(`overlap: "${texts[i].t}" / "${texts[j].t}"`);
        }
      return [...out, ...overlaps];
    },
    [sceneKey, panel, box] as const,
  );

/** Advance the paused game by hand and draw one frame. */
const step = (page: Page, frames = 1, keys: { D?: boolean; A?: boolean } = {}) =>
  page.evaluate(
    ([frames, keys]) => {
      const g = (window as any).__game;
      const s = g.scene.getScene('Climb');
      (window as any).__t ??= performance.now();
      if (s?.keys) for (const k of ['A', 'D'] as const) s.keys[k].isDown = !!keys[k];
      for (let i = 0; i < frames; i++) g.scene.update(((window as any).__t += 40), 40);
      if (s?.keys) s.keys.A.isDown = s.keys.D.isDown = false;
      s?.cameras?.main?.setLerp(1, 1);
      g.step(((window as any).__t += 40), 40);
      g.step(((window as any).__t += 40), 40);
    },
    [frames, keys] as const,
  );

for (const id of MOUNTAINS) {
  test(`${id}: every screen reads cleanly`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const shot = (name: string) => page.screenshot({ path: `test-results/ux-${id}-${name}.png` });

    await page.goto('/');
    // Every gear item owned so the shop shows "Owned" rows, and a full pack.
    const gear = ['rainJacket', 'boots', 'headlamp', 'filter', 'downJacket', 'crampons', 'oxygen', 'expeditionPack'];
    await page.evaluate(([id, summits, gear]) => localStorage.setItem('why-hike/save/v1', JSON.stringify({ coins: 5000, hiker: 0, summits, mountain: id, gear, pack: { riceBall: 4, energyBar: 2, water: 3, sportsDrink: 2, firstAid: 2, meds: 1 } })), [id, ALL_SUMMITS, gear] as const);
    await page.reload();
    await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('Title'))).toBe(true);
    expect(await textProblems(page, 'Title'), 'title').toEqual([]);
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('BaseCamp'))).toBe(true);
    expect(await textProblems(page, 'BaseCamp'), 'base camp').toEqual([]);
    await shot('1-base-camp');
    // The shop has two tabs; the Gear tab must read cleanly too.
    await page.mouse.click(717, 170);
    await expect.poll(() => page.evaluate(() => (window as any).__game.scene.getScene('BaseCamp').shopTab)).toBe('gear');
    expect(await textProblems(page, 'BaseCamp'), 'shop gear tab').toEqual([]);
    await shot('1b-shop-gear');

    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => (window as any).__game.scene.isActive('Climb'))).toBe(true);
    await page.evaluate(() => (window as any).__game.loop.sleep());
    await step(page, 30, { D: true });
    expect(await textProblems(page, 'Climb'), 'climb HUD').toEqual([]);
    await shot('2-climb');

    // The pause menu lists the pack and all the gear.
    await page.keyboard.press('Escape');
    await step(page, 0);
    expect(await textProblems(page, 'Climb', 'pauseUi', [440, 170, 840, 550]), 'pause menu').toEqual([]);
    await shot('2b-paused');
    await page.keyboard.press('Escape');
    await step(page, 0);

    // The longest status line there can be, in a storm.
    await page.evaluate(() => {
      const s = (window as any).__game.scene.getScene('Climb');
      s.skyNow = () => 'storm';
      s.body = { ...s.body, wet: 1, hunger: 10, thirst: 10, health: 10, ams: 0.95, warmth: 5, blisters: true, sprain: true, frostbite: 10, stomachBug: true };
    });
    await step(page, 1);
    expect(await textProblems(page, 'Climb'), 'climb HUD, everything wrong').toEqual([]);
    await shot('3-status');

    // The first hut or camp: its door prompt, then its panel.
    const stop = await page.evaluate(() => {
      const s = (window as any).__game.scene.getScene('Climb');
      s.body = { ...s.body, wet: 0, hunger: 80, thirst: 80, health: 80, ams: 0, warmth: 50, blisters: false, sprain: false, frostbite: 0, stomachBug: false };
      s.skyNow = () => 'sun';
      s.encounters = [];
      const st = s.m.stops.find((x: any) => x.kind !== 'landmark');
      s.x = s.doors(st)[0];
      s.y = s.groundY(s.x);
      return { name: st.name, kind: st.kind };
    });
    await step(page, 2);
    expect(await page.evaluate(() => (window as any).__game.scene.getScene('Climb').doorPrompt.visible), `door prompt at ${stop.name}`).toBe(true);
    await shot('4-door');
    await page.evaluate(() => (window as any).__game.scene.getScene('Climb').toggleHut());
    await step(page, 0);
    // A hut is a room to walk into: its shop opens at the counter. A camp's tent has a menu.
    if (stop.kind === 'hut') {
      expect(await textProblems(page, 'Climb'), 'hut room').toEqual([]);
      await shot('5-room');
      await page.evaluate(() => {
        const g = (window as any).__game;
        const s = g.scene.getScene('Climb');
        s.keys.D.isDown = true;
        for (let i = 0; i < 400 && s.room.ui.spot() !== 'counter'; i++) g.scene.update(((window as any).__t += 40), 40);
        s.keys.D.isDown = false;
        s.toggleHut();
      });
      await step(page, 0);
    }
    expect(await textProblems(page, 'Climb', 'hutUi', [360, 100, 920, 620]), `${stop.kind} panel`).toEqual([]);
    await shot('5-stop');
    await page.evaluate(() => {
      const s = (window as any).__game.scene.getScene('Climb');
      s.toggleHut();
      if (s.room) s.leaveRoom(false);
    });

    // An encounter that names this mountain's food thief.
    await page.evaluate(() => (window as any).__game.scene.getScene('Climb').openEvent('thief'));
    await step(page, 0);
    expect(await textProblems(page, 'Climb', 'eventUi', [360, 200, 920, 420]), 'encounter panel').toEqual([]);
    await shot('6-encounter');
    await page.evaluate(() => {
      const s = (window as any).__game.scene.getScene('Climb');
      s.eventUi.list[s.eventUi.list.length - 1].emit('pointerup');
    });

    // The summit, then back down to the end of the climb.
    await page.evaluate(() => {
      const s = (window as any).__game.scene.getScene('Climb');
      s.body.ceilingM = 9000;
      s.x = s.m.summitX - 20;
      s.y = s.groundY(s.x);
    });
    await step(page, 10, { D: true });
    expect(await page.evaluate(() => (window as any).__game.scene.getScene('Climb').summited), 'summit reached').toBe(true);
    expect(await textProblems(page, 'Climb'), 'summit').toEqual([]);
    await shot('7-summit');
    await page.evaluate(() => {
      const g = (window as any).__game;
      const s = g.scene.getScene('Climb');
      const ends = s.m.stops.filter((x: any) => x.kind !== 'landmark');
      s.x = ends[ends.length - 1].x + 80;
      s.y = s.groundY(s.x);
    });
    await step(page, 40, { A: true });
    await page.evaluate(() => {
      const g = (window as any).__game;
      for (let i = 0; i < 80 && !g.scene.isActive('Result'); i++) g.scene.update(((window as any).__t += 50), 50);
    });
    await step(page, 0);
    expect(await page.evaluate(() => (window as any).__game.scene.isActive('Result'))).toBe(true);
    expect(await textProblems(page, 'Result'), 'result').toEqual([]);
    await shot('8-result');
    expect(errors).toEqual([]);
  });
}
