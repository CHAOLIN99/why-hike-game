import { expect, test, type Page } from '@playwright/test';
import { seed, watchErrors } from './seed';

// A bot plays each built mountain up and back down through the real scenes, so a balance change
// that makes a peak unclimbable fails here. It walks, eats and drinks when low, sits down
// when tired, and at the planned huts or camps clicks the real buttons: fill bottles, sleep.
// Like the smoke test, it steps the loop by hand (headless WebGL is slow).

interface Plan {
  id: string;
  name: string;
  sleepAt: string[];
  pack: Record<string, number>;
  gear: string[];
}

const PLANS: Plan[] = [
  { id: 'fuji', name: 'Mount Fuji', sleepAt: [], pack: { water: 4, riceBall: 4, firstAid: 1 }, gear: ['boots', 'headlamp'] },
  // The standard Machame itinerary: a night at every camp. The crew refills water at each one,
  // so the pack carries food instead of sports drinks, and a down jacket for a stormy summit night.
  { id: 'kilimanjaro', name: 'Kilimanjaro', sleepAt: ['Machame Camp', 'Shira Camp', 'Barranco Camp', 'Karanga Camp', 'Barafu Camp'], pack: { water: 5, riceBall: 9, firstAid: 1 }, gear: ['downJacket', 'boots', 'headlamp', 'rainJacket'] },
  { id: 'montBlanc', name: 'Mont Blanc', sleepAt: ['Tête Rousse', 'Goûter'], pack: { water: 4, riceBall: 6, sportsDrink: 2, firstAid: 2 }, gear: ['boots', 'headlamp', 'rainJacket', 'crampons'] },
  // A night at every camp; the crew refills the bottles at each one.
  { id: 'aconcagua', name: 'Aconcagua', sleepAt: ['Confluencia', 'Plaza de Mulas', 'Plaza Canadá', 'Nido de Cóndores', 'Berlín'], pack: { water: 4, sportsDrink: 3, riceBall: 6, firstAid: 2 }, gear: ['downJacket', 'boots', 'headlamp', 'rainJacket', 'crampons'] },
  { id: 'denali', name: 'Denali', sleepAt: ['Camp 1', '11,000 ft camp', '14,200 ft camp', 'High camp'], pack: { water: 4, sportsDrink: 3, riceBall: 6, firstAid: 2 }, gear: ['downJacket', 'boots', 'headlamp', 'rainJacket', 'crampons'] },
  { id: 'k2', name: 'K2', sleepAt: ['Advanced base camp', 'Camp 1', 'Camp 2', 'Camp 3', 'Camp 4, the Shoulder'], pack: { water: 4, sportsDrink: 3, riceBall: 6, firstAid: 2 }, gear: ['downJacket', 'boots', 'headlamp', 'rainJacket', 'crampons'] },
  { id: 'everest', name: 'Mount Everest', sleepAt: ['Camp 1', 'Camp 2', 'Camp 3', 'South Col'], pack: { water: 3, sportsDrink: 2, riceBall: 5, firstAid: 1 }, gear: ['downJacket', 'boots', 'headlamp', 'crampons', 'oxygen'] },
  { id: 'matterhorn', name: 'Matterhorn', sleepAt: ['Hörnli'], pack: { water: 4, riceBall: 5, sportsDrink: 2, firstAid: 2 }, gear: ['boots', 'headlamp', 'rainJacket', 'crampons'] },
];

async function openGame(page: Page, save: object): Promise<string[]> {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('Title'))).toBe(true);
  await seed(page, save);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__game?.scene.isActive('BaseCamp'))).toBe(true);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__game.scene.isActive('Climb'))).toBe(true);
  return errors;
}

const savedGame = (page: Page) => page.evaluate(() => (window as any).__save);

