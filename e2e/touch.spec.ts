import { expect, test, type Page } from '@playwright/test';

// On a tablet there is no keyboard: every action in a climb must work by touch.
// Taps go through the real touch screen; like the other tests, the game loop is
// asleep and stepped by hand, because CI's software WebGL runs it too slowly.
test.use({ hasTouch: true });

const climb = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    return { x: s.x, grounded: s.grounded, hunger: s.body.hunger, resting: s.resting, paused: s.paused, inHut: !!s.hutUi };
  });

/** Advance the game `frames` frames, then draw one. */
const step = (page: Page, frames = 1) =>
  page.evaluate((frames) => {
    const g = (window as any).__game;
    (window as any).__t ??= performance.now();
    for (let i = 0; i < frames; i++) g.scene.update(((window as any).__t += 40), 40);
    g.step(((window as any).__t += 40), 40);
  }, frames);

test('touch: tap to start, hold to walk, tap to jump, eat, sit, pause and enter a hut', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('why-hike/save/v1', JSON.stringify({ coins: 300, mountain: 'fuji', pack: { riceBall: 2, water: 2 }, gear: [], muted: false })));
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('Title'))).toBe(true);
  await page.touchscreen.tap(640, 354);
  await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('BaseCamp'))).toBe(true);

  await page.touchscreen.tap(1165, 76);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('why-hike/save/v1')!).muted)).toBe(true);
  await page.touchscreen.tap(1050, 652);
  await expect.poll(() => page.evaluate(() => (window as any).__game.scene.isActive('Climb'))).toBe(true);
  await page.evaluate(() => (window as any).__game.loop.sleep());
  await step(page);
  await page.screenshot({ path: 'test-results/touch-1-climb.png' });

  // Hold a finger to the right of the hiker.
  const cdp = await page.context().newCDPSession(page);
  const x0 = (await climb(page)).x;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 1000, y: 300 }] });
  await step(page, 30);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect((await climb(page)).x).toBeGreaterThan(x0 + 80);

  await page.touchscreen.tap(1175, 663);
  await step(page, 2);
  expect((await climb(page)).grounded, 'jumped').toBe(false);
  await step(page, 40);
  expect((await climb(page)).grounded, 'landed').toBe(true);

  await page.evaluate(() => ((window as any).__game.scene.getScene('Climb').body.hunger = 40));
  await page.touchscreen.tap(436, 662);
  expect((await climb(page)).hunger).toBeGreaterThan(70);

  await page.touchscreen.tap(1014, 584);
  expect((await climb(page)).resting).toBe(true);
  await page.touchscreen.tap(1014, 584);
  expect((await climb(page)).resting).toBe(false);

  await page.touchscreen.tap(1198, 584);
  await step(page, 0);
  expect((await climb(page)).paused).toBe(true);
  await page.screenshot({ path: 'test-results/touch-2-paused.png' });
  await page.touchscreen.tap(550, 506); // Resume
  expect((await climb(page)).paused).toBe(false);

  // Stand at the 6th Station hut door and tap the prompt above it.
  await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.x = s.m.stops[0].x + 40;
    s.y = s.groundY(s.x);
    s.cameras.main.setLerp(1, 1);
  });
  await step(page, 2);
  const prompt = await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    const b = s.doorPrompt.getBounds();
    return { visible: s.doorPrompt.visible, x: b.centerX - s.cameras.main.worldView.x, y: b.centerY - s.cameras.main.worldView.y };
  });
  expect(prompt.visible).toBe(true);
  await page.screenshot({ path: 'test-results/touch-3-door.png' });
  await page.touchscreen.tap(prompt.x, prompt.y);
  await step(page, 0);
  expect((await climb(page)).inHut).toBe(true);
  await page.screenshot({ path: 'test-results/touch-4-hut.png' });
  await page.touchscreen.tap(472, 587); // Leave
  expect((await climb(page)).inHut).toBe(false);
  expect(errors).toEqual([]);
});
