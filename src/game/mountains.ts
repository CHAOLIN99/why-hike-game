/**
 * Playable mountains. Each level is a compressed side view of a real route: x in px
 * along the trail, altitude in real metres. Facts shared with the artwork (country,
 * silhouette) live in PEAKS (src/art/peaks.ts); `peak` is the index into it.
 */

import type { ItemId } from './items';

export type MountainId = 'fuji' | 'kilimanjaro' | 'montBlanc' | 'matterhorn' | 'aconcagua' | 'denali' | 'k2' | 'everest';

export interface Stop {
  x: number;
  name: string;
  m: number;
  /** A hut you pay at, a camp your crew sets up, or a landmark you only pass. */
  kind: 'hut' | 'camp' | 'landmark';
}

/** The route's own landscape, so each country looks like itself. */
export interface Land {
  /** The skyline behind the route. */
  backdrop: 'foothills' | 'savanna' | 'needles' | 'strata' | 'domes' | 'walls';
  /** Trees below the treeline. */
  tree: 'larch' | 'rainforest' | 'spruce' | 'pine' | 'none';
  /** Plants between the treeline and the shrubline. */
  plant: 'dwarfLarch' | 'groundsel' | 'meadow' | 'tussock' | 'none';
  /** What lies on bare ground above the plants. */
  rock: 'scoria' | 'scree' | 'moraine';
  /** What stands on the snow. */
  ice?: 'crevasses' | 'seracs' | 'penitentes';
}

export interface Mountain {
  id: MountainId;
  name: string;
  route: string;
  /** Where the route starts, for base camp ("Yoshida Trail 5th Station"). */
  startName: string;
  startM: number;
  summitName: string;
  summitM: number;
  worldW: number;
  summitX: number;
  /** Vertical px per metre climbed. */
  pxPerM: number;
  /** Coins for reaching the top, scaled by the share of the climb completed; plus the summit bonus. */
  baseCoins: number;
  summitBonus: number;
  treelineM: number;
  shrublineM: number;
  land: Land;
  /** What passing hikers say, to someone climbing and to someone descending. */
  greetings: { up: string[]; down: string[] };
  /** Streams cross the trail below this height (none on dry or glaciated routes). */
  streamBelowM?: number;
  /** A bird or animal often met on this route. */
  animal: string;
  /** The real mountain's official page (its park, or the hut on its route), in the country's own language where the page has one. */
  link: { url: string; label: string };
  /** [x, metres] waypoints; altitude eases between them. */
  profile: [number, number][];
  /** Huts, camps and landmarks along the route. */
  stops: Stop[];
  peak: number;
  /** Must be summited before this one opens. */
  unlockAfter?: MountainId;
  /** Gear you cannot start without. */
  needs?: ItemId[];
  /** Above this the trail is snow and glacier. */
  snowM?: number;
  /** A long trek to base camp leaves the body used to this height at the start (else 3,000 m). */
  acclimatizedM?: number;
}

/** Mount Fuji, Yoshida Trail: from the 5th Station (2,305 m) to the crater rim (3,776 m). */
const FUJI: Mountain = {
  id: 'fuji',
  name: 'Mount Fuji',
  route: 'Yoshida Trail',
  startName: 'Yoshida Trail 5th Station',
  startM: 2305,
  summitName: 'Crater rim',
  summitM: 3776,
  worldW: 20000,
  summitX: 19700,
  pxPerM: 0.9,
  baseCoins: 120,
  summitBonus: 80,
  // Larch and pine thin out just above the 5th Station; low shrubs reach a little higher.
  treelineM: 2500,
  shrublineM: 2750,
  // Japanese larch forest gives way to wind-bent dwarf larch, then bare volcanic scoria.
  land: { backdrop: 'foothills', tree: 'larch', plant: 'dwarfLarch', rock: 'scoria' },
  // Climbers on Fuji greet each other; those coming down cheer on those going up.
  greetings: { up: ['Konnichiwa!', 'Good morning!', 'Nice pace!'], down: ['Ganbatte!', 'Konnichiwa!', 'Enjoy the climb!'] },
  animal: 'large-billed crow',
  link: { url: 'https://www.env.go.jp/park/fujihakone/', label: '環境省 · 富士箱根伊豆国立公園' },
  profile: [
    [0, 2305],
    [2200, 2390],
    [7000, 2700],
    [12500, 3100],
    [17500, 3600],
    [19700, 3776],
    [20000, 3776],
  ],
  stops: [
    { x: 2200, name: '6th Station', kind: 'hut', m: 2390 },
    { x: 7000, name: '7th Station', kind: 'hut', m: 2700 },
    { x: 12500, name: '8th Station', kind: 'hut', m: 3100 },
    { x: 17500, name: '9th Station', kind: 'hut', m: 3600 },
  ],
  peak: 0,
};

