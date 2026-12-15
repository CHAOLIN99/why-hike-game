import { expect, test, type Page } from '@playwright/test';

// On a tablet there is no keyboard: every action in a climb must work by touch.
// The real loop runs here, because Phaser handles touch events in its own frames.
test.use({ hasTouch: true });

const climb = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    return { x: s.x, grounded: s.grounded, hunger: s.body.hunger, resting: s.resting, paused: s.paused, inHut: !!s.hutUi };
  });

test('touch: tap to start, hold to walk, tap to jump, eat, sit, pause and enter a hut', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('why-hike/save/v1', JSON.stringify({ coins: 300, mountain: 'fuji', pack: { riceBall: 2, water: 2 }, gear: [], muted: false })));
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('BaseCamp'))).toBe(true);

  await page.touchscreen.tap(1165, 76);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('why-hike/save/v1')!).muted)).toBe(true);
  await page.touchscreen.tap(1050, 652);
  await expect.poll(() => page.evaluate(() => (window as any).__game.scene.isActive('Climb'))).toBe(true);
  await page.screenshot({ path: 'test-results/touch-1-climb.png' });

  // Hold a finger to the right of the hiker.
  const cdp = await page.context().newCDPSession(page);
  const x0 = (await climb(page)).x;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 1000, y: 300 }] });
  // Step 30 frames by hand while the finger is down: CI's frame rate is too low to rely on.
  await page.evaluate(() => {
    const g = (window as any).__game;
    let t = performance.now();
    for (let i = 0; i < 30; i++) g.scene.update((t += 40), 40);
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect((await climb(page)).x).toBeGreaterThan(x0 + 80);

  await page.touchscreen.tap(1175, 663);
  await expect.poll(async () => (await climb(page)).grounded, { intervals: [50] }).toBe(false);

  await page.evaluate(() => ((window as any).__game.scene.getScene('Climb').body.hunger = 40));
  await page.touchscreen.tap(436, 662);
  await expect.poll(async () => (await climb(page)).hunger).toBeGreaterThan(70);

  await expect.poll(async () => (await climb(page)).grounded).toBe(true); // you cannot sit mid-air
  await page.touchscreen.tap(1014, 584);
  await expect.poll(async () => (await climb(page)).resting).toBe(true);
  await page.touchscreen.tap(1014, 584);
  await expect.poll(async () => (await climb(page)).resting).toBe(false);

  await page.touchscreen.tap(1198, 584);
  await expect.poll(async () => (await climb(page)).paused).toBe(true);
  await page.screenshot({ path: 'test-results/touch-2-paused.png' });
  await page.touchscreen.tap(550, 506);
  await expect.poll(async () => (await climb(page)).paused).toBe(false);

  // Stand at the 6th Station hut door and tap the prompt above it.
  await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.x = s.m.stops[0].x + 40;
    s.y = s.groundY(s.x);
    s.cameras.main.setLerp(1, 1); // the camera would otherwise still be sliding over when the test taps
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.scene.getScene('Climb').doorPrompt.visible)).toBe(true);
  const prompt = await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    const b = s.doorPrompt.getBounds();
    return { x: b.centerX - s.cameras.main.worldView.x, y: b.centerY - s.cameras.main.worldView.y };
  });
  await page.screenshot({ path: 'test-results/touch-3-door.png' });
  await page.touchscreen.tap(prompt.x, prompt.y);
  await expect.poll(async () => (await climb(page)).inHut).toBe(true);
  await page.screenshot({ path: 'test-results/touch-4-hut.png' });
  await page.touchscreen.tap(472, 587); // Leave
  await expect.poll(async () => (await climb(page)).inHut).toBe(false);
  expect(errors).toEqual([]);
});
