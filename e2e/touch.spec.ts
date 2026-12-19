import { expect, test, type Page } from '@playwright/test';
import { seed, step, walkUntil, watchErrors } from './seed';

// On a tablet there is no keyboard: every action in a climb must work by touch.
// Taps go through the real touch screen; like the other tests, the game loop is
// asleep and stepped by hand, because CI's software WebGL runs it too slowly.
test.use({ hasTouch: true });

const climb = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    return { x: s.x, grounded: s.grounded, hunger: s.body.hunger, resting: s.resting, paused: s.paused, inRoom: !!s.room };
  });

test('touch: tap to start, hold to walk, tap to jump, eat, sit, pause and enter a hut', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('Title'))).toBe(true);
  await seed(page, { coins: 300, mountain: 'fuji', pack: { riceBall: 2, water: 2 }, gear: [], muted: false });
  // A clear day: a storm slows the walk below the distance checked here.
  await page.evaluate(() => (window as any).__game.registry.set('weather', { blocks: Array(9).fill('sun'), forecast: Array(9).fill(0), outlook: Array(9).fill('sun') }));
  await page.touchscreen.tap(640, 354);
  await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('BaseCamp'))).toBe(true);

  await page.touchscreen.tap(1165, 76);
  await expect.poll(() => page.evaluate(() => (window as any).__save.muted)).toBe(true);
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
  await tapClimb(page, 'Bag');
  await tapClimb(page, 'Eat');
  expect((await climb(page)).hunger).toBeGreaterThan(70);
  await tapClimb(page, 'Close');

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
    s.x = s.doors(s.m.stops[0])[0];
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
  expect((await climb(page)).inRoom, 'inside the hut').toBe(true);
  await page.screenshot({ path: 'test-results/touch-4-hut.png' });
  await tap(page, 'Climb', 'Tap here · Leave'); // standing at the door you came in by
  expect((await climb(page)).inRoom).toBe(false);
  expect(errors).toEqual([]);
});

/** Tap the on-screen control labelled `label` (its text starts so) through the touch screen, where a player would. */
const tap = async (page: Page, sceneKey: string, label: string) => {
  const at = await page.evaluate(
    ([sceneKey, label]) => {
      const s = (window as any).__game.scene.getScene(sceneKey);
      const all: any[] = [];
      const walk = (list: any[]) => list.forEach((o) => (all.push(o), o.list && o.visible !== false && walk(o.list)));
      walk(s.children.list);
      const t = all.find((o) => o.type === 'Text' && o.visible && o.text.startsWith(label));
      if (!t) return null;
      const b = t.getBounds();
      return { x: b.centerX, y: b.centerY };
    },
    [sceneKey, label],
  );
  expect(at, `"${label}" on ${sceneKey}`).not.toBeNull();
  await page.touchscreen.tap(at!.x, at!.y);
};

/** The loop is asleep, and Phaser takes in newly drawn buttons on the next frame: step one first. */
const tapClimb = async (page: Page, label: string) => {
  await step(page, 0);
  await tap(page, 'Climb', label);
};

const saved = (page: Page) => page.evaluate(() => (window as any).__save);
const active = (page: Page, key: string) => page.evaluate((key) => (window as any).__game.scene.isActive(key), key);
const climbState = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    const b = s.body;
    return { x: s.x, stamina: b.stamina, hunger: b.hunger, thirst: b.thirst, health: b.health, ams: b.ams, minutes: s.minutes, resting: s.resting, layers: s.layers, paused: s.paused, inHut: !!s.hutUi, inRoom: !!s.room, staying: !!s.stay, inEvent: !!s.eventUi?.active, pack: { ...s.pack } };
  });
/** Inside a hut, hold a finger to the right of the hiker until they stand at `spot`. */
const walkInHut = async (page: Page, cdp: any, spot: string) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 1270, y: 300 }] });
  const reached = await walkUntil(page, spot);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await step(page, 1);
  expect(reached).toBe(spot);
};
/** Hold fingers at the given points for `frames` frames, then lift them all. */
const hold = async (page: Page, cdp: any, points: { x: number; y: number }[], frames: number) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points.map((p, id) => ({ ...p, id })) });
  await step(page, frames);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await step(page, 1);
};
/** Stand at a hut or camp door and tap the prompt above it. */
const enterStop = async (page: Page, i: number) => {
  await page.evaluate((i) => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.encounters = []; // jumping ahead would otherwise trip the trail events in between
    s.x = s.doors(s.m.stops.filter((st: any) => st.kind !== 'landmark')[i])[0];
    s.y = s.groundY(s.x);
    s.cameras.main.setLerp(1, 1);
  }, i);
  await step(page, 2);
  const p = await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    const b = s.doorPrompt.getBounds();
    return { x: b.centerX - s.cameras.main.worldView.x, y: b.centerY - s.cameras.main.worldView.y };
  });
  await page.touchscreen.tap(p.x, p.y);
  await step(page, 0);
};