/**
 * Kilimanjaro, Machame Route: from Machame Gate (1,640 m) through rainforest, heath and
 * alpine desert to Uhuru Peak (5,895 m). Day 3 climbs to Lava Tower (4,630 m) and then
 * drops to sleep at Barranco Camp: the classic "climb high, sleep low".
 */
const KILIMANJARO: Mountain = {
  id: 'kilimanjaro',
  name: 'Kilimanjaro',
  route: 'Machame Route',
  startName: 'Machame Gate',
  startM: 1640,
  summitName: 'Uhuru Peak',
  summitM: 5895,
  worldW: 42000,
  summitX: 41500,
  pxPerM: 0.9,
  baseCoins: 300,
  summitBonus: 200,
  // Rainforest gives way to heath and moorland around 2,800 m; little grows above 4,000 m.
  treelineM: 2800,
  shrublineM: 4000,
  // Montane rainforest, then the heath and moorland of giant groundsels and lobelias, above the savanna plains.
  land: { backdrop: 'savanna', tree: 'rainforest', plant: 'groundsel', rock: 'scree' },
  // "Jambo!" (hello); "Pole pole!" (slowly, slowly) is what everyone says to climbers on Kilimanjaro.
  greetings: { up: ['Jambo!', 'Habari?', 'Jambo!'], down: ['Pole pole!', 'Jambo!', 'Pole pole!'] },
  // Karanga Camp (3,995 m) is the last water point on the Machame Route.
  streamBelowM: 4000,
  animal: 'white-necked raven',
  link: { url: 'https://tanzaniaparks.go.tz/nationalparks/kilimanjaro', label: 'Hifadhi ya Taifa ya Kilimanjaro · TANAPA' },
  profile: [
    [0, 1640],
    [7000, 2835],
    [14000, 3850],
    [19500, 4630],
    [24000, 3960],
    [28500, 3995],
    [34000, 4673],
    [39500, 5756],
    [41500, 5895],
    [42000, 5895],
  ],
  stops: [
    { x: 7000, name: 'Machame Camp', kind: 'camp', m: 2835 },
    { x: 14000, name: 'Shira Camp', kind: 'camp', m: 3850 },
    { x: 19500, name: 'Lava Tower', kind: 'landmark', m: 4630 },
    { x: 24000, name: 'Barranco Camp', kind: 'camp', m: 3960 },
    { x: 28500, name: 'Karanga Camp', kind: 'camp', m: 3995 },
    { x: 34000, name: 'Barafu Camp', kind: 'camp', m: 4673 },
    { x: 39500, name: 'Stella Point', kind: 'landmark', m: 5756 },
  ],
  peak: 1,
  unlockAfter: 'fuji',
};

/**
 * Mont Blanc, Goûter Route: from the Nid d'Aigle tram stop (2,372 m) past Tête Rousse,
 * across the Grand Couloir and up the Aiguille du Goûter rock ridge to the Goûter hut,
 * then on glacier over the Dôme du Goûter and the Bosses ridge to the summit (4,806 m).
 */
