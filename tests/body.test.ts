import { describe, expect, it } from 'vitest';
import { applyEffect, GAME_MIN_PER_SEC, helps, stopFor, fallDamage, feltAltitude, feetSpeed, freshBody, HEALTH_FLOOR, HYPOTHERMIA, land, OVERHEAT, restInHut, severeAms, summitMeal, warmIndoors, SHIVER, sleepAtStop, tickBody, traitJump, traitSpeed, WARM_BAND, warmthSpeed, warmthTarget, weatherEffect, type Conditions } from '../src/game/body';
import { ITEMS } from '../src/game/items';

/** Real seconds in one game hour. */
const HOUR = 60 / GAME_MIN_PER_SEC;
const base: Conditions = { dtSec: HOUR, gainM: 0, activity: 'walk', rain: false, snow: false, wind: false, jacket: false, hot: false, cold: false, night: false, layers: false, sheltered: false, boots: true, altitudeM: 2500, trait: 'warm' };
const hour = (c: Partial<Conditions> = {}, body = freshBody()) => tickBody(body, { ...base, ...c });

describe('tickBody', () => {
  it('drains 5 food and 8 water per game hour of walking', () => {
    const b = hour();
    expect(b.hunger).toBeCloseTo(95);
    expect(b.thirst).toBeCloseTo(92);
  });

  it('climbing height costs extra food and water', () => {
    const up = hour({ gainM: 200 });
    expect(up.hunger).toBeCloseTo(95 - 5);
    expect(up.thirst).toBeCloseTo(92 - 7);
  });

  it('a full Fuji ascent without eating or drinking leaves you hungry and out of water', () => {
    let b = freshBody();
    // ~7 game hours and 1,471 m gained, in one-hour steps.
    for (let h = 0; h < 7; h++) b = tickBody(b, { ...base, gainM: 1471 / 7, altitudeM: 2305 + (1471 * h) / 7 });
    expect(b.hunger).toBeGreaterThan(0);
    expect(b.hunger).toBeLessThan(30);
    expect(b.thirst).toBe(0);
  });

  it('drains water faster above 3,000 m', () => {
    expect(hour({ altitudeM: 3200 }).thirst).toBeLessThan(hour().thirst);
  });

  it('the efficient hiker drains 20% less', () => {
    expect(100 - hour({ trait: 'efficient' }).hunger).toBeCloseTo(5 * 0.8);
  });

  it('starvation and dehydration cost health', () => {
    const empty = { ...freshBody(), hunger: 0, thirst: 0 };
    expect(hour({}, empty).health).toBeCloseTo(75);
  });

  it('a jacket keeps the hiker dry in rain', () => {
    expect(hour({ rain: true, jacket: true }).wet).toBe(0);
    expect(hour({ rain: true }).wet).toBe(1);
  });

  it('being soaked chills everyone except the warm hiker', () => {
    const soaked = { ...freshBody(), wet: 1 };
    expect(hour({ rain: true, trait: 'fast' }, soaked).health).toBeLessThan(100);
    expect(hour({ rain: true, trait: 'warm' }, soaked).health).toBe(100);
  });

  it('resting by the trail heals 4 health per game hour unless starving or parched', () => {
    const hurt = { ...freshBody(), health: 50 };
    expect(hour({ activity: 'rest' }, hurt).health).toBeCloseTo(54);
    expect(hour({ activity: 'rest' }, { ...hurt, hunger: 10 }).health).toBeCloseTo(50);
  });

  it('sprinting spends stamina and resting restores it', () => {
    const tired = { ...freshBody(), stamina: 50 };
    expect(tickBody(tired, { ...base, dtSec: 1, activity: 'sprint' }).stamina).toBeCloseTo(36);
    expect(tickBody(tired, { ...base, dtSec: 1, activity: 'rest' }).stamina).toBeCloseTo(64);
  });

  it('hunger caps stamina at 85', () => {
    const hungry = { ...freshBody(), hunger: 20, stamina: 85 };
    expect(tickBody(hungry, { ...base, dtSec: 5, activity: 'rest' }).stamina).toBe(85);
  });
});

