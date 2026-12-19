import type { Page } from '@playwright/test';

/** Nothing is stored on the device, so a test sets up its state in memory and redraws the title. */
export const seed = (page: Page, s: object) =>
  page.evaluate((s) => {
    const w = window as any;
    Object.assign(w.__save, s);
    const title = w.__game.scene.getScene('Title');
    return new Promise((done) => {
      title.events.once('create', done);
      title.scene.restart();
    });
  }, s);

/** Collects page and console errors, for a test to expect none at its end. */
export const watchErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
};

/** Advance the sleeping game `frames` frames, then draw one. */
export const step = (page: Page, frames = 1) =>
  page.evaluate((frames) => {
    const g = (window as any).__game;
    (window as any).__t ??= performance.now();
    for (let i = 0; i < frames; i++) g.scene.update(((window as any).__t += 40), 40);
    g.step(((window as any).__t += 40), 40);
  }, frames);

/** Inside a hut, with a key or finger already held: run the game until the hiker stands at `spot`, and say where they got to. Nothing is drawn: CI draws each frame slowly. */
export const walkUntil = (page: Page, spot: string): Promise<string> =>
  page.evaluate((spot) => {
    const g = (window as any).__game;
    const { ui } = g.scene.getScene('Climb').room;
    for (let i = 0; i < 800 && ui.spot() !== spot; i++) g.scene.update(((window as any).__t += 40), 40);
    return ui.spot();
  }, spot);

export const isActive = (page: Page, key: string) => page.evaluate((key) => (window as any).__game?.scene.isActive(key), key);

/** Rain, wind or a storm slow the walk, so tests that check a distance walked need a clear day. */
export const clearDay = (page: Page) =>
  page.evaluate(() => (window as any).__game.registry.set('weather', { blocks: Array(9).fill('sun'), forecast: Array(9).fill(0), outlook: Array(9).fill('sun') }));

/** Puts the hiker at the door of the climb's `i`th hut or camp. */
export const standAtDoor = (page: Page, i = 0) =>
  page.evaluate((i) => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.encounters = []; // jumping ahead would otherwise trip the trail events in between
    s.x = s.doors(s.m.stops.filter((st: any) => st.kind !== 'landmark')[i])[0];
    s.y = s.groundY(s.x);
    s.cameras.main.setLerp(1, 1);
  }, i);

/** Where the visible text starting with `s` is, in game pixels; null if there is none. */
export const findText = (page: Page, sceneKey: string, s: string) =>
  page.evaluate(
    ([sceneKey, s]) => {
      const all: any[] = [];
      const walk = (list: any[]) => list.forEach((o) => (all.push(o), o.list && o.visible !== false && walk(o.list)));
      const scene = (window as any).__game.scene.getScene(sceneKey);
      walk(scene.children.list);
      const t = all.find((o) => o.type === 'Text' && o.visible && o.text.startsWith(s));
      if (!t) return null;
      const b = t.getBounds();
      // Signs in the world move with the camera; the HUD does not. A Text in a menu follows its outermost container.
      let top = t;
      while (top.parentContainer) top = top.parentContainer;
      const cam = scene.cameras.main;
      return { x: b.centerX - cam.scrollX * top.scrollFactorX, y: b.centerY - cam.scrollY * top.scrollFactorY };
    },
    [sceneKey, s],
  );