const MONT_BLANC: Mountain = {
  id: 'montBlanc',
  name: 'Mont Blanc',
  route: 'Goûter Route',
  startName: "Nid d'Aigle",
  startM: 2372,
  summitName: 'Mont Blanc summit',
  summitM: 4806,
  worldW: 28300,
  summitX: 28000,
  pxPerM: 0.9,
  baseCoins: 250,
  summitBonus: 180,
  // The tram stops above the Chamonix treeline; only low alpine shrubs grow around it.
  treelineM: 2200,
  shrublineM: 2600,
  // Spruce in the Chamonix valley, alpine meadow, the granite Aiguilles, and crevassed glacier on the Dôme.
  land: { backdrop: 'needles', tree: 'spruce', plant: 'meadow', rock: 'scree', ice: 'crevasses' },
  greetings: { up: ['Bonjour !', 'Salut !', 'Bonjour !'], down: ['Bon courage !', 'Bonjour !', 'Courage !'] },
  streamBelowM: 3200,
  animal: 'alpine chough',
  link: { url: 'https://montblanc.ffcam.fr/refuge-home-1.html', label: 'Refuge du Goûter · voie normale du Mont Blanc' },
  profile: [
    [0, 2372],
    [8500, 3167],
    [10500, 3300],
    [15500, 3835],
    [21500, 4304],
    [23000, 4362],
    [28000, 4806],
    [28300, 4806],
  ],
  stops: [
    { x: 8500, name: 'Tête Rousse', kind: 'hut', m: 3167 },
    { x: 10500, name: 'Grand Couloir', kind: 'landmark', m: 3300 },
    { x: 15500, name: 'Goûter', kind: 'hut', m: 3835 },
    { x: 21500, name: 'Dôme du Goûter', kind: 'landmark', m: 4304 },
    // An unstaffed emergency shelter: you pass it, you cannot stay.
    { x: 23000, name: 'Vallot shelter', kind: 'landmark', m: 4362 },
  ],
  peak: 2,
  unlockAfter: 'kilimanjaro',
  needs: ['crampons'],
  snowM: 3800,
};

/**
 * Matterhorn, Hörnli Ridge: from the Schwarzsee cable car (2,583 m) up to the Hörnli hut
 * (3,260 m) at the foot of the ridge, then straight up the ridge past the Solvay emergency
 * shelter (4,003 m) to the Swiss summit (4,478 m). Shorter than Mont Blanc but far steeper.
 */
const MATTERHORN: Mountain = {
  id: 'matterhorn',
  name: 'Matterhorn',
  route: 'Hörnli Ridge',
  startName: 'Schwarzsee',
  startM: 2583,
  summitName: 'Swiss summit',
  summitM: 4478,
  worldW: 13100,
  summitX: 12800,
  pxPerM: 0.9,
  baseCoins: 300,
  summitBonus: 250,
  // Above Zermatt the larches end around 2,300 m; only low shrubs and grass around Schwarzsee.
  treelineM: 2300,
  shrublineM: 2700,
  // Arolla pine and larch below Zermatt's meadows, under a skyline of Valais four-thousanders.
  land: { backdrop: 'needles', tree: 'pine', plant: 'meadow', rock: 'scree' },
  // Swiss German hellos; climbers coming down wish you "Bergheil!", the old summit greeting.
  greetings: { up: ['Grüezi!', 'Hoi!', 'Grüezi!'], down: ['Bergheil!', 'Grüezi!', 'Hopp!'] },
  animal: 'alpine chough',
  link: { url: 'https://www.zermatt.ch/Media/Attraktionen/Matterhorn', label: 'Zermatt · Matterhorn' },
  profile: [
    [0, 2583],
    [7000, 3260],
    [10000, 4003],
    [12800, 4478],
    [13100, 4478],
  ],
  stops: [
    { x: 7000, name: 'Hörnli', kind: 'hut', m: 3260 },
    // An emergency shelter on a ledge of the ridge: you pass it, you cannot stay.
    { x: 10000, name: 'Solvay shelter', kind: 'landmark', m: 4003 },
  ],
  peak: 3,
  unlockAfter: 'montBlanc',
  needs: ['crampons'],
  // The upper ridge above the Shoulder holds snow and ice through the summer.
  snowM: 4200,
};