describe('weather', () => {
  it('hot sun uses 40% more water and makes climbing more tiring', () => {
    expect(100 - hour({ hot: true }).thirst).toBeCloseTo(8 * 1.4);
    const tired = { ...freshBody(), stamina: 50 };
    expect(tickBody(tired, { ...base, dtSec: 1, activity: 'climb', hot: true }).stamina).toBeCloseTo(50 - 1.5 * 1.25);
  });

  it('rain burns more food but less water', () => {
    const b = hour({ rain: true, jacket: true });
    expect(100 - b.hunger).toBeCloseTo(5 * 1.15);
    expect(100 - b.thirst).toBeCloseTo(8 * 0.85);
  });

  it('cold burns 30% more food, but only 10% more for the warm hiker', () => {
    expect(100 - hour({ cold: true, trait: 'medic' }).hunger).toBeCloseTo(5 * 1.3);
    expect(100 - hour({ cold: true, trait: 'warm' }).hunger).toBeCloseTo(5 * 1.1);
  });

  it('effects stack: cold rain costs both', () => {
    expect(weatherEffect({ hot: false, rain: true, snow: false, wind: false, cold: true, trait: 'fast' }).hunger).toBeCloseTo(1.15 * 1.3);
  });

  it('clear weather changes nothing', () => {
    expect(weatherEffect({ hot: false, rain: false, snow: false, wind: false, cold: false, trait: 'fast' })).toEqual({ hunger: 1, thirst: 1, spend: 1, recover: 1 });
  });
});

describe('applyEffect', () => {
  it('clamps to 100', () => {
    expect(applyEffect({ ...freshBody(), thirst: 90 }, { thirst: 45 }, 'warm').thirst).toBe(100);
  });

  it('first aid heals 50% more for the medic', () => {
    const hurt = { ...freshBody(), health: 20 };
    expect(applyEffect(hurt, { health: 40 }, 'warm').health).toBe(60);
    expect(applyEffect(hurt, { health: 40 }, 'medic').health).toBe(80);
  });

  it('altitude medicine eases the sickness but does not acclimatize', () => {
    const sick = { ...freshBody(5000), ams: 0.95 };
    const dosed = applyEffect(sick, ITEMS.meds.effect!, 'fast');
    expect(dosed.ams).toBeCloseTo(0.55);
    expect(dosed.ceilingM).toBe(5000);
    expect(severeAms(dosed.ams, 6000)).toBe(false);
    // Still 1,000 m above the ceiling: it builds back up within the hour.
    expect(hour({ altitudeM: 6000 }, dosed).ams).toBeCloseTo(1);
  });
});

describe('fallDamage', () => {
  it('is free up to 150 px and halved by boots', () => {
    expect(fallDamage(150, false)).toBe(0);
    expect(fallDamage(250, false)).toBeCloseTo(12);
    expect(fallDamage(250, true)).toBeCloseTo(6);
  });
});

describe('helps', () => {
  it('says when an item would be wasted', () => {
    const full = freshBody();
    expect(helps(full, { thirst: 45 }, 'fast')).toBe(false);
    expect(helps(full, { ams: 0.4 }, 'fast')).toBe(false);
    expect(helps(full, { health: 40 }, 'fast')).toBe(false);
    expect(helps({ ...full, thirst: 98 }, { thirst: 45 }, 'fast')).toBe(false);
    expect(helps({ ...full, ams: 0.1 }, { ams: 0.4 }, 'fast')).toBe(true);
    expect(helps({ ...full, thirst: 90 }, { thirst: 45 }, 'fast')).toBe(true);
    expect(helps({ ...full, stamina: 50 }, { hunger: 15, stamina: 10 }, 'fast')).toBe(true);
    expect(helps({ ...full, blisters: true }, { health: 40 }, 'fast')).toBe(true);
  });
});

describe('stopFor', () => {
  it('drains food and water at the resting rate, and nothing else', () => {
    const b = { ...freshBody(), stamina: 40, health: 70, warmth: 30 };
    const an = stopFor(b, 60, 'medic', 2500);
    expect(an).toMatchObject({ stamina: 40, health: 70, warmth: 30, hunger: 100 - 5 * 0.7, thirst: 100 - 8 * 0.7 });
    expect(stopFor(b, 60, 'medic', 3500).thirst).toBeLessThan(an.thirst);
  });
});

