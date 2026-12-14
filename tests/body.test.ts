import { describe, expect, it } from 'vitest';
import { applyEffect, fallDamage, feltAltitude, freshBody, restInHut, sleepAtStop, tickBody, weatherEffect, type Conditions } from '../src/game/body';

const base: Conditions = { dtSec: 30, gainM: 0, activity: 'walk', rain: false, jacket: false, hot: false, cold: false, altitudeM: 2500, trait: 'warm' };
const hour = (c: Partial<Conditions> = {}, body = freshBody()) => tickBody(body, { ...base, ...c });

describe('tickBody', () => {
  it('drains 8 food and 12 water per game hour of walking', () => {
    const b = hour();
    expect(b.hunger).toBeCloseTo(92);
    expect(b.thirst).toBeCloseTo(88);
  });

  it('climbing height costs extra food and water', () => {
    const up = hour({ gainM: 200 });
    expect(up.hunger).toBeCloseTo(92 - 8);
    expect(up.thirst).toBeCloseTo(88 - 10);
  });

  it('a full Fuji ascent without eating needs more than one full stomach and water bottle', () => {
    let b = freshBody();
    // ~7 game hours and 1,471 m gained, in one-hour steps.
    for (let h = 0; h < 7; h++) b = tickBody(b, { ...base, gainM: 1471 / 7, altitudeM: 2305 + (1471 * h) / 7 });
    expect(b.hunger).toBe(0);
    expect(b.thirst).toBe(0);
  });

  it('drains water faster above 3,000 m', () => {
    expect(hour({ altitudeM: 3200 }).thirst).toBeLessThan(hour().thirst);
  });

  it('the efficient hiker drains 20% less', () => {
    expect(100 - hour({ trait: 'efficient' }).hunger).toBeCloseTo(8 * 0.8);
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
    expect(100 - hour({ hot: true }).thirst).toBeCloseTo(12 * 1.4);
    const tired = { ...freshBody(), stamina: 50 };
    expect(tickBody(tired, { ...base, dtSec: 1, activity: 'climb', hot: true }).stamina).toBeCloseTo(50 - 1.5 * 1.25);
  });

  it('rain burns more food but less water', () => {
    const b = hour({ rain: true, jacket: true });
    expect(100 - b.hunger).toBeCloseTo(8 * 1.15);
    expect(100 - b.thirst).toBeCloseTo(12 * 0.85);
  });

  it('cold burns 30% more food, but only 10% more for the warm hiker', () => {
    expect(100 - hour({ cold: true, trait: 'fast' }).hunger).toBeCloseTo(8 * 1.3);
    expect(100 - hour({ cold: true, trait: 'warm' }).hunger).toBeCloseTo(8 * 1.1);
  });

  it('effects stack: cold rain costs both', () => {
    expect(weatherEffect({ hot: false, rain: true, cold: true, trait: 'fast' }).hunger).toBeCloseTo(1.15 * 1.3);
  });

  it('clear weather changes nothing', () => {
    expect(weatherEffect({ hot: false, rain: false, cold: false, trait: 'fast' })).toEqual({ hunger: 1, thirst: 1, spend: 1, recover: 1 });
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
});

describe('fallDamage', () => {
  it('is free up to 150 px and halved by boots', () => {
    expect(fallDamage(150, false)).toBe(0);
    expect(fallDamage(250, false)).toBeCloseTo(12);
    expect(fallDamage(250, true)).toBeCloseTo(6);
  });
});

describe('restInHut', () => {
  it('dries you, refills stamina and costs half an hour of resting food and water', () => {
    const b = restInHut({ ...freshBody(), wet: 1, stamina: 10 }, 'fast', 2700);
    expect(b.wet).toBe(0);
    expect(b.stamina).toBe(100);
    expect(b.hunger).toBeCloseTo(100 - 8 * 0.7 * 0.5);
  });

  it('heals far more than resting by the trail: +20 on top of half an hour of rest', () => {
    const hurt = { ...freshBody(), health: 50 };
    expect(restInHut(hurt, 'fast', 2700).health).toBeCloseTo(50 + 2 + 20);
    expect(restInHut({ ...hurt, hunger: 10 }, 'fast', 2700).health).toBeCloseTo(50);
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