/**
 * Aconcagua, Normal Route: from the Horcones trailhead (2,950 m) up the Horcones valley
 * to Confluencia and the Plaza de Mulas base camp, then up the north side through
 * Plaza Canadá, Nido de Cóndores and Berlín to the summit (6,961 m), the highest point
 * outside Asia. Not technical, but long and very high: camp by camp is the only way.
 */
const ACONCAGUA: Mountain = {
  id: 'aconcagua',
  name: 'Aconcagua',
  route: 'Normal Route',
  startName: 'Horcones trailhead',
  startM: 2950,
  summitName: 'Aconcagua summit',
  summitM: 6961,
  worldW: 31300,
  summitX: 31000,
  pxPerM: 0.9,
  baseCoins: 400,
  summitBonus: 300,
  // A dry Andean valley: no trees at all, and low steppe shrubs only near the trailhead.
  treelineM: 2500,
  shrublineM: 3500,
  // The dry Horcones valley: striped rock, tussock grass, and penitentes, the Andes' blades of snow.
  land: { backdrop: 'strata', tree: 'none', plant: 'tussock', rock: 'scree', ice: 'penitentes' },
  greetings: { up: ['¡Hola!', '¡Buen día!', '¡Hola!'], down: ['¡Vamos!', '¡Hola!', '¡Suerte!'] },
  // Glacier streams run past Confluencia and Plaza de Mulas.
  streamBelowM: 4400,
  animal: 'Andean fox',
  link: { url: 'https://sitios.mendoza.gob.ar/energiayambiente/aconcagua/', label: 'Parque Provincial Aconcagua · Gobierno de Mendoza' },
  profile: [
    [0, 2950],
    [4000, 3368],
    [13000, 4370],
    [18000, 4910],
    [22000, 5570],
    [25000, 5940],
    [31000, 6961],
    [31300, 6961],
  ],
  stops: [
    { x: 4000, name: 'Confluencia', kind: 'camp', m: 3368 },
    { x: 13000, name: 'Plaza de Mulas', kind: 'camp', m: 4370 },
    { x: 18000, name: 'Plaza Canadá', kind: 'camp', m: 4910 },
    { x: 22000, name: 'Nido de Cóndores', kind: 'camp', m: 5570 },
    { x: 25000, name: 'Berlín', kind: 'camp', m: 5940 },
  ],
  peak: 4,
  unlockAfter: 'matterhorn',
  needs: ['crampons'],
  // Roughly where the dry north side keeps snow through the season.
  snowM: 5800,
};

/**
 * Denali, West Buttress: from Kahiltna base camp (7,200 ft, 2,200 m), where the glacier
 * planes land, up the Kahiltna Glacier to the 14,200 ft camp, over the West Buttress to
 * high camp (17,200 ft) and Denali Pass, to the summit (6,190 m). Snow and ice all the way.
 * Camp heights are the feet figures climbers and the park use, in metres.
 */
const DENALI: Mountain = {
  id: 'denali',
  name: 'Denali',
  route: 'West Buttress',
  startName: 'Kahiltna base camp',
  startM: 2200,
  summitName: 'Denali summit',
  summitM: 6190,
  worldW: 29300,
  summitX: 29000,
  pxPerM: 0.9,
  baseCoins: 400,
  summitBonus: 300,
  // Nothing grows on the glacier.
  treelineM: 0,
  shrublineM: 0,
  // The Kahiltna Glacier: crevasses all the way, under the Alaska Range's great snow domes.
  land: { backdrop: 'domes', tree: 'none', plant: 'none', rock: 'scree', ice: 'crevasses' },
  greetings: { up: ['Hey!', 'Morning!', 'Climb on!'], down: ['Climb safe!', 'Good luck up there!', 'Hey!'] },
  animal: 'raven',
  link: { url: 'https://www.nps.gov/dena/index.htm', label: 'Denali National Park and Preserve · NPS' },
  profile: [
    [0, 2200],
    [3000, 2377],
    [11000, 3353],
    [17000, 4328],
    [22000, 5242],
    [24500, 5547],
    [29000, 6190],
    [29300, 6190],
  ],
  stops: [
    { x: 3000, name: 'Camp 1', kind: 'camp', m: 2377 },
    { x: 11000, name: '11,000 ft camp', kind: 'camp', m: 3353 },
    { x: 17000, name: '14,200 ft camp', kind: 'camp', m: 4328 },
    { x: 22000, name: 'High camp', kind: 'camp', m: 5242 },
    { x: 24500, name: 'Denali Pass', kind: 'landmark', m: 5547 },
  ],
  peak: 5,
  unlockAfter: 'aconcagua',
  needs: ['crampons'],
  // The whole route is on glacier.
  snowM: 2200,
};