describe('health floor', () => {
  it('never lets health run out: starving, parched, freezing or a long fall leave you hurt, not collapsed', () => {
    const worst = { ...freshBody(), health: 20, hunger: 0, thirst: 0, warmth: 0 };
    let b = worst;
    for (let h = 0; h < 10; h++) b = hour({ altitudeM: 5500, night: true, wind: true }, { ...b, hunger: 0, thirst: 0, ams: 1 });
    expect(b.health).toBe(HEALTH_FLOOR);
    expect(land(worst, 2000, false).health).toBe(HEALTH_FLOOR);
  });
});

describe('summitMeal', () => {
  it('fills food and water at the summit and leaves the rest alone', () => {
    const b = summitMeal({ ...freshBody(), hunger: 5, thirst: 20, health: 60 });
    expect(b).toMatchObject({ hunger: 100, thirst: 100, health: 60 });
  });
});

describe('warmIndoors', () => {
  it('warms a cold hiker towards comfortable over seconds in a hut', () => {
    const cold = { ...freshBody(), warmth: 10 };
    const after = (sec: number) => warmIndoors(cold, sec).warmth;
    expect(after(1)).toBeGreaterThan(10);
    expect(after(1)).toBeLessThan(25);
    expect(after(10)).toBeGreaterThan(47);
    expect(warmIndoors(warmIndoors(cold, 5), 5).warmth).toBeCloseTo(after(10));
    expect(warmIndoors({ ...freshBody(), warmth: 90 }, 1).warmth).toBeLessThan(90);
  });
});

describe('restInHut', () => {
  it('dries you, refills stamina and costs half an hour of resting food and water', () => {
    const b = restInHut({ ...freshBody(), wet: 1, stamina: 10 }, 'warm', 2700);
    expect(b.wet).toBe(0);
    expect(b.stamina).toBe(100);
    expect(b.hunger).toBeCloseTo(100 - 5 * 0.7 * 0.5);
  });

  it('heals far more than resting by the trail: +20 on top of half an hour of rest', () => {
    const hurt = { ...freshBody(), health: 50 };
    expect(restInHut(hurt, 'fast', 2700).health).toBeCloseTo(50 + 2 + 20);
    expect(restInHut({ ...hurt, hunger: 10 }, 'fast', 2700).health).toBeCloseTo(50);
  });

  it('cut short, gives that share of the rest: half an hour stopped at 15 min', () => {
    const start = { ...freshBody(), wet: 1, stamina: 10, health: 50 };
    const half = restInHut(start, 'fast', 2700, 15);
    const full = restInHut(start, 'fast', 2700);
    expect(half.wet).toBeCloseTo(0.5);
    expect(half.stamina).toBeGreaterThan(start.stamina);
    expect(half.stamina).toBeLessThan(full.stamina);
    expect(half.health).toBeCloseTo(50 + 10); // half the hut's +20; wet, the chill cancels the resting heal
    expect(half.hunger).toBeGreaterThan(full.hunger);
  });

  it('gives nothing for no time spent', () => {
    const start = { ...freshBody(), wet: 1, stamina: 10, health: 50 };
    expect(restInHut(start, 'fast', 2700, 0)).toMatchObject({ wet: 1, stamina: 10, health: 50 });
  });
});

describe('altitude sickness', () => {
  it('builds above the acclimatized ceiling, faster the higher you are', () => {
    const near = hour({ altitudeM: 3500 }).ams;
    const far = hour({ altitudeM: 4500 }).ams;
    expect(near).toBeCloseTo(0.3);
    expect(far).toBeCloseTo(0.9);
  });

  it('fades below the ceiling', () => {
    expect(hour({ altitudeM: 2800 }, { ...freshBody(), ams: 0.6 }).ams).toBeCloseTo(0.1);
  });

  it('costs health only once it is real sickness', () => {
    expect(hour({ activity: 'stand', altitudeM: 2500 }, { ...freshBody(), ams: 0.5 }).health).toBe(100);
    expect(hour({ activity: 'stand', altitudeM: 4500 }, { ...freshBody(), ams: 1 }).health).toBeLessThan(90);
  });
});

