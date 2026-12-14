import { describe, expect, it } from 'vitest';
import { applyEffect, freshBody, tickBody, type Conditions } from '../src/game/body';
import { HELP_COINS, placeEvents, SHORTCUT_PX, trailEvent, type EventId, type Trail } from '../src/game/events';
import { altAt, MOUNTAINS, mountain } from '../src/game/mountains';

const ALL: EventId[] = ['trade', 'injured', 'rockfall', 'shortcut', 'lostItem', 'thief', 'stream'];
const trail: Trail = { body: freshBody(), pack: { riceBall: 2, water: 1, firstAid: 1 }, minutes: 600, coins: 100, aheadPx: 0 };
const ctx = { thief: 'raven', bottles: 3, filter: false };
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

  it('running through rockfall sometimes hurts; waiting costs time', () => {
    expect(pick('rockfall', 0, 0.1).body.health).toBe(75);
    expect(pick('rockfall', 0, 0.9).body.health).toBe(100);
    expect(pick('rockfall', 1).minutes).toBe(630);
  });

  it('the shortcut skips trail but can sprain an ankle', () => {
    expect(pick('shortcut', 0, 0.9)).toMatchObject({ aheadPx: SHORTCUT_PX, body: { sprain: false, stamina: 70 } });
    expect(pick('shortcut', 0, 0.1).body.sprain).toBe(true);
  });

  it('a thief takes a snack half the time if you ignore it', () => {
    expect(pick('thief', 0, 0.1).pack.riceBall).toBe(1);
    expect(pick('thief', 0, 0.9).pack.riceBall).toBe(2);
    expect(trailEvent('thief', trail, ctx).text).toBe('A raven is eyeing your pack.');
    expect(trailEvent('thief', trail, { ...ctx, thief: 'alpine chough' }).text).toBe('An alpine chough is eyeing your pack.');
  });

  it('untreated stream water can bring a stomach bug; a filter makes it safe', () => {
    expect(pick('stream', 0, 0.1)).toMatchObject({ pack: { water: 3 }, body: { stomachBug: true } });
    expect(pick('stream', 0, 0.9).body.stomachBug).toBe(false);
    expect(pick('stream', 0, 0.1, trail, { ...ctx, filter: true }).body.stomachBug).toBe(false);
    expect(trailEvent('stream', { ...trail, pack: { water: 3 } }, ctx).choices[0].enabled).toBe(false);
  });

  it('a stomach bug doubles food and water drain until a first-aid kit treats it', () => {
    const c: Conditions = { dtSec: 30, gainM: 0, activity: 'walk', rain: false, snow: false, wind: false, jacket: false, hot: false, cold: false, night: false, layers: false, sheltered: false, boots: true, altitudeM: 2000, trait: 'fast' };
    const sick = { ...freshBody(), stomachBug: true };
    expect(100 - tickBody(sick, c).thirst).toBeCloseTo(2 * (100 - tickBody(freshBody(), c).thirst));
    expect(applyEffect(sick, { health: 40 }, 'fast').stomachBug).toBe(false);
  });
});