// Each mountain twice: in the day's random weather, and in a week where every block is a storm.
for (const plan of PLANS) for (const storms of [false, true]) {
  test(`a careful hiker summits ${plan.name} and gets back down${storms ? ' in a week of storms' : ''}`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await openGame(page, { coins: 2000, hiker: 0, summits: ['Mount Fuji', 'Kilimanjaro', 'Mont Blanc', 'Matterhorn', 'Aconcagua', 'Denali', 'K2'], mountain: plan.id, gear: plan.gear, pack: plan.pack });
    await page.evaluate((storms) => {
      const g = (window as any).__game;
      g.loop.sleep();
      if (storms) g.scene.getScene('Climb').skyNow = () => 'storm';
    }, storms);

    const log: string[] = [];
    let state = { ended: false, health: 100 };
    for (let chunk = 0; chunk < 40 && !state.ended; chunk++) {
      const r = await page.evaluate((plan) => {
        const w = window as any;
        const g = w.__game;
        const s = g.scene.getScene('Climb');
        w.__slept ??= [];
        w.__t ??= performance.now();
        w.__logicMs ??= [];
        const notes: string[] = [];
        const click = (prefix: string) => {
          const btn = s.hutUi?.list.find((o: any) => o.list?.some((t: any) => typeof t.text === 'string' && t.text.startsWith(prefix)));
          if (!btn) throw new Error(`no "${prefix}" button`);
          btn.emit('pointerup');
        };
        for (let i = 0; i < 2000 && !s.ended; i++) {
          const b = s.body;
          if (b.hunger < 45) s.useItem('eat');
          if (b.thirst < 45) s.useItem('drink');
          if (b.health < 40 || b.sprain || b.blisters) s.useItem('heal');
          if (b.stamina < 15) s.resting = true;
          if (s.resting && b.stamina > 80) s.resting = false; // below 85 once hungry, so never wait for more
          if (plan.gear.includes('downJacket') && (b.warmth < 40 || b.warmth > 70)) s.layers = b.warmth < 40;
          w.__minWarmth = Math.min(w.__minWarmth ?? 100, b.warmth);
          // Encounters: always the cautious choice, which is the last one.
          if (s.eventUi) {
            notes.push(`event at ${Math.round(s.alt(s.x))} m: ${s.eventUi.list[2].text}`);
            s.eventUi.list[s.eventUi.list.length - 1].emit('pointerup');
          }
          // Inside a hut, walk (D right, A left) until standing at a place, then use it with S.
          const walkTo = (spot: string, dir: number) => {
            for (let k = 0; k < 2000 && s.room.ui.spot() !== spot; k++) {
              s.keys.D.isDown = dir > 0;
              s.keys.A.isDown = dir < 0;
              g.scene.update((w.__t += 40), 40);
            }
            s.keys.D.isDown = s.keys.A.isDown = false;
            s.toggleHut();
          };
          const door = s.doorHere()?.st;
          if (door && plan.sleepAt.includes(door.name) && !w.__slept.includes(door.name)) {
            s.toggleHut();
            if (s.room) {
              // At the counter, buy back up to the water carried from base camp: the descent needs it too.
              // The shop's Buy buttons follow CONSUMABLES (rice ball, energy bar, water, ...).
              walkTo('counter', 1);
              while ((s.pack.water ?? 0) < s.bottles) s.hutUi.list.filter((o: any) => o.list?.some((t: any) => t.text === 'Buy'))[2].emit('pointerup');
              s.toggleHut();
              walkTo('beds', 1);
            } else {
              if ((s.pack.water ?? 0) < s.bottles) click('Fill your bottles');
              click('Sleep until');
            }
            while (s.stay) g.scene.update((w.__t += 40), 40); // the short night scene
            notes.push(`slept at ${door.name}: day ${Math.floor(s.minutes / 1440) + 1}, altitude sickness ${s.body.ams.toFixed(2)}, water ${Math.round(s.body.thirst)}, health ${Math.round(s.body.health)}`);
            // Out by the far door of a Fuji hut, or back out of a refuge's one door; a tent's menu has Leave.
            if (s.room) walkTo(s.across(door) ? 'rightDoor' : 'leftDoor', s.across(door) ? 1 : -1);
            else click('Leave');
            w.__slept.push(door.name);
          } else if (door && s.across(door) && !s.summited) {
            // A Fuji hut stands across the trail: in one door, through the room, out the other.
            s.toggleHut();
            walkTo('rightDoor', 1);
          }
          // Up to the summit, then back down to the highest hut or camp.
          s.keys.D.isDown = !s.resting && !s.summited;
          s.keys.A.isDown = !s.resting && s.summited;
          const t0 = performance.now();
          g.scene.update((w.__t += 40), 40);
          w.__logicMs.push(performance.now() - t0);
        }
        s.keys.D.isDown = false;
        s.keys.A.isDown = false;
        return { ended: s.ended, health: s.body.health, notes, at: `${Math.round(s.alt(s.x))} m, day ${Math.floor(s.minutes / 1440) + 1}, health ${Math.round(s.body.health)}, food ${Math.round(s.body.hunger)}, water ${Math.round(s.body.thirst)}, coldest ${Math.round(w.__minWarmth)}${['blisters', 'sprain'].filter((k) => s.body[k]).join(' ')}${s.body.frostbite ? ' frostbite' : ''}` };
      }, plan);
      state = r;
      log.push(...r.notes, r.at);
    }
    // Step past the pause before the result screen.
    await page.evaluate(() => {
      const w = window as any;
      for (let i = 0; i < 80 && !w.__game.scene.isActive('Result'); i++) w.__game.scene.update((w.__t += 50), 50);
      w.__game.step((w.__t += 50), 50);
    });
    test.info().annotations.push({ type: 'climb', description: log.join('\n') });

    expect(state.health, log.join('\n')).toBeGreaterThan(0);
    expect(await page.evaluate(() => (window as any).__game.scene.isActive('Result'))).toBe(true);
    expect((await savedGame(page)).summits).toContain(plan.name);
    // Game logic must stay cheap: a 60 fps frame has about 16 ms in all.
    const meanMs = await page.evaluate(() => (window as any).__logicMs.reduce((a: number, b: number) => a + b, 0) / (window as any).__logicMs.length);
    expect(meanMs).toBeLessThan(2);
    expect(errors).toEqual([]);
  });
}