describe('feltAltitude', () => {
  it('bottled oxygen makes the air above 7,000 m feel 1,500 m lower, and does nothing below', () => {
    expect(feltAltitude(8849, true)).toBe(7349);
    expect(feltAltitude(8849, false)).toBe(8849);
    expect(feltAltitude(6400, true)).toBe(6400);
  });
});

describe('sleepAtStop', () => {
  const evening = 18 * 60;
  const sleep = (over: Partial<Parameters<typeof sleepAtStop>[1]> = {}, body = freshBody()) =>
    sleepAtStop(body, { trait: 'fast', sleepM: 2700, dayMaxM: 2700, minutes: evening, meals: false, ...over });

  it('wakes at 06:00 the next day, rested and dry', () => {
    const r = sleep({ meals: true }, { ...freshBody(), stamina: 10, wet: 1 });
    expect(r.minutes).toBe(1440 + 6 * 60);
    expect(r.body.stamina).toBe(100);
    expect(r.body.wet).toBe(0);
  });

  it('a night without dinner leaves you hungry, which caps stamina', () => {
    expect(sleep({ meals: false }, { ...freshBody(), hunger: 60 }).body.stamina).toBe(85);
  });

  it('sleeping after midnight wakes the same morning', () => {
    expect(sleep({ minutes: 1440 + 60 }).minutes).toBe(1440 + 6 * 60);
  });

  it('meals top up food and water', () => {
    const hungry = { ...freshBody(), hunger: 30, thirst: 30 };
    expect(sleep({ meals: true }, hungry).body.hunger).toBeGreaterThan(sleep({ meals: false }, hungry).body.hunger + 49);
  });

  it('raises the ceiling to 600 m above the sleeping height, 800 m after climbing high', () => {
    expect(sleep({ sleepM: 3750 }).body.ceilingM).toBe(4350);
    expect(sleep({ sleepM: 3960, dayMaxM: 4630 }).body.ceilingM).toBe(4760);
  });

  it('eases altitude sickness: a lot at or below the ceiling, a little up to 500 m above it, worse higher', () => {
    const sick = { ...freshBody(), ams: 0.8 };
    expect(sleep({ sleepM: 2700 }, sick).body.ams).toBeCloseTo(0.1);
    expect(sleep({ sleepM: 3450 }, sick).body.ams).toBeCloseTo(0.5);
    expect(sleep({ sleepM: 3600 }, sick).body.ams).toBeCloseTo(1);
  });

  it('going to bed early with meals costs no more food and water than a night from 18:00', () => {
    const early = sleep({ meals: true, minutes: 9 * 60 });
    const late = sleep({ meals: true });
    expect(early.minutes).toBe(late.minutes);
    expect(early.body.hunger).toBeCloseTo(late.body.hunger);
    expect(early.body.thirst).toBeCloseTo(late.body.thirst);
  });

  it('without meals an early night drains food and water for every hour slept', () => {
    expect(sleep({ minutes: 9 * 60 }).body.thirst).toBeLessThan(sleep().body.thirst - 20);
  });

  it('never raises the ceiling into the death zone above 8,000 m', () => {
    expect(sleep({ sleepM: 7950 }, { ...freshBody(7600) }).body.ceilingM).toBe(8000);
    expect(sleep({ sleepM: 7950, dayMaxM: 8300 }, { ...freshBody(7600) }).body.ceilingM).toBe(8000);
  });

  it('a hut night with dinner and breakfast does not starve you, even arriving hungry', () => {
    const tired = { ...freshBody(), hunger: 40, thirst: 40, health: 60 };
    const r = sleep({ sleepM: 3100, meals: true }, tired).body;
    expect(r.health).toBeGreaterThanOrEqual(90);
    expect(r.hunger).toBeGreaterThan(30);
    expect(r.thirst).toBeGreaterThan(30);
  });
});

