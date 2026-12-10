/**
 * Mount Fuji, Yoshida Trail: from the 5th Station (2,305 m) to the crater rim (3,776 m).
 * The level is compressed: x in px along the trail, altitude in real metres.
 */
export const FUJI = {
  name: 'Mount Fuji',
  route: 'Yoshida Trail',
  startM: 2305,
  summitM: 3776,
  worldW: 20000,
  summitX: 19700,
  /** Vertical px per metre climbed. */
  pxPerM: 0.9,
  /** Larch and pine thin out just above the 5th Station; low shrubs reach a little higher. */
  treelineM: 2500,
  shrublineM: 2750,
  /** Climbers on Fuji greet each other; those coming down cheer on those going up. */
  greetings: { up: ['Konnichiwa!', 'Good morning!', 'Nice pace!'], down: ['Ganbatte!', 'Konnichiwa!', 'Enjoy the climb!'] },
  /** Coins for reaching the top; scaled by the share of the climb completed. */
  baseCoins: 120,
  profile: [
    [0, 2305],
    [2200, 2390],
    [7000, 2700],
    [12500, 3100],
    [17500, 3600],
    [19700, 3776],
    [20000, 3776],
  ] as [number, number][],
  stations: [
    { x: 2200, name: '6th Station', m: 2390 },
    { x: 7000, name: '7th Station', m: 2700 },
    { x: 12500, name: '8th Station', m: 3100 },
    { x: 17500, name: '9th Station', m: 3600 },
  ],
};

/**
 * Mountain-hut price: everything is carried up by bulldozer or on foot, so it costs
 * more the higher the hut (about 1.1× at the 6th Station, 3× at the 9th).
 */
export function hutPrice(basePrice: number, hutM: number): number {
  return Math.round(basePrice * (1 + (hutM - FUJI.startM) / 650));
}

/** Trail altitude (m) at x. Cosine easing leaves a flat shelf at each station. */
export function altAt(x: number): number {
  const p = FUJI.profile;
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
