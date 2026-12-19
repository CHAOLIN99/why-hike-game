import { devices, expect, test, type Page } from '@playwright/test';
import { findText, isActive, standAtDoor, step, watchErrors } from './seed';

// A phone draws the 1280×720 game at about 0.6 scale: the climb's controls must
// still be a thumb's width, and no label may ask for a key the phone lacks.
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13 landscape'];
test.use(iphone);

/** Where a point given in game pixels is on the page. */
const onPage = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => {
      const { canvas, scale } = (window as any).__game;
      const r = canvas.getBoundingClientRect();
      return { x: r.left + x / scale.displayScale.x, y: r.top + y / scale.displayScale.y };
    },
    [x, y],
  );

const tapAt = async (page: Page, x: number, y: number) => {
  const p = await onPage(page, x, y);
  await page.touchscreen.tap(p.x, p.y);
};

const label = async (page: Page, scene: string, s: string) => (await findText(page, scene, s))!;

const texts = (page: Page, scene: string) =>
  page.evaluate((scene) => {
    const all: string[] = [];
    const walk = (list: any[]) => list.forEach((o) => (o.type === 'Text' ? all.push(o.text) : o.list && walk(o.list)));
    walk((window as any).__game.scene.getScene(scene).children.list);
    return all.join('\n');
  }, scene);

test('phone: upright asks to turn, sideways has thumb-sized controls and no key letters', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/');
  await expect(page.getByText('Turn your phone sideways to play')).toBeVisible();
  await page.screenshot({ path: 'test-results/phone-0-upright.png' });
  await page.setViewportSize(iphone.viewport);
  await expect(page.getByText('Turn your phone sideways to play')).toBeHidden();

  await expect.poll(() => isActive(page, 'Title')).toBe(true);
  await page.evaluate(() => Object.assign((window as any).__save, { coins: 300, pack: { riceBall: 2, water: 2 } }));
  // Turned sideways, the game widens to the phone's shape instead of leaving bars at the sides.
  await expect.poll(() => page.evaluate(() => Math.round((window as any).__game.canvas.getBoundingClientRect().width))).toBe(iphone.viewport.width);
  expect(await texts(page, 'Title')).not.toContain('(Enter)');
  const start = await label(page, 'Title', 'Start');
  await tapAt(page, start.x, start.y);
  await expect.poll(() => isActive(page, 'BaseCamp')).toBe(true);
  const camp = await texts(page, 'BaseCamp');
  expect(camp).not.toContain('(Enter)');
  expect(camp).not.toContain('(M)');
  await page.screenshot({ path: 'test-results/phone-0b-base-camp.png' });
  const climb = await label(page, 'BaseCamp', 'Start the climb');
  await tapAt(page, climb.x, climb.y);
  await expect.poll(() => isActive(page, 'Climb')).toBe(true);
  await page.evaluate(() => (window as any).__game.loop.sleep());
  await step(page);
  await page.screenshot({ path: 'test-results/phone-1-climb.png' });

  // Every pressable card in the climb, in CSS pixels: Apple asks for 44 points.
  const pads = await page.evaluate(() => {
    const { scene, scale } = (window as any).__game;
    return scene
      .getScene('Climb')
      .children.list.filter((o: any) => o.type === 'Zone' && o.input)
      .map((z: any) => [Math.round(z.width / scale.displayScale.x), Math.round(z.height / scale.displayScale.y)]);
  });
  expect(pads.length, 'bag, sit, jacket, pause, sprint, jump').toBe(6);
  for (const [w, h] of pads) expect(Math.min(w, h)).toBeGreaterThanOrEqual(44);
  const climbText = await texts(page, 'Climb');
  expect(climbText).not.toMatch(/\b[QEFG] · /);

  const state = () => page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    return { x: s.x, grounded: s.grounded, hunger: s.body.hunger, resting: s.resting };
  });
  const jump = await label(page, 'Climb', 'Jump');
  await tapAt(page, jump.x, jump.y);
  await step(page, 2);
  expect((await state()).grounded).toBe(false);
  await step(page, 40);

  await page.evaluate(() => ((window as any).__game.scene.getScene('Climb').body.hunger = 40));
  // The bag opens with a tap and lists each item with its own button.
  const bag = await label(page, 'Climb', 'Bag');
  await tapAt(page, bag.x, bag.y);
  await step(page, 1); // Phaser takes in newly drawn buttons on the next frame
  const eat = await label(page, 'Climb', 'Eat');
  await tapAt(page, eat.x, eat.y);
  expect((await state()).hunger).toBeGreaterThan(70);
  await step(page, 1);
  const close = await label(page, 'Climb', 'Close');
  await tapAt(page, close.x, close.y);

  // Sit sits at the top of the screen, where a held finger would otherwise walk the hiker.
  const x0 = (await state()).x;
  const sit = await label(page, 'Climb', 'Sit');
  const p = await onPage(page, sit.x, sit.y);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  await step(page, 20);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect((await state()).resting).toBe(true);
  expect(Math.abs((await state()).x - x0)).toBeLessThan(2);

  // The hut sign at the 6th Station is a big enough target too.
  await tapAt(page, sit.x, sit.y);
  await standAtDoor(page);
  await step(page, 2);
  await page.screenshot({ path: 'test-results/phone-2-hut-door.png' });
  const door = await label(page, 'Climb', 'Tap here');
  await tapAt(page, door.x, door.y);
  await step(page);
  expect(await page.evaluate(() => !!(window as any).__game.scene.getScene('Climb').room)).toBe(true);
  await page.screenshot({ path: 'test-results/phone-3-hut.png' });
  expect(errors).toEqual([]);
});