test('after 15 minutes the screen has dimmed and the game says goodnight, or waits five minutes more', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page, { coins: 150, mountain: 'fuji' });
  const run = (frames: number) =>
    page.evaluate((frames) => {
      const g = (window as any).__game;
      g.loop.sleep();
      let t = performance.now();
      for (let i = 0; i < frames; i++) g.step((t += 50), 50);
      const s = g.scene.getScene('Climb');
      return { dim: s.dim.alpha, asked: !!s.eventUi, paused: s.paused, goodnight: g.scene.isActive('Goodnight'), title: g.scene.isActive('Title') };
    }, frames);
  await page.evaluate(() => (window as any).__game.registry.set('sessionSec', 14 * 60 + 58));
  expect(await run(10)).toMatchObject({ asked: false });
  const asked = await run(40);
  expect(asked).toMatchObject({ asked: true, paused: true });
  expect(asked.dim).toBeCloseTo(0.3, 2);
  // A few more minutes: the card goes, and comes back five minutes later.
  await page.evaluate(() => (window as any).__game.scene.getScene('Climb').eventUi.list.at(-1).emit('pointerup'));
  expect(await run(2)).toMatchObject({ asked: false, paused: false });
  await page.evaluate(() => (window as any).__game.registry.set('goodnightAt', (window as any).__game.registry.get('sessionSec') + 1));
  expect(await run(30)).toMatchObject({ asked: true });
  // Goodnight: the screen fades to the sleep-well screen, which a key wakes back to the title.
  await page.keyboard.press('Enter');
  expect(await run(120)).toMatchObject({ goodnight: true });
  await page.keyboard.press('Space');
  expect(await run(5)).toMatchObject({ title: true });
  // The next climb starts clean: a goodnight card left behind would block the bag and the pause menu.
  await page.evaluate(() => {
    const g = (window as any).__game;
    const climb = g.scene.getScene('Climb');
    g.scene.getScene('Title').scene.start('Climb', { weather: climb.days[0], mountainId: 'fuji' });
  });
  expect(await run(5)).toMatchObject({ asked: false, paused: false });
  expect(errors).toEqual([]);
});

