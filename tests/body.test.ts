import { describe, expect, it } from 'vitest';
import { applyEffect, fallDamage, freshBody, restInHut, tickBody, type Conditions } from '../src/game/body';

const base: Conditions = { dtSec: 30, gainM: 0, activity: 'walk', rain: false, jacket: false, hot: false, altitudeM: 2500, trait: 'warm' };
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
