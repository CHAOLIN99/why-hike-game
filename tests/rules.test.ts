import { describe, expect, it } from 'vitest';
import { altAt, descentStop, hutPrice, turnBackStop, nightPrice, isUnlocked, MOUNTAINS, missingGear, mountain } from '../src/game/mountains';
import { freshBody, sleepAtStop } from '../src/game/body';

const FUJI = mountain('fuji');
import { fits, packCapacity, packWeight, pickItem, refillBottles, shopItems, wear } from '../src/game/items';
import { payout } from '../src/game/run';
import { BLOCKS, blockAt, rollWeather, weatherHere, weatherSpeed, type Sky } from '../src/game/weather';

describe('Fuji route', () => {
  it('runs from the 5th Station to the crater rim', () => {
    expect(altAt(FUJI, 0)).toBe(2305);
    expect(altAt(FUJI, FUJI.summitX)).toBe(3776);
  });

  it('passes each station at its real height', () => {
    for (const s of FUJI.stops) expect(altAt(FUJI, s.x)).toBeCloseTo(s.m);
  });

  it('never goes down', () => {
    for (let x = 0; x < FUJI.worldW; x += 50) expect(altAt(FUJI, x + 50)).toBeGreaterThanOrEqual(altAt(FUJI, x));
  });
});

describe('payout', () => {
  const run = { reachedM: 3776, summited: true, turnedBack: false, health: 100, hours: 6 };

  it('pays height, summit, safe return and condition', () => {
    expect(payout(run, FUJI).total).toBe(120 + 80 + 30 + 30);
  });

  it('turning back at the trailhead earns nothing', () => {
    expect(payout({ ...run, reachedM: 2310, summited: false, turnedBack: true }, FUJI).total).toBe(0);
  });
});

describe('real mountain links', () => {
  it('every mountain links to its own official page over https', () => {
    for (const m of MOUNTAINS) {
      expect(new URL(m.link.url).protocol, m.id).toBe('https:');
      expect(m.link.label.length, m.id).toBeGreaterThan(0);
    }
    expect(new Set(MOUNTAINS.map((m) => m.link.url)).size).toBe(MOUNTAINS.length);
  });
});

describe('turning back', () => {
  it('walks down to the nearest hut or camp below, or the trailhead', () => {
    expect(turnBackStop(FUJI, 100)).toBeUndefined();
    for (const m of MOUNTAINS) {
      const stops = m.stops.filter((st) => st.kind !== 'landmark');
      expect(turnBackStop(m, stops[0].x - 1), m.id).toBeUndefined();
      stops.forEach((st, i) => expect(turnBackStop(m, (stops[i + 1]?.x ?? m.summitX) - 1)?.name, m.id).toBe(st.name));
    }
  });
});

describe('the descent', () => {
  it('ends at the highest hut or camp below each summit', () => {
    const ends = Object.fromEntries(MOUNTAINS.map((m) => [m.id, descentStop(m).name]));
    expect(ends).toMatchObject({ kilimanjaro: 'Barafu Camp', montBlanc: 'Goûter', matterhorn: 'Hörnli', k2: 'Camp 4, the Shoulder', everest: 'South Col' });
    for (const m of MOUNTAINS) {
      expect(descentStop(m).kind, m.id).not.toBe('landmark');
      expect(descentStop(m).x, m.id).toBeLessThan(m.summitX);
    }
  });
});