describe('body temperature', () => {
  const plain: Conditions = { ...base, trait: 'fast' };
  const hours = (c: Conditions, n: number, b = freshBody()) => Array.from({ length: n }).reduce<typeof b>((x) => tickBody(x, c), b);

  it('a day walk on a low trail is comfortable', () => {
    const w = hours(plain, 3).warmth;
    expect(w).toBeGreaterThanOrEqual(WARM_BAND[0]);
    expect(w).toBeLessThanOrEqual(WARM_BAND[1]);
  });

  it('standing about at night high up makes you shiver, then hypothermia costs health', () => {
    const cold = { ...plain, activity: 'stand' as const, night: true, altitudeM: 8000 };
    const b = hours(cold, 3, freshBody(8000)); // acclimatized: only the cold hurts
    expect(b.warmth).toBeLessThan(HYPOTHERMIA);
    expect(warmthSpeed(b.warmth)).toBeLessThan(1);
    expect(b.health).toBeLessThan(90);
  });

  it('wet clothes on a cold night make you shiver even lower down', () => {
    expect(warmthTarget({ ...plain, activity: 'stand', night: true, altitudeM: 3000 }, 1)).toBeLessThan(SHIVER);
    expect(warmthTarget({ ...plain, activity: 'stand', night: true, altitudeM: 3000 }, 0)).toBeGreaterThanOrEqual(SHIVER);
  });

  it('the down jacket keeps you warm moving on the summit of Everest at night', () => {
    const top = { ...plain, activity: 'climb' as const, night: true, altitudeM: 8849 };
    expect(warmthTarget(top, 0)).toBeLessThan(SHIVER);
    expect(warmthTarget({ ...top, layers: true }, 0)).toBeGreaterThanOrEqual(WARM_BAND[0]);
  });

  it('the jacket in hot sun on a low trail overheats you and drains water twice as fast', () => {
    const sunny = { ...plain, hot: true, altitudeM: 1500 };
    const hot = hours({ ...sunny, layers: true }, 2);
    expect(hot.warmth).toBeGreaterThan(OVERHEAT);
    expect(hours(sunny, 2).warmth).toBeLessThanOrEqual(OVERHEAT);
    const fresh = { ...freshBody(), warmth: 50 };
    const drained = (w: number) => 100 - tickBody({ ...fresh, warmth: w }, sunny).thirst;
    expect(drained(90)).toBeCloseTo(drained(50) * 2);
  });

  it('a hut or tent is comfortable whatever the night outside', () => {
    expect(warmthTarget({ ...plain, activity: 'sleep', night: true, altitudeM: 7900, sheltered: true }, 0)).toBe(50);
    const cold = { ...freshBody(5600), warmth: 5 };
    expect(sleepAtStop(cold, { trait: 'fast', sleepM: 7900, dayMaxM: 7900, minutes: 20 * 60, meals: true }).body.warmth).toBe(50);
  });
});