test('a hiker with nothing to eat or drink slows down but never collapses', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page, { coins: 50, mountain: 'fuji', pack: {}, gear: [] });
  const health = await page.evaluate(() => {
    const g = (window as any).__game;
    g.loop.sleep();
    const s = g.scene.getScene('Climb');
    s.encounters = [];
    s.body = { ...s.body, hunger: 0, thirst: 0, health: 15 };
    let t = performance.now();
    s.keys.D.isDown = true;
    for (let i = 0; i < 3000; i++) g.scene.update((t += 40), 40);
    return s.body.health;
  });
  expect(health).toBe(10);
  expect(await page.evaluate(() => (window as any).__game.scene.isActive('Climb'))).toBe(true);
  expect(errors).toEqual([]);
});

test('keys: Q eats, E drinks, G takes altitude medicine, R sits, D gets up, S enters a hut where buying costs coins', async ({ page }) => {
  // Walks a whole hut room in real key presses; CI's software rendering can take minutes.
  test.setTimeout(240_000);
  const errors = await openGame(page, { coins: 300, mountain: 'fuji', pack: { riceBall: 2, water: 2, meds: 1 }, gear: [] });
  // Phaser reads key-ups in its own loop, so this test leaves the real loop running.
  const settle = () => page.waitForTimeout(300);
  const climb = () =>
    page.evaluate(() => {
      const s = (window as any).__game.scene.getScene('Climb');
      return { hunger: s.body.hunger, thirst: s.body.thirst, ams: s.body.ams, resting: s.resting, paused: s.paused, pack: { ...s.pack } };
    });

  await page.evaluate(() => Object.assign((window as any).__game.scene.getScene('Climb').body, { hunger: 40, thirst: 40, ams: 0.8 }));
  await page.keyboard.press('q');
  await settle();
  await page.keyboard.press('e');
  await settle();
  await page.keyboard.press('g');
  await settle();
  let c = await climb();
  expect(c.hunger).toBeGreaterThan(70);
  expect(c.thirst).toBeGreaterThan(80);
  expect(c.ams).toBeLessThan(0.5);
  expect(c.pack).toMatchObject({ riceBall: 1, water: 1, meds: 0 });

  // B opens the bag and stops time; each item has its own button; B closes it.
  await page.keyboard.press('b');
  await settle();
  expect((await climb()).paused).toBe(true);
  await page.evaluate(() => {
    const bag = (window as any).__game.scene.getScene('Climb').bagUi;
    bag.list.find((o: any) => o.list?.some((t: any) => t.text === 'Drink')).emit('pointerup');
  });
  await settle();
  expect((await climb()).pack.water).toBe(0);
  await page.keyboard.press('b');
  await settle();
  expect((await climb()).paused).toBe(false);

  // The arrow keys walk and jump too.
  const x = () => page.evaluate(() => (window as any).__game.scene.getScene('Climb').x);
  const x0 = await x();
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((x0) => (window as any).__game.scene.getScene('Climb').x > x0 + 10, x0);
  await page.keyboard.up('ArrowRight');
  // Slow CI frames can start and land a jump between two polls, so the scene itself records the airborne frame.
  await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.body.stamina = 100;
    s.events.on('update', () => { if (!s.grounded) (window as any).__jumped = true; });
  });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => (window as any).__jumped);
  await page.waitForFunction(() => (window as any).__game.scene.getScene('Climb').grounded);

  await page.keyboard.press('r');
  await settle();
  expect((await climb()).resting).toBe(true);
  await page.keyboard.press('d');
  await settle();
  expect((await climb()).resting).toBe(false);

  // Stand at the 6th Station hut door and go in.
  await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.x = s.doors(s.m.stops[0])[0];
    s.y = s.groundY(s.x);
  });
  await settle();
  await page.keyboard.press('s');
  await settle();
  expect((await climb()).paused).toBe(true);
  // Walk in to the counter with D, and S opens the shop.
  await page.keyboard.down('d');
  await page.waitForFunction(() => (window as any).__game.scene.getScene('Climb').room.ui.spot() === 'counter');
  await page.keyboard.up('d');
  await page.keyboard.press('s');
  await settle();
  await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.hutUi.list.find((o: any) => o.list?.some((t: any) => t.text === 'Buy')).emit('pointerup');
  });
  expect((await savedGame(page)).coins).toBeLessThan(300);
  // S closes the shop. R does nothing at the counter; at the table's chair S does nothing (S is for the bunks), R sits down to rest, and R again gets up.
  await page.keyboard.press('s');
  await settle();
  const stay = () => page.evaluate(() => (window as any).__game.scene.getScene('Climb').stay?.night);
  await page.keyboard.press('r');
  await settle();
  expect(await stay()).toBeUndefined();
  await page.keyboard.down('d');
  await page.waitForFunction(() => (window as any).__game.scene.getScene('Climb').room.ui.spot() === 'table');
  await page.keyboard.up('d');
  await page.keyboard.press('s');
  await settle();
  expect(await stay()).toBeUndefined();
  await page.keyboard.press('r');
  await settle();
  expect(await stay()).toBe(false);
  await page.keyboard.press('r');
  await settle();
  expect(await stay()).toBeUndefined();
  // Eating works in the room too.
  await page.keyboard.press('q');
  await settle();
  expect((await climb()).pack.riceBall).toBe(1);
  // Esc then goes back out by the nearer door.
  await page.keyboard.press('Escape');
  await settle();
  c = await climb();
  expect(c.paused).toBe(false);
  expect(c.pack.riceBall).toBe(1);

  // An encounter is answered with a number key.
  await page.evaluate(() => (window as any).__game.scene.getScene('Climb').openEvent('wildlife'));
  await settle();
  expect((await climb()).paused).toBe(true);
  await page.keyboard.press('1');
  await settle();
  expect(await page.evaluate(() => !!(window as any).__game.scene.getScene('Climb').eventUi), 'encounter answered').toBe(false);
  expect((await climb()).paused).toBe(false);

  // Esc pauses, and the pause menu's Exit to title leaves the climb without a reload.
  await page.keyboard.press('Escape');
  await settle();
  await page.evaluate(() => {
    const s = (window as any).__game.scene.getScene('Climb');
    s.pauseUi.list.find((o: any) => o.list?.some((t: any) => t.text === 'Exit to title')).emit('pointerup');
  });
  await page.waitForFunction(() => (window as any).__game.scene.isActive('Title'));
  expect(errors).toEqual([]);
});

test('the bag lists the gear you bought, and the down jacket goes on and off from it', async ({ page }) => {
  const errors = await openGame(page, { coins: 150, mountain: 'fuji', pack: { water: 1 }, gear: ['boots', 'headlamp', 'downJacket'] });
  await page.keyboard.press('b');
  await page.waitForTimeout(300);
  const bag = () =>
    page.evaluate(() => {
      const s = (window as any).__game.scene.getScene('Climb');
      const texts = (o: any): string[] => (o.list ? o.list.flatMap(texts) : o.text ? [o.text] : []);
      return { layers: s.layers, texts: texts(s.bagUi) };
    });
  const before = await bag();
  expect(before.texts).toEqual(expect.arrayContaining(['Gear', 'Better boots', 'Headlamp', 'Down jacket', 'Put on']));
  expect(before.layers).toBe(false);
  await page.evaluate(() => {
    const bag = (window as any).__game.scene.getScene('Climb').bagUi;
    bag.list.find((o: any) => o.list?.some((t: any) => t.text === 'Put on')).emit('pointerup');
  });
  const after = await bag();
  expect(after.layers).toBe(true);
  expect(after.texts).toContain('Take off');
  expect(errors).toEqual([]);
});