describe('weather', () => {
  it('covers 06:00 to 24:00 with a forecast per block', () => {
    const w = rollWeather(42);
    expect(w.blocks).toHaveLength(BLOCKS);
    expect(w.forecast.every((p) => p >= 0 && p <= 100)).toBe(true);
  });

  it('rolls every kind of sky over many days, mostly dry, and forecasts an outlook that agrees with the rain bars', () => {
    const seen = new Map<Sky, number>();
    for (let seed = 0; seed < 200; seed++) for (const sky of rollWeather(seed).blocks) seen.set(sky, (seen.get(sky) ?? 0) + 1);
    expect([...seen.keys()].sort()).toEqual(['fog', 'rain', 'storm', 'sun', 'wind']);
    expect(seen.get('sun')!).toBeGreaterThan(seen.get('storm')! * 3);
    const w = rollWeather(42);
    expect(w.outlook).toHaveLength(BLOCKS);
    expect(w.outlook).not.toContain('rain'); // rain is in the bars
    for (let seed = 0; seed < 200; seed++) {
      const d = rollWeather(seed);
      d.outlook.forEach((o, i) => {
        if (o === 'storm') expect(d.forecast[i]).toBeGreaterThanOrEqual(50);
        if (o === 'wind') expect(d.forecast[i]).toBeLessThan(50);
      });
    }
  });

  it('rain falls as snow above the snow line, where fog and storms become a whiteout', () => {
    expect(weatherHere('rain', 3000, 4000)).toEqual({ rain: true, snow: false, wind: false, fog: false, whiteout: false });
    expect(weatherHere('rain', 4200, 4000)).toEqual({ rain: false, snow: true, wind: false, fog: false, whiteout: false });
    expect(weatherHere('storm', 3000, 4000)).toMatchObject({ rain: true, wind: true, whiteout: false });
    expect(weatherHere('storm', 4200, 4000)).toMatchObject({ snow: true, wind: true, whiteout: true });
    expect(weatherHere('fog', 4200, 4000)).toMatchObject({ fog: false, whiteout: true });
  });

  it('wind, snow and fog slow you; a whiteout slows you most', () => {
    expect(weatherSpeed(weatherHere('sun', 3000, 4000))).toBe(1);
    expect(weatherSpeed(weatherHere('wind', 3000, 4000))).toBeCloseTo(0.85);
    expect(weatherSpeed(weatherHere('fog', 3000, 4000))).toBeCloseTo(0.9);
    expect(weatherSpeed(weatherHere('rain', 4200, 4000))).toBeCloseTo(0.85);
    expect(weatherSpeed(weatherHere('storm', 3000, 4000))).toBeCloseTo(0.85);
    expect(weatherSpeed(weatherHere('storm', 4200, 4000))).toBe(0.6);
  });

  it('maps clock time to 2-hour blocks', () => {
    expect(blockAt(6 * 60)).toBe(0);
    expect(blockAt(9 * 60)).toBe(1);
    expect(blockAt(30 * 60)).toBe(BLOCKS - 1);
  });
});

describe('refillBottles', () => {
  it('fills the bottles you brought back up, and no more', () => {
    expect(refillBottles({ water: 1, riceBall: 2 }, 4)).toEqual({ water: 4, riceBall: 2 });
    expect(refillBottles({}, 0).water).toBe(0);
    expect(refillBottles({ water: 5 }, 3).water).toBe(5);
  });
});

describe('packWeight', () => {
  it('adds consumables and worn gear', () => {
    expect(packWeight({ water: 2, riceBall: 1 }, ['rainJacket'])).toBe(2.6);
  });
});

