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