describe('illness and injuries', () => {
  const hours = (c: Conditions, n: number, b = freshBody()) => Array.from({ length: n }).reduce<typeof b>((x) => tickBody(x, c), b);
  const kit = { health: 40 };

  it('a long day in plain boots raises blisters that slow you; better boots prevent them', () => {
    const plain = { ...base, boots: false };
    expect(hours(plain, 6).blisters).toBe(false);
    const sore = hours(plain, 7);
    expect(sore.blisters).toBe(true);
    expect(feetSpeed(sore)).toBeCloseTo(0.9);
    expect(hours(base, 10).blisters).toBe(false);
    expect(hours({ ...plain, activity: 'rest' }, 10).blisters).toBe(false);
  });

  it('blisters heal with a first-aid kit or a night at a hut or camp', () => {
    const sore = { ...hours({ ...base, boots: false }, 7) };
    expect(applyEffect(sore, kit, 'fast').blisters).toBe(false);
    const slept = sleepAtStop(sore, { trait: 'fast', sleepM: 2000, dayMaxM: 2000, minutes: 19 * 60, meals: true }).body;
    expect(slept.blisters).toBe(false);
    expect(hours({ ...base, boots: false }, 5, slept).blisters).toBe(false);
  });

  it('a hard landing sprains an ankle, which only a first-aid kit fixes; boots soften the fall', () => {
    const b = freshBody();
    expect(land(b, 180, false).sprain).toBe(false);
    const hurt = land(b, 250, false);
    expect(hurt.sprain).toBe(true);
    expect(hurt.health).toBeLessThan(100);
    expect(land(b, 250, true).sprain).toBe(false);
    expect(feetSpeed(hurt)).toBeCloseTo(0.7);
    expect(sleepAtStop(hurt, { trait: 'fast', sleepM: 2000, dayMaxM: 2000, minutes: 19 * 60, meals: true }).body.sprain).toBe(true);
    expect(applyEffect(hurt, kit, 'fast').sprain).toBe(false);
  });

  it('hypothermia brings frostbite that lowers maximum health for the rest of the climb', () => {
    const frozen = { ...freshBody(8000), warmth: 0 };
    const cold = { ...base, trait: 'fast' as const, activity: 'stand' as const, night: true, altitudeM: 8000, boots: false };
    const b = hours(cold, 2, frozen);
    expect(b.frostbite).toBeCloseTo(20);
    expect(hours({ ...cold, boots: true }, 2, frozen).frostbite).toBeCloseTo(10);
    const healed = applyEffect(applyEffect(b, kit, 'fast'), kit, 'fast');
    expect(healed.health).toBe(80);
    const slept = sleepAtStop(healed, { trait: 'fast', sleepM: 7900, dayMaxM: 7900, minutes: 20 * 60, meals: true }).body;
    expect(slept.health).toBe(80);
    expect(slept.frostbite).toBeCloseTo(20);
  });

  it('HAPE / HACE: severe altitude sickness above 5,000 m drains health fast', () => {
    expect(severeAms(0.95, 5200)).toBe(true);
    expect(severeAms(0.95, 4800)).toBe(false);
    expect(severeAms(0.8, 6000)).toBe(false);
    const at = (altitudeM: number) => 100 - tickBody({ ...freshBody(altitudeM - 1), ams: 0.95 }, { ...base, altitudeM }).health; // just above the ceiling: the sickness holds
    expect(at(5200) - at(4800)).toBeCloseTo(15);
  });
});

describe('wind and snow', () => {
  const plain: Conditions = { ...base, trait: 'fast' };

  it('wind chill and falling snow cool you', () => {
    const calm = warmthTarget(plain, 0);
    expect(warmthTarget({ ...plain, wind: true }, 0)).toBe(calm - 15);
    expect(warmthTarget({ ...plain, snow: true }, 0)).toBe(calm - 10);
  });

  it('snow soaks you like rain unless you wear the jacket', () => {
    expect(tickBody(freshBody(), { ...plain, snow: true }).wet).toBe(1);
    expect(tickBody(freshBody(), { ...plain, snow: true, jacket: true }).wet).toBe(0);
  });

  it('leaning into the wind costs more food and stamina', () => {
    expect(weatherEffect({ ...plain, wind: true })).toMatchObject({ hunger: 1.1, spend: 1.2 });
  });
});


describe('hiker drawbacks', () => {
  it('the warm hiker walks 93% and jumps 90% as strong; the fast one walks 115%', () => {
    expect(traitSpeed('warm')).toBe(0.93);
    expect(traitJump('warm')).toBe(0.9);
    expect(traitSpeed('fast')).toBe(1.15);
    expect(traitSpeed('medic') * traitJump('medic')).toBe(1);
  });

  it('the fast hiker gets hungry 20% faster', () => {
    expect(100 - hour({ trait: 'fast' }).hunger).toBeCloseTo((100 - hour({ trait: 'medic' }).hunger) * 1.2);
  });

  it('the efficient hiker heats up 10 more in strong sun', () => {
    const sun = { ...base, hot: true };
    expect(warmthTarget({ ...sun, trait: 'efficient' }, 0) - warmthTarget({ ...sun, trait: 'medic' }, 0)).toBe(10);
    expect(warmthTarget({ ...base, trait: 'efficient' }, 0)).toBe(warmthTarget({ ...base, trait: 'medic' }, 0));
  });

  it('the medic has 10 less stamina at most', () => {
    expect(hour({ activity: 'rest', trait: 'medic' }).stamina).toBe(90);
    expect(hour({ activity: 'rest', trait: 'fast' }).stamina).toBe(100);
    expect(restInHut({ ...freshBody(), stamina: 20 }, 'medic', 2500).stamina).toBe(90);
  });
});