test('touch only: every control from the title to a hut, a camp, an event and the result', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.goto('/');
  // Fuji already summited, so Kilimanjaro is open and Mont Blanc is the first locked peak.
  await expect.poll(() => active(page, 'Title')).toBe(true);
  await seed(page, { coins: 1000, hiker: 0, summits: ['Mount Fuji'], runs: 1, mountain: 'fuji', pack: {}, gear: [], muted: true });
  await tap(page, 'Title', 'Back to base camp');
  await expect.poll(() => active(page, 'BaseCamp')).toBe(true);

  // Base camp: hiker, sound, both shop tabs, item details, buying, and the mountain picker.
  await tap(page, 'BaseCamp', 'Moss');
  expect((await saved(page)).hiker).toBe(2);
  await tap(page, 'BaseCamp', 'Sound off');
  expect((await saved(page)).muted).toBe(false);
  await tap(page, 'BaseCamp', 'Gear');
  await tap(page, 'BaseCamp', 'Down jacket');
  await tap(page, 'BaseCamp', 'Down jacket'); // a second tap on the tile must not buy it
  await tap(page, 'BaseCamp', 'Down jacket:'); // the detail line is text only
  expect((await saved(page)).coins).toBe(1000);
  await tap(page, 'BaseCamp', 'Buy · 90');
  expect((await saved(page)).gear).toEqual(['downJacket']);
  await tap(page, 'BaseCamp', 'Food & aid');
  for (const price of [15, 12, 30, 50]) await tap(page, 'BaseCamp', `Buy · ${price}`);
  const bought = await saved(page);
  expect(bought.pack).toEqual({ riceBall: 1, water: 1, firstAid: 1, meds: 1 });
  expect(bought.coins).toBe(1000 - 90 - 15 - 12 - 30 - 50);
  await tap(page, 'BaseCamp', '›');
  expect((await saved(page)).mountain).toBe('kilimanjaro');
  await tap(page, 'BaseCamp', '›');
  expect((await saved(page)).mountain, 'a locked peak is shown, not chosen').toBe('kilimanjaro');
  await tap(page, 'BaseCamp', 'Locked');
  expect(await active(page, 'BaseCamp'), 'a locked peak cannot be started').toBe(true);
  await tap(page, 'BaseCamp', '‹');
  await tap(page, 'BaseCamp', '‹');
  expect((await saved(page)).mountain).toBe('fuji');
  await page.screenshot({ path: 'test-results/touch-5-base-camp.png' });
  await tap(page, 'BaseCamp', 'Start the climb');
  await expect.poll(() => active(page, 'Climb')).toBe(true);
  await page.evaluate(() => (window as any).__game.loop.sleep());
  await step(page);
  const cdp = await page.context().newCDPSession(page);

  // Walk right, walk left, then sprint: a second finger on Sprint while the first walks.
  let s = await climbState(page);
  await hold(page, cdp, [{ x: 1000, y: 300 }], 25);
  const walked = (await climbState(page)).x - s.x;
  expect(walked, 'walk right').toBeGreaterThan(40);
  s = await climbState(page);
  await hold(page, cdp, [{ x: 40, y: 300 }], 10);
  expect((await climbState(page)).x, 'walk left').toBeLessThan(s.x);
  s = await climbState(page);
  await hold(page, cdp, [{ x: 1000, y: 300 }, { x: 1035, y: 663 }], 25);
  const sprint = await climbState(page);
  expect(sprint.x - s.x, 'sprint is faster than walking').toBeGreaterThan(walked * 1.15);
  expect(sprint.stamina, 'sprinting tires').toBeLessThan(s.stamina);

  // The bag lists every item with its own button, and each one uses that item.
  await page.evaluate(() => Object.assign((window as any).__game.scene.getScene('Climb').body, { hunger: 40, thirst: 40, health: 50, ams: 0.6 }));
  await tapClimb(page, 'Bag');
  for (const [button, stat] of [['Eat', 'hunger'], ['Drink', 'thirst'], ['Use', 'health']] as const) {
    await tapClimb(page, button);
    expect((await climbState(page))[stat], stat).toBeGreaterThan(stat === 'health' ? 50 : 40);
  }
  await tapClimb(page, 'Take');
  expect((await climbState(page)).ams, 'medicine').toBeLessThan(0.6);
  expect((await climbState(page)).pack).toEqual({ riceBall: 0, water: 0, firstAid: 0, meds: 0 });
  await tapClimb(page, 'Close');

  // Sit, then walking gets you up; the jacket goes on and off.
  await tapClimb(page, 'Sit');
  expect((await climbState(page)).resting).toBe(true);
  await hold(page, cdp, [{ x: 1000, y: 300 }], 2);
  expect((await climbState(page)).resting, 'walking gets you up').toBe(false);
  await tapClimb(page, 'Jacket');
  expect((await climbState(page)).layers).toBe(true);
  await tapClimb(page, 'Jacket');
  expect((await climbState(page)).layers).toBe(false);

  // A trail event: its choices are buttons.
  await page.evaluate(() => (window as any).__game.scene.getScene('Climb').openEvent('view'));
  s = await climbState(page);
  await tapClimb(page, 'Stop and take it in');
  const after = await climbState(page);
  expect(after.inEvent, 'the event closes').toBe(false);
  expect(after.paused).toBe(false);
  expect(after.minutes).toBe(s.minutes + 15);

  // The 6th Station hut: walk in, buy at the counter, rest at the table, sleep in the bunks, leave by the far door.
  await enterStop(page, 0);
  expect((await climbState(page)).inRoom).toBe(true);
  expect((await climbState(page)).inHut, 'no shop until you reach the counter').toBe(false);
  await walkInHut(page, cdp, 'counter');
  await tapClimb(page, 'Tap here · Buy supplies');
  await tapClimb(page, 'Buy');
  expect((await climbState(page)).pack.riceBall).toBe(1);
  await page.screenshot({ path: 'test-results/touch-6-shop.png' });
  await tapClimb(page, 'Back to the room');
  expect((await climbState(page)).inHut).toBe(false);
  // A rest plays out at the table, so it can't be started again until it ends.
  await walkInHut(page, cdp, 'table');
  s = await climbState(page);
  await tapClimb(page, 'Tap here · Sit down and rest');
  await step(page, 100); // 4 s in: the top of the first breath
  const guide = await page.evaluate(() => {
    const { breathText: t, breathGfx: g } = (window as any).__game.scene.getScene('Climb');
    return { text: t.visible && t.text, fixed: t.scrollFactorX === 0, drawn: g.commandBuffer.length > 0, x: t.x };
  });
  expect(guide, 'the breathing guide floats over the chair').toEqual({ text: 'breathe out', fixed: true, drawn: true, x: 556 });
  await page.screenshot({ path: 'test-results/touch-6b-rest.png' });
  const mid = await climbState(page);
  expect(mid.staying, 'resting').toBe(true);
  expect(mid.minutes).toBeGreaterThan(s.minutes);
  expect(mid.minutes).toBeLessThan(s.minutes + 30);
  await step(page, 420);
  expect((await climbState(page)).minutes).toBe(s.minutes + 30);
  expect(await page.evaluate(() => (window as any).__game.scene.getScene('Climb').breathText.visible), 'the guide goes when the rest ends').toBe(false);
  expect((await climbState(page)).staying, 'up again when the rest ends').toBe(false);
  await walkInHut(page, cdp, 'beds');
  const { coins } = await saved(page);
  await tapClimb(page, 'Tap here · Stay the night · 5 coins');
  expect((await saved(page)).coins).toBe(coins - 5);
  expect((await climbState(page)).staying, 'asleep while the clock runs to 06:00').toBe(true);
  await step(page, 170);
  expect((await climbState(page)).minutes % 1440, 'woken at 06:00').toBe(6 * 60);
  await page.screenshot({ path: 'test-results/touch-7-hut.png' });
  await walkInHut(page, cdp, 'rightDoor');
  const inside = await climbState(page);
  await tapClimb(page, 'Tap here · Leave');
  const out = await climbState(page);
  expect(out.inRoom).toBe(false);
  expect(out.paused).toBe(false);
  expect(out.x, 'out of the far door').toBeGreaterThan(inside.x);

  // Pause, then turn back: walk down to the hut just passed, the result screen, and back to base camp.
  await tapClimb(page, 'Pause');
  expect((await climbState(page)).paused).toBe(true);
  await tapClimb(page, 'Turn back');
  expect((await climbState(page)).paused).toBe(false);
  for (let i = 0; i < 100 && !(await page.evaluate(() => (window as any).__game.scene.getScene('Climb').ended)); i++) await hold(page, cdp, [{ x: 40, y: 300 }], 5);
  await step(page, 50); // the short goodbye toast before the result screen
  await page.evaluate(() => (window as any).__game.loop.wake());
  await expect.poll(() => active(page, 'Result')).toBe(true);
  await page.screenshot({ path: 'test-results/touch-7-result.png' });
  await tap(page, 'Result', 'Back to base camp');
  await expect.poll(() => active(page, 'BaseCamp')).toBe(true);

  // Kilimanjaro's first crew camp: fill bottles, rest, sleep, leave.
  await tap(page, 'BaseCamp', '›');
  await tap(page, 'BaseCamp', 'Food & aid');
  await tap(page, 'BaseCamp', 'Buy · 12');
  await tap(page, 'BaseCamp', 'Start the climb');
  await expect.poll(() => active(page, 'Climb')).toBe(true);
  await page.evaluate(() => (window as any).__game.loop.sleep());
  await step(page);
  await page.evaluate(() => ((window as any).__game.scene.getScene('Climb').pack.water = 0));
  await enterStop(page, 0);
  expect((await climbState(page)).inHut).toBe(true);
  await tapClimb(page, 'Fill your bottles');
  expect((await climbState(page)).pack.water).toBeGreaterThan(0);
  s = await climbState(page);
  // Stopped early, a rest counts only the minutes spent.
  await tapClimb(page, 'Rest in the tent');
  await step(page, 25);
  expect(await page.evaluate(() => (window as any).__game.scene.getScene('Climb').breathText.visible), 'the guide at a tent').toBe(true);
  await page.screenshot({ path: 'test-results/touch-8b-tent.png' });
  await tapClimb(page, 'Stop resting');
  const cut = await climbState(page);
  expect(cut.staying).toBe(false);
  expect(cut.inHut).toBe(true);
  expect(cut.minutes).toBeGreaterThan(s.minutes);
  expect(cut.minutes).toBeLessThan(s.minutes + 30);
  await tapClimb(page, 'Sleep until 06:00');
  await step(page, 170);
  expect((await climbState(page)).minutes % 1440).toBe(6 * 60);
  await page.screenshot({ path: 'test-results/touch-8-camp.png' });
  await tapClimb(page, 'Leave');
  expect((await climbState(page)).inHut).toBe(false);
  expect(errors).toEqual([]);
});