/**
 * K2, Abruzzi Spur: from base camp on the Godwin-Austen Glacier (5,000 m) to advanced base
 * camp at the foot of the spur, up past House's Chimney, over the Black Pyramid to the
 * Shoulder, then through the Bottleneck couloir to the summit (8,611 m). The camp heights
 * are typical; expeditions place them a little differently each year.
 */
const K2: Mountain = {
  id: 'k2',
  name: 'K2',
  route: 'Abruzzi Spur',
  startName: 'K2 base camp',
  startM: 5000,
  summitName: 'K2 summit',
  summitM: 8611,
  worldW: 29300,
  summitX: 29000,
  pxPerM: 0.9,
  baseCoins: 600,
  summitBonus: 500,
  treelineM: 0,
  shrublineM: 0,
  // The rubble-covered Godwin-Austen Glacier, its ice pinnacles, and Karakoram granite spires.
  land: { backdrop: 'needles', tree: 'none', plant: 'none', rock: 'moraine', ice: 'seracs' },
  // High-altitude porters from Baltistan; "Shabash!" is Urdu for "well done!".
  greetings: { up: ['Salaam!', 'Hello!', 'Salaam!'], down: ['Shabash!', 'Salaam!', 'Good luck!'] },
  animal: 'yellow-billed chough',
  link: { url: 'https://www.cknp.org/', label: 'Central Karakoram National Park' },
  profile: [
    [0, 5000],
    [3000, 5400],
    [9000, 6050],
    [12500, 6600],
    [13500, 6700],
    [18500, 7400],
    [23000, 7950],
    [25500, 8200],
    [29000, 8611],
    [29300, 8611],
  ],
  stops: [
    { x: 3000, name: 'Advanced base camp', kind: 'camp', m: 5400 },
    { x: 9000, name: 'Camp 1', kind: 'camp', m: 6050 },
    { x: 12500, name: "House's Chimney", kind: 'landmark', m: 6600 },
    { x: 13500, name: 'Camp 2', kind: 'camp', m: 6700 },
    { x: 18500, name: 'Camp 3', kind: 'camp', m: 7400 },
    { x: 23000, name: 'Camp 4, the Shoulder', kind: 'camp', m: 7950 },
    { x: 25500, name: 'The Bottleneck', kind: 'landmark', m: 8200 },
  ],
  peak: 6,
  unlockAfter: 'denali',
  needs: ['crampons'],
  snowM: 5000,
  // A week's trek up the Baltoro Glacier, and a night at base camp.
  acclimatizedM: 5600,
};

/**
 * Mount Everest, Southeast Ridge: from Everest Base Camp (5,364 m) through the Khumbu
 * Icefall and the Western Cwm, up the Lhotse Face to the South Col (7,906 m), then up the
 * ridge past the South Summit to the top of the world (8,849 m). Camp 1 and 2 heights vary
 * by source and season (about 5,940–6,065 m and 6,400–6,550 m).
 */