describe('backpacks', () => {
  it('take nothing more once full, though a bigger backpack makes its own room', () => {
    const eight = { water: 7, riceBall: 4 }; // 7.8 kg in an 8 kg day pack
    expect(fits(eight, [], 'fast', 'riceBall')).toBe(true);
    expect(fits({ ...eight, riceBall: 5 }, [], 'fast', 'riceBall')).toBe(false);
    expect(fits({ ...eight, riceBall: 5 }, [], 'warm', 'water')).toBe(true);
    expect(fits({ ...eight, riceBall: 5 }, [], 'fast', 'trekkingPack')).toBe(true);
    expect(fits({ water: 8 }, [], 'fast', 'oxygen')).toBe(false);
  });

  it('carry 8 kg, 15 in a trekking pack and 25 in an expedition pack; the warm hiker 20% more', () => {
    expect(packCapacity('fast', [])).toBe(8);
    expect(packCapacity('warm', [])).toBe(9.6);
    expect(packCapacity('fast', ['boots', 'trekkingPack'])).toBe(15);
    expect(packCapacity('warm', ['expeditionPack'])).toBe(30);
  });

  it('the expedition pack trades in the trekking pack, and its own weight counts', () => {
    const gear = wear(wear(['boots'], 'trekkingPack'), 'expeditionPack');
    expect(gear).toEqual(['boots', 'expeditionPack']);
    expect(packWeight({}, gear)).toBe(2.5);
  });

  it('the shop sells only what you do not have, and one backpack: the next one up', () => {
    const packs = (gear: Parameters<typeof shopItems>[0]) => shopItems(gear).filter((id) => id.endsWith('Pack'));
    expect(packs([])).toEqual(['trekkingPack']);
    expect(packs(['trekkingPack'])).toEqual(['expeditionPack']);
    expect(packs(['expeditionPack'])).toEqual([]);
    expect(shopItems(['boots'])).not.toContain('boots');
    expect(shopItems(['boots'])).toContain('riceBall');
  });
});

describe('pickItem', () => {
  const pack = { riceBall: 1, energyBar: 1, water: 1, firstAid: 1 };

  it('eats the biggest food that fits in the hunger gap', () => {
    expect(pickItem(pack, 'eat', 50)).toBe('riceBall');
    expect(pickItem(pack, 'eat', 20)).toBe('energyBar');
  });

  it('uses the smallest item when every one would overflow', () => {
    expect(pickItem(pack, 'eat', 5)).toBe('energyBar');
  });

  it('finds nothing when that kind of item has run out', () => {
    expect(pickItem({ water: 0 }, 'drink', 50)).toBeUndefined();
  });

  it('G takes altitude medicine whenever there is some', () => {
    expect(pickItem({ meds: 1 }, 'meds', 0.2)).toBe('meds');
  });
});

describe('nightPrice', () => {
  it('stays between 30 and 45 coins, dearer higher up', () => {
    expect(nightPrice(FUJI, 2390)).toBe(31);
    expect(nightPrice(FUJI, 3600)).toBe(43);
    for (const m of MOUNTAINS) for (const st of m.stops) {
      expect(nightPrice(m, st.m)).toBeGreaterThanOrEqual(30);
      expect(nightPrice(m, st.m)).toBeLessThanOrEqual(45);
    }
  });
});

describe('hutPrice', () => {
  it('rises with the altitude of the hut', () => {
    expect(hutPrice(12, FUJI, 2390)).toBe(14);
    expect(hutPrice(12, FUJI, 3600)).toBe(36);
  });
});

describe('Kilimanjaro, Machame Route', () => {
  const KILI = mountain('kilimanjaro');

  it('runs from Machame Gate to Uhuru Peak, passing each stop at its real height', () => {
    expect(altAt(KILI, 0)).toBe(1640);
    expect(altAt(KILI, KILI.summitX)).toBe(5895);
    for (const s of KILI.stops) expect(altAt(KILI, s.x)).toBeCloseTo(s.m);
  });

  it('climbs high to Lava Tower, then sleeps low at Barranco', () => {
    const lava = KILI.stops.find((s) => s.name === 'Lava Tower')!;
    const barranco = KILI.stops.find((s) => s.name === 'Barranco Camp')!;
    expect(lava.m - barranco.m).toBeGreaterThan(600);
  });

  it('opens once Mount Fuji is summited', () => {
    expect(isUnlocked(KILI, [])).toBe(false);
    expect(isUnlocked(KILI, ['Mount Fuji'])).toBe(true);
  });
});

