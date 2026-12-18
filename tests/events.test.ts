import { describe, expect, it } from 'vitest';
import { applyEffect, freshBody, GAME_MIN_PER_SEC, tickBody, type Conditions } from '../src/game/body';
import { HELP_COINS, placeEvents, SHORTCUT_PX, trailEvent, type EventId, type Trail } from '../src/game/events';
import { altAt, MOUNTAINS, mountain } from '../src/game/mountains';

const ALL: EventId[] = ['trade', 'injured', 'view', 'shortcut', 'lostItem', 'wildlife', 'stream'];
const trail: Trail = { body: freshBody(), pack: { riceBall: 2, water: 1, firstAid: 1 }, minutes: 600, coins: 100, aheadPx: 0 };
const ctx = { animal: 'raven', bottles: 3, filter: false, trait: 'medic' as const, altitudeM: 2500, fits: () => true };
const pick = (id: EventId, i: number, roll = 0.99, t = trail, c = ctx) => trailEvent(id, t, c).choices[i].pick(t, roll).trail;

describe('placing events', () => {
  it('spreads events along every climb, clear of stops and the summit, a stream only on the lower trail of some routes', () => {
    for (const m of MOUNTAINS) {
      const evs = placeEvents(m, 7, 3);
      expect(evs.length, m.id).toBeGreaterThan(0);
      expect(placeEvents(m, 7, 3)).toEqual(evs);
      for (const e of evs) {
        expect(m.stops.every((st) => Math.abs(st.x - e.x) >= 900), `${m.id} ${e.x}`).toBe(true);
        expect(e.x + SHORTCUT_PX).toBeLessThan(m.summitX);
        if (e.id === 'stream') expect(altAt(m, e.x)).toBeLessThan(m.streamBelowM ?? 0);
      }
      // No repeats until every kind has come up.
      expect(new Set(evs.slice(0, 7).map((e) => e.id)).size).toBe(Math.min(7, evs.length));
    }
  });

  it('no stream when you carry no bottles to fill', () => {
    for (let seed = 0; seed < 20; seed++) expect(placeEvents(mountain('kilimanjaro'), seed, 0).some((e) => e.id === 'stream')).toBe(false);
  });
});

describe('event choices', () => {
  it('the last choice never costs supplies or health', () => {
    for (const id of ALL) {
      const t = pick(id, trailEvent(id, trail, ctx).choices.length - 1, 0);
      expect(t.pack, id).toEqual(trail.pack);
      expect(t.body.health, id).toBe(trail.body.health);
      expect(t.body.stomachBug, id).toBe(false);
    }
  });

  it('a trade swaps your smallest snack for a litre of water, if you have one', () => {
    expect(pick('trade', 0).pack).toMatchObject({ riceBall: 1, water: 2 });
    expect(trailEvent('trade', { ...trail, pack: { water: 1 } }, ctx).choices[0].enabled).toBe(false);
  });

  it('helping an injured hiker costs a first-aid kit and an hour, and pays coins', () => {
    const t = pick('injured', 0);
    expect(t).toMatchObject({ coins: 100 + HELP_COINS, minutes: 660, pack: { firstAid: 0 } });
    expect(trailEvent('injured', { ...trail, pack: {} }, ctx).choices[0].enabled).toBe(false);
  });

  it('time spent stopped still uses food and water; walking on costs none', () => {
    for (const [id, min] of [['injured', 60], ['view', 15], ['wildlife', 10]] as const) {
      const t = pick(id, 0);
      expect(t.minutes, id).toBe(600 + min);
      expect(t.body.hunger, id).toBeLessThan(100);
      expect(t.body.thirst, id).toBeLessThan(100);
      expect(pick(id, 1).body, id).toEqual(trail.body);
    }
    expect(pick('injured', 0).body.thirst).toBeLessThan(pick('view', 0).body.thirst);
  });

  it('a full pack has no room for the traded litre or the dropped bar', () => {
    const full = { ...ctx, fits: () => false };
    expect(trailEvent('trade', trail, full).choices[0]).toMatchObject({ enabled: false, label: 'No room in your pack for a litre' });
    expect(trailEvent('lostItem', trail, full).choices[0]).toMatchObject({ enabled: false, label: 'No room in your pack' });
  });

  it('a view is worth stopping for: a quarter hour that refills some stamina', () => {
    const tired = { ...trail, body: { ...freshBody(), stamina: 40 } };
    expect(pick('view', 0, 0.5, tired)).toMatchObject({ minutes: 615, body: { stamina: 65, health: 100 } });
    expect(pick('view', 1, 0.5, tired)).toEqual(tired);
  });

  it('the shortcut skips trail for stamina, and never hurts', () => {
    for (const roll of [0.01, 0.5, 0.99]) expect(pick('shortcut', 0, roll)).toMatchObject({ aheadPx: SHORTCUT_PX, body: { sprain: false, health: 100, stamina: 70 } });
  });

  it('wildlife is watched, never a threat: it takes nothing', () => {
    const tired = { ...trail, body: { ...freshBody(), stamina: 40 } };
    expect(pick('wildlife', 0, 0.01, tired)).toMatchObject({ minutes: 610, pack: trail.pack, body: { stamina: 55 } });
    expect(trailEvent('wildlife', trail, ctx).text).toBe('A raven watches you from a rock nearby.');
    expect(trailEvent('wildlife', trail, { ...ctx, animal: 'alpine chough' }).text).toBe('An alpine chough watches you from a rock nearby.');
  });

  it('untreated stream water can bring a stomach bug; a filter makes it safe', () => {
    expect(pick('stream', 0, 0.1)).toMatchObject({ pack: { water: 3 }, body: { stomachBug: true } });
    expect(pick('stream', 0, 0.9).body.stomachBug).toBe(false);
    expect(pick('stream', 0, 0.1, trail, { ...ctx, filter: true }).body.stomachBug).toBe(false);
    expect(trailEvent('stream', { ...trail, pack: { water: 3 } }, ctx).choices[0].enabled).toBe(false);
  });

  it('a stomach bug doubles food and water drain until a first-aid kit treats it', () => {
    const c: Conditions = { dtSec: 60 / GAME_MIN_PER_SEC, gainM: 0, activity: 'walk', rain: false, snow: false, wind: false, jacket: false, hot: false, cold: false, night: false, layers: false, sheltered: false, boots: true, altitudeM: 2000, trait: 'fast' };
    const sick = { ...freshBody(), stomachBug: true };
    expect(100 - tickBody(sick, c).thirst).toBeCloseTo(2 * (100 - tickBody(freshBody(), c).thirst));
    expect(applyEffect(sick, { health: 40 }, 'fast').stomachBug).toBe(false);
  });
});