const EVEREST: Mountain = {
  id: 'everest',
  name: 'Mount Everest',
  route: 'Southeast Ridge',
  startName: 'Everest Base Camp',
  startM: 5364,
  summitName: 'Everest summit',
  summitM: 8849,
  worldW: 26300,
  summitX: 26000,
  pxPerM: 0.9,
  baseCoins: 800,
  summitBonus: 800,
  treelineM: 0,
  shrublineM: 0,
  // Khumbu moraine, the seracs of the Icefall, and long ice walls like Nuptse's.
  land: { backdrop: 'walls', tree: 'none', plant: 'none', rock: 'moraine', ice: 'seracs' },
  // Sherpa greetings; "Bistarai!" is Nepali for "slowly!".
  greetings: { up: ['Namaste!', 'Tashi delek!', 'Namaste!'], down: ['Bistarai!', 'Namaste!', 'Tashi delek!'] },
  animal: 'yellow-billed chough',
  link: { url: 'https://nepali.snp.gov.np/', label: 'सगरमाथा राष्ट्रिय निकुञ्ज' },
  profile: [
    [0, 5364],
    [5000, 5943],
    [9000, 6400],
    [14000, 7163],
    [18000, 7906],
    [24500, 8749],
    [26000, 8849],
    [26300, 8849],
  ],
  stops: [
    { x: 5000, name: 'Camp 1', kind: 'camp', m: 5943 },
    { x: 9000, name: 'Camp 2', kind: 'camp', m: 6400 },
    { x: 14000, name: 'Camp 3', kind: 'camp', m: 7163 },
    { x: 18000, name: 'South Col', kind: 'camp', m: 7906 },
    { x: 24500, name: 'South Summit', kind: 'landmark', m: 8749 },
  ],
  peak: 7,
  unlockAfter: 'k2',
  needs: ['crampons', 'oxygen'],
  snowM: 5364,
  // Ten days' trek up the Khumbu valley, and a night at base camp.
  acclimatizedM: 5964,
};

export const MOUNTAINS: Mountain[] = [FUJI, KILIMANJARO, MONT_BLANC, MATTERHORN, ACONCAGUA, DENALI, K2, EVEREST];

/** Where the descent ends: the highest hut or camp, as real summit days end there. */
export function descentStop(m: Mountain): Stop {
  return m.stops.filter((st) => st.kind !== 'landmark').reduce((a, b) => (b.x > a.x ? b : a));
}

/** Where turning back at `x` ends: the nearest hut or camp below, or the trailhead (undefined). */
export function turnBackStop(m: Mountain, x: number): Stop | undefined {
  return m.stops.filter((st) => st.kind !== 'landmark' && st.x < x).at(-1);
}

export function mountain(id: MountainId): Mountain {
  return MOUNTAINS.find((m) => m.id === id) ?? FUJI;
}

export function isUnlocked(m: Mountain, summits: string[]): boolean {
  return !m.unlockAfter || summits.includes(mountain(m.unlockAfter).name);
}

/** Required gear you do not own yet. */
export function missingGear(m: Mountain, gear: ItemId[]): ItemId[] {
  return (m.needs ?? []).filter((id) => !gear.includes(id));
}

/**
 * Mountain-hut price: everything is carried up by bulldozer or on foot, so it costs
 * more the higher the hut (on Fuji, about 1.1× at the 6th Station and 3× at the 9th).
 */
export function hutPrice(basePrice: number, m: Mountain, hutM: number): number {
  return Math.round(basePrice * (1 + (hutM - m.startM) / 650));
}

/** A night in a hut, with dinner and breakfast: 30 coins at the trailhead, rising to 45 at the summit. */
export function nightPrice(m: Mountain, hutM: number): number {
  return Math.round(30 + (15 * (hutM - m.startM)) / (m.summitM - m.startM));
}

/** Trail altitude (m) at x. Cosine easing leaves a flat shelf at each waypoint. */
export function altAt(m: Mountain, x: number): number {
  const p = m.profile;
  if (x <= p[0][0]) return p[0][1];
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, m0] = p[i];
    const [x1, m1] = p[i + 1];
    if (x <= x1) {
      const t = (x - x0) / (x1 - x0);
      return m0 + (m1 - m0) * (1 - Math.cos(Math.PI * t)) * 0.5;
    }
  }
  return p[p.length - 1][1];
}