test('a tap opens the real mountain from base camp and the result, at the summit or after turning back', async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  // The real sites are not visited: each request for one is answered here.
  await context.route(/^https:/, (route) => route.fulfill({ contentType: 'text/html', body: 'the real mountain' }));
  const opens = async (sceneKey: string, name: string, host: string) => {
    const tab = context.waitForEvent('page');
    await tap(page, sceneKey, `Visit the real ${name}`);
    const real = await tab;
    await real.waitForURL(`https://${host}/**`);
    await real.close();
  };
  await page.goto('/');
  await expect.poll(() => active(page, 'Title')).toBe(true);
  await seed(page, { mountain: 'fuji', muted: true });
  await tap(page, 'Title', 'Start');
  await expect.poll(() => active(page, 'BaseCamp')).toBe(true);
  await opens('BaseCamp', 'Mount Fuji', 'www.env.go.jp');
  await tap(page, 'BaseCamp', '›');
  await opens('BaseCamp', 'Kilimanjaro', 'tanzaniaparks.go.tz'); // a locked mountain can still be visited
  await tap(page, 'BaseCamp', '‹');
  await tap(page, 'BaseCamp', 'Start the climb');
  await expect.poll(() => active(page, 'Climb')).toBe(true);
  await page.evaluate(() => (window as any).__game.loop.sleep());
  await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.encounters = [];
    s.x = s.m.summitX;
    s.y = s.groundY(s.x);
  });
  await step(page, 60); // the flag ends the climb; the result follows a moment later
  await page.evaluate(() => (window as any).__game.loop.wake());
  await expect.poll(() => active(page, 'Result')).toBe(true);
  expect((await saved(page)).summits).toEqual(['Mount Fuji']);
  await opens('Result', 'Mount Fuji', 'www.env.go.jp');
  await page.evaluate(() => (window as any).__game.scene.start('Result', { mountainId: 'fuji', result: { reachedM: 2700, summited: false, health: 100, hours: 3 } }));
  await page.waitForFunction(() => (window as any).__game.scene.getScene('Result').children.list.some((o: any) => o.text === 'You turned back'));
  await opens('Result', 'Mount Fuji', 'www.env.go.jp');
  expect(errors).toEqual([]);
});
