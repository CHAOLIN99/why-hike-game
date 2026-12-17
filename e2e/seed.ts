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
