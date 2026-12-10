// Small deterministic noise helpers used to generate art procedurally.

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Value noise in [0,1]. If periodX is given the noise tiles seamlessly every periodX units. */
export function valueNoise(x: number, y: number, seed: number, periodX = 0, periodY = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = smooth(x - xi);
  const fy = smooth(y - yi);
  const x0 = periodX ? mod(xi, periodX) : xi;
  const x1 = periodX ? mod(xi + 1, periodX) : xi + 1;
  const y0 = periodY ? mod(yi, periodY) : yi;
  const y1 = periodY ? mod(yi + 1, periodY) : yi + 1;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Fractal noise in roughly [0,1]. periodX (in base-frequency units) keeps it tileable. */
export function fbm(x: number, y: number, seed: number, octaves = 4, periodX = 0, periodY = 0): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + o * 101, periodX ? periodX * freq : 0, periodY ? periodY * freq : 0);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** Ridged fractal noise: sharp crests, good for mountain silhouettes. */
export function ridged(x: number, y: number, seed: number, octaves = 5, periodX = 0): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise(x * freq, y * freq, seed + o * 131, periodX ? periodX * freq : 0);
    const r = 1 - Math.abs(2 * n - 1);
    sum += amp * r * r;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, v: number) => smooth(clamp((v - e0) / (e1 - e0)));

export type RGB = [number, number, number];
export const hexToRgb = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export const mixRgb = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function shadeHex(hex: number, factor: number): number {
  const [r, g, b] = hexToRgb(hex);
  const f = (v: number) => Math.round(clamp(v * factor, 0, 255));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}