describe('Mont Blanc, Goûter Route', () => {
  const MB = mountain('montBlanc');
  const stop = (name: string) => MB.stops.find((s) => s.name === name)!;

  it("runs from the Nid d'Aigle to the summit, passing each stop at its real height", () => {
    expect(altAt(MB, 0)).toBe(2372);
    expect(altAt(MB, MB.summitX)).toBe(4806);
    for (const s of MB.stops) expect(altAt(MB, s.x)).toBeCloseTo(s.m);
  });

  it('opens once Kilimanjaro is summited, and needs crampons and an ice axe', () => {
    expect(isUnlocked(MB, ['Mount Fuji'])).toBe(false);
    expect(isUnlocked(MB, ['Mount Fuji', 'Kilimanjaro'])).toBe(true);
    expect(missingGear(MB, ['boots'])).toEqual(['crampons']);
    expect(missingGear(MB, ['boots', 'crampons'])).toEqual([]);
    expect(missingGear(FUJI, [])).toEqual([]);
  });

  it('a night at Tête Rousse, then one at the Goûter hut, leaves the summit within 400 m of what the body is used to', () => {
    const night1 = sleepAtStop(freshBody(), { trait: 'warm', sleepM: stop('Tête Rousse').m, dayMaxM: stop('Tête Rousse').m, minutes: 15 * 60, meals: true });
    const night2 = sleepAtStop(night1.body, { trait: 'warm', sleepM: stop('Goûter').m, dayMaxM: stop('Goûter').m, minutes: night1.minutes + 9 * 60, meals: true });
    expect(night2.body.ams).toBe(0);
    expect(MB.summitM - night2.body.ceilingM).toBeLessThan(400);
  });
});

describe('Matterhorn, Hörnli Ridge', () => {
  const MH = mountain('matterhorn');
  const steepest = (m: typeof MH) => {
    let max = 0;
    for (let x = 0; x < m.summitX; x += 50) max = Math.max(max, (altAt(m, x + 50) - altAt(m, x)) / 50);
    return max;
  };

  it('runs from Schwarzsee to the Swiss summit, passing each stop at its real height', () => {
    expect(altAt(MH, 0)).toBe(2583);
    expect(altAt(MH, MH.summitX)).toBe(4478);
    for (const s of MH.stops) expect(altAt(MH, s.x)).toBeCloseTo(s.m);
  });

  it('opens once Mont Blanc is summited, and needs crampons and an ice axe', () => {
    expect(isUnlocked(MH, ['Mount Fuji', 'Kilimanjaro'])).toBe(false);
    expect(isUnlocked(MH, ['Mount Fuji', 'Kilimanjaro', 'Mont Blanc'])).toBe(true);
    expect(missingGear(MH, [])).toEqual(['crampons']);
  });

  it('is steeper than any earlier route', () => {
    for (const id of ['fuji', 'kilimanjaro', 'montBlanc'] as const) expect(steepest(MH)).toBeGreaterThan(steepest(mountain(id)));
  });
});

describe('Aconcagua, Normal Route', () => {
  const AC = mountain('aconcagua');

  it('runs from the Horcones trailhead to the summit, passing each camp at its height', () => {
    expect(altAt(AC, 0)).toBe(2950);
    expect(altAt(AC, AC.summitX)).toBe(6961);
    for (const s of AC.stops) expect(altAt(AC, s.x)).toBeCloseTo(s.m);
  });

  it('opens once the Matterhorn is summited, and needs crampons and an ice axe', () => {
    expect(isUnlocked(AC, ['Mount Fuji', 'Kilimanjaro', 'Mont Blanc'])).toBe(false);
    expect(isUnlocked(AC, ['Mount Fuji', 'Kilimanjaro', 'Mont Blanc', 'Matterhorn'])).toBe(true);
    expect(missingGear(AC, [])).toEqual(['crampons']);
  });

  it('a night at every camp never sleeps more than 500 m above what the body is used to', () => {
    let body = freshBody();
    for (const s of AC.stops) {
      expect(s.m - body.ceilingM).toBeLessThanOrEqual(500);
      body = sleepAtStop(body, { trait: 'warm', sleepM: s.m, dayMaxM: s.m, minutes: 15 * 60, meals: true }).body;
    }
    expect(body.ams).toBe(0);
  });
});

