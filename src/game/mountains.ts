/**
 * Playable mountains. Each level is a compressed side view of a real route: x in px
 * along the trail, altitude in real metres. Facts shared with the artwork (country,
 * silhouette) live in PEAKS (src/art/peaks.ts); `peak` is the index into it.
 */

export type MountainId = 'fuji';

export interface Stop {
  x: number;
  name: string;
  m: number;
}

export interface Mountain {
  id: MountainId;
  name: string;
  route: string;
  /** Where the route starts, for base camp ("Yoshida Trail 5th Station"). */
  startName: string;
  startM: number;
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
  /** What passing hikers say, to someone climbing and to someone descending. */
  greetings: { up: string[]; down: string[] };
  /** [x, metres] waypoints; altitude eases between them. */
  profile: [number, number][];
  /** Mountain huts along the route. */
  stops: Stop[];
  peak: number;
  /** Must be summited before this one opens. */
  unlockAfter?: MountainId;
}

/** Mount Fuji, Yoshida Trail: from the 5th Station (2,305 m) to the crater rim (3,776 m). */
const FUJI: Mountain = {
  id: 'fuji',
  name: 'Mount Fuji',
  route: 'Yoshida Trail',
  startName: 'Yoshida Trail 5th Station',
  startM: 2305,
  summitM: 3776,
  worldW: 20000,
  summitX: 19700,
  pxPerM: 0.9,
  baseCoins: 120,
  summitBonus: 80,
  // Larch and pine thin out just above the 5th Station; low shrubs reach a little higher.
  treelineM: 2500,
  shrublineM: 2750,
  // Climbers on Fuji greet each other; those coming down cheer on those going up.
  greetings: { up: ['Konnichiwa!', 'Good morning!', 'Nice pace!'], down: ['Ganbatte!', 'Konnichiwa!', 'Enjoy the climb!'] },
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
    { x: 2200, name: '6th Station', m: 2390 },
    { x: 7000, name: '7th Station', m: 2700 },
    { x: 12500, name: '8th Station', m: 3100 },
    { x: 17500, name: '9th Station', m: 3600 },
  ],
  peak: 0,
};

export const MOUNTAINS: Mountain[] = [FUJI];

export function mountain(id: MountainId): Mountain {
  return MOUNTAINS.find((m) => m.id === id) ?? FUJI;
}

export function isUnlocked(m: Mountain, summits: string[]): boolean {
  return !m.unlockAfter || summits.includes(mountain(m.unlockAfter).name);
}

/**
 * Mountain-hut price: everything is carried up by bulldozer or on foot, so it costs
 * more the higher the hut (on Fuji, about 1.1× at the 6th Station and 3× at the 9th).
 */
export function hutPrice(basePrice: number, m: Mountain, hutM: number): number {
  return Math.round(basePrice * (1 + (hutM - m.startM) / 650));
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
