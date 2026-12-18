import { expect, test, type Page } from '@playwright/test';

// The game draws to a canvas, so the test reads state through the dev-only window.__game
// handle and advances the loop by hand, which keeps it independent of frame rate.
type Scene = { scene: { key: string }; sys: { isActive(): boolean } } & Record<string, unknown>;

const active = (page: Page) =>
  page.evaluate(() => {
    const g = (window as unknown as { __game: { scene: { getScenes(active: boolean): Scene[] } } }).__game;
    return g.scene.getScenes(true).map((s) => s.scene.key);
  });

test('title → base camp → climb → turn back → result pays coins', async ({ page }) => {
  test.setTimeout(120_000); // headless Chromium renders WebGL in software
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await expect.poll(() => active(page)).toEqual(['Title']);
  // A clear day: rain, wind or a storm slow the walk, and the distance check below would fail on them.
  await page.evaluate(() => (window as any).__game.registry.set('weather', { blocks: Array(9).fill('sun'), forecast: Array(9).fill(0), outlook: Array(9).fill('sun') }));
  await page.screenshot({ path: 'test-results/0-title.png' });
  await page.keyboard.press('Enter');
  await expect.poll(() => active(page)).toEqual(['BaseCamp']);
  await page.screenshot({ path: 'test-results/1-base-camp.png' });
  // A new player owns no gear, so the Gear tab is full.
  await page.mouse.click(717, 170);
  await page.screenshot({ path: 'test-results/1b-shop-gear.png' });
  // Moss walks at normal speed; the default hiker's slower walk leaves the distance check no margin.
  await page.mouse.click(200, 414);
  await expect.poll(() => page.evaluate(() => (window as any).__save.hiker)).toBe(2);
  // The mountain picker shows one peak at a time; the next one is locked until Fuji is summited.
  const picker = () => page.evaluate(() => [(window as any).__game.scene.getScene('BaseCamp').viewing, (window as any).__save.mountain]);
  await page.keyboard.press('ArrowRight');
  await expect.poll(picker).toEqual(['kilimanjaro', 'fuji']);
  await page.screenshot({ path: 'test-results/1c-locked-mountain.png' });
  await page.keyboard.press('ArrowLeft');
  await expect.poll(picker).toEqual(['fuji', 'fuji']);

  await page.keyboard.press('Enter');
  await expect.poll(() => active(page)).toEqual(['Climb']);
  // Stop Phaser's own frame loop so only the test's steps advance and render the game.
  await page.evaluate(() => (window as any).__game.loop.sleep());

  // Walk right for 20 simulated seconds without jumping: every rise must be walkable.
  const climbed = await page.evaluate(() => {
    const g = (window as any).__game;
    const s = g.scene.getScene('Climb');
    let t = performance.now();
    const x0 = s.x;
    s.keys.D.isDown = true;
    // Simulate without rendering: on CI's software GPU, 500 queued renders made the
    // next screenshot wait minutes. Render one frame at the end instead.
    for (let i = 0; i < 500; i++) g.scene.update((t += 40), 40);
    s.keys.D.isDown = false;
    // The camera follows during rendering, so snap it to the hiker before the one real frame.
    s.cameras.main.setLerp(1, 1);
    g.step((t += 40), 40);
    g.step((t += 40), 40);
    return { dx: s.x - x0, maxAltM: s.maxAltM, thirst: s.body.thirst, minutes: s.minutes };
  });
  expect(climbed.dx).toBeGreaterThan(1500);
  expect(climbed.maxAltM).toBeGreaterThan(2305);
  expect(climbed.thirst).toBeLessThan(100);
  expect(climbed.minutes).toBeGreaterThan(6 * 60 + 30);
  await page.screenshot({ path: 'test-results/2-climb.png' });

  // Phaser's loop stays asleep from here on: on CI's software WebGL, live frames are too
  // slow for screenshots, so each step below advances the game by hand.
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const g = (window as any).__game;
    let t = performance.now();
    for (let i = 0; i < 2; i++) g.step((t += 50), 50);
  });
  expect(await page.evaluate(() => (window as any).__game.scene.getScene('Climb').paused)).toBe(true);
  await page.screenshot({ path: 'test-results/3-paused.png' });

  // Turn back, then step past the short delay before the result screen.
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.scene.getScene('Climb').end('turnedBack');
    let t = performance.now();
    for (let i = 0; i < 40 && !g.scene.isActive('Result'); i++) g.scene.update((t += 50), 50);
    g.step((t += 50), 50);
  });
  await expect.poll(() => active(page)).toEqual(['Result']);
  await page.screenshot({ path: 'test-results/4-result.png' });

  // Every visit starts with 150 coins, and the climb earned more.
  const coins = await page.evaluate(() => (window as any).__save.coins);
  expect(coins).toBeGreaterThan(150);
  expect(errors).toEqual([]);
});