describe('Denali, West Buttress', () => {
  const DE = mountain('denali');

  it('runs from Kahiltna base camp to the summit, passing each stop at its height', () => {
    expect(altAt(DE, 0)).toBe(2200);
    expect(altAt(DE, DE.summitX)).toBe(6190);
    for (const s of DE.stops) expect(altAt(DE, s.x)).toBeCloseTo(s.m);
  });

  it('opens once Aconcagua is summited, and needs crampons and an ice axe', () => {
    expect(isUnlocked(DE, ['Matterhorn'])).toBe(false);
    expect(isUnlocked(DE, ['Matterhorn', 'Aconcagua'])).toBe(true);
    expect(missingGear(DE, [])).toEqual(['crampons']);
  });

  it('is on snow from base camp up', () => {
    expect(DE.snowM).toBeLessThanOrEqual(DE.startM);
  });

  it('a night at every camp never sleeps more than 500 m above what the body is used to', () => {
    let body = freshBody();
    for (const s of DE.stops.filter((st) => st.kind === 'camp')) {
      expect(s.m - body.ceilingM).toBeLessThanOrEqual(500);
      body = sleepAtStop(body, { trait: 'warm', sleepM: s.m, dayMaxM: s.m, minutes: 15 * 60, meals: true }).body;
    }
    expect(body.ams).toBe(0);
  });
});

describe('K2, Abruzzi Spur', () => {
  const K = mountain('k2');
  const camps = K.stops.filter((st) => st.kind === 'camp');

  it('runs from base camp to the summit, passing each stop at its height', () => {
    expect(altAt(K, 0)).toBe(5000);
    expect(altAt(K, K.summitX)).toBe(8611);
    for (const s of K.stops) expect(altAt(K, s.x)).toBeCloseTo(s.m);
  });

  it('opens once Denali is summited, and needs crampons and an ice axe', () => {
    expect(isUnlocked(K, ['Aconcagua'])).toBe(false);
    expect(isUnlocked(K, ['Aconcagua', 'Denali'])).toBe(true);
    expect(missingGear(K, [])).toEqual(['crampons']);
  });

  it('starts acclimatized to base camp after the trek in, and no camp night is more than 500 m above that', () => {
    let body = freshBody(K.acclimatizedM);
    expect(K.startM - body.ceilingM).toBeLessThan(0);
    for (const s of camps) {
      expect(s.m - body.ceilingM).toBeLessThanOrEqual(500);
      body = sleepAtStop(body, { trait: 'warm', sleepM: s.m, dayMaxM: s.m, minutes: 15 * 60, meals: true }).body;
    }
    // The summit is in the death zone: always above what the body can get used to.
    expect(K.summitM).toBeGreaterThan(body.ceilingM + 500);
  });
});

describe('Mount Everest, Southeast Ridge', () => {
  const EV = mountain('everest');

  it('runs from Everest Base Camp to the summit, passing each stop at its height', () => {
    expect(altAt(EV, 0)).toBe(5364);
    expect(altAt(EV, EV.summitX)).toBe(8849);
    for (const s of EV.stops) expect(altAt(EV, s.x)).toBeCloseTo(s.m);
  });

  it('opens once K2 is summited, and needs crampons and an oxygen system', () => {
    expect(isUnlocked(EV, ['Denali'])).toBe(false);
    expect(isUnlocked(EV, ['Denali', 'K2'])).toBe(true);
    expect(missingGear(EV, ['crampons'])).toEqual(['oxygen']);
    expect(missingGear(EV, ['crampons', 'oxygen'])).toEqual([]);
  });

  it('a night at every camp never sleeps more than 500 m above what the body is used to', () => {
    let body = freshBody(EV.acclimatizedM);
    for (const s of EV.stops.filter((st) => st.kind === 'camp')) {
      expect(s.m - body.ceilingM).toBeLessThanOrEqual(500);
      body = sleepAtStop(body, { trait: 'warm', sleepM: s.m, dayMaxM: s.m, minutes: 15 * 60, meals: true }).body;
    }
    expect(body.ams).toBe(0);
  });
});
