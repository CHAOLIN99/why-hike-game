import Phaser from 'phaser';
import type { Land } from '../game/mountains';
import { drawAcacia } from './nature';
import { mulberry32 } from './noise';
import { stamp, type Brush, type Pt } from './paint';
import { css, mix, PAL } from './palette';

/**
 * A painted range in the backdrop, one period wide. Copies stand side by side, so
 * shifting them by one period loops seamlessly.
 */
export interface Ridge {
  gfx: Phaser.GameObjects.Container;
  period: number;
  factor: number;
  baseY: number;
}

/** How far a range's paint reaches below its base line. */
const DEPTH = 320;

/** Each skyline's own paint. */
const TINT: Record<Land['backdrop'], number> = {
  foothills: mix(PAL.green, PAL.ice, 0.45),
  savanna: PAL.ochre,
  needles: PAL.stone,
  walls: PAL.stone,
  strata: mix(PAL.ochre, PAL.rust, 0.35),
  domes: PAL.ice,
};

export function makeRidge(
  scene: Phaser.Scene,
  opts: { y: number; amp: number; period: number; near: boolean; factor: number; seed: number; viewW: number; shape: Land['backdrop']; snow: boolean },
): Ridge {
  const { period, amp, seed, shape } = opts;
  const f1 = (2 * Math.PI * (2 + (seed % 2))) / period;
  const f2 = (2 * Math.PI * (5 + (seed % 3))) / period;
  const f3 = (2 * Math.PI * 9) / period;
  const rolling = (x: number) => Math.abs(0.55 * Math.sin(x * f1 + seed) + 0.3 * Math.sin(x * f2 + seed * 2.1) + 0.15 * Math.sin(x * f3 + seed * 0.7));
  // Sharp skylines come from straight lines between random knots; the last knot repeats the first so the band loops.
  const rnd = mulberry32(seed);
  const knots: [number, number][] = [];
  // Each shape is a repeating step of knots: needles alternate peak and col; walls are long crests
  // with the odd deep notch; strata are mesas, a steep rise, a flat top and a steep fall.
  const steps: Record<string, () => [number, number][]> = {
    needles: () => [[0.5 + rnd() * 0.5, 30 + rnd() * 50], [0.1 + rnd() * 0.3, 30 + rnd() * 50]],
    walls: () => [[0.65 + rnd() * 0.3, 40 + rnd() * 60], [0.55 + rnd() * 0.3, 40 + rnd() * 60], [0.7 + rnd() * 0.25, 40 + rnd() * 60], [0.3, 40 + rnd() * 60]],
    strata: () => {
      const top = 0.45 + rnd() * 0.35;
      return [[0.12 + rnd() * 0.15, 22 + rnd() * 18], [top, 60 + rnd() * 120], [top - 0.04, 22 + rnd() * 18]];
    },
  };
  for (let x = 0; x < period; ) {
    for (const [h, dx] of (steps[shape] ?? steps.needles)()) {
      if (x >= period) break;
      knots.push([x, h]);
      x += dx;
    }
  }
  knots.push([period, knots[0][1]]);
  const sharp = (x: number) => {
    const px = x % period;
    const k = knots.findIndex(([kx]) => kx > px);
    const [x0, h0] = knots[k - 1];
    const [x1, h1] = knots[k];
    return h0 + ((h1 - h0) * (px - x0)) / (x1 - x0);
  };
  const height: Record<Land['backdrop'], (x: number) => number> = {
    foothills: rolling,
    savanna: (x) => rolling(x) * 0.25,
    needles: sharp,
    walls: sharp,
    strata: sharp,
    domes: (x) => Math.pow(Math.abs(Math.sin(x * f1 * 0.5 + seed)), 0.6) * 0.85 + 0.15 * rolling(x),
  };
  const paintBand = (g: Brush): void => {
    const pts: Pt[] = [];
    for (let x = -8; x <= period + 8; x += 4) pts.push({ x, y: -height[shape]((x + period) % period) * amp });
    const body = [...pts, { x: period + 8, y: DEPTH }, { x: -8, y: DEPTH }];
    const paint = opts.snow ? PAL.card : TINT[opts.near && shape === 'savanna' ? 'foothills' : shape];
    // Far ranges are paler: more cold air lies in between.
    const tint = opts.snow ? paint : mix(paint, PAL.bg, opts.near ? 0.3 : 0.55);
    const wash = g.ctx.createLinearGradient(0, -amp, 0, amp * 1.6);
    wash.addColorStop(0, css(tint));
    wash.addColorStop(1, css(mix(tint, opts.snow ? PAL.sky : PAL.bg, 0.75)));
    // A solid layer: what stands behind a range is hidden, not seen through it.
    g.fillStyle(wash).fillPoints(body);
    g.within(body, () => {
      const at = Array.from({ length: 60 }, () => ({ x: rnd() * (period - 90), y: 0 }));
      for (const p of at) p.y = -height[shape](p.x) * amp + 6 + rnd() * amp * 0.7;
      for (const [i, p] of at.entries()) {
        const fall = shape === 'strata' || shape === 'savanna' ? 3 : 24;
        g.streaks([p], 40 + rnd() * 40, fall, i % 3 ? PAL.card : PAL.ice, opts.snow ? 0.7 : 0.4);
      }
    });
    if (shape === 'strata') {
      // Rock layers run level through each mesa.
      g.within(body, () => {
        for (const level of [0.18, 0.32, 0.46]) g.lineStyle(5, PAL.rust, 0.28).lineBetween(-8, -level * amp, period + 8, -level * amp);
      });
    }
    g.lineStyle(opts.near ? 1.5 : 1.1, PAL.deep, opts.near ? 0.6 : 0.4).strokePoints(pts);
    if (shape === 'savanna') for (let x = 60; x < period - 40; x += 90 + rnd() * 140) drawAcacia(g, x, -height.savanna(x) * amp + 4, 14 + rnd() * 10);
  };
  const key = `ridge-${shape}-${seed}-${opts.snow}`;
  const box = { x: 0, y: -amp - 12, w: period, h: amp + 12 + DEPTH };
  const gfx = scene.add.container(0, opts.y).setScrollFactor(0);
  for (let x = 0; x < opts.viewW + period; x += period) gfx.add(stamp(scene, key, box, paintBand).setX(x));
  return { gfx, period, factor: opts.factor, baseY: opts.y };
}

/** lift: how far the camera has risen since the start, in px. */
export function updateRidge(r: Ridge, scrollX: number, lift: number): void {
  r.gfx.x = -((((scrollX * r.factor) % r.period) + r.period) % r.period);
  r.gfx.y = r.baseY + lift * r.factor;
}

/** A cloud: a few soft blooms of white, with the faintest blue underneath. */
export const makeCloud = (scene: Phaser.Scene, x: number, y: number, w: number): Phaser.GameObjects.Image =>
  stamp(scene, `cloud-${w}`, { x: -w * 0.3, y: -40, w: w * 1.6, h: 80 }, (b) => {
    b.bloom(w * 0.5, 12, w * 0.7, 16, PAL.ice, 0.5);
    for (const [dx, dy, r] of [[0.15, 4, 0.36], [0.45, -6, 0.46], [0.78, 3, 0.4]]) b.bloom(w * dx, dy, w * r, 24, PAL.card, 1);
  }).setPosition(x, y).setScrollFactor(0);

/** The sky every screen is painted on: cold blue at the top, thinning to bare paper. */
export function makeSky(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const { width, height } = scene.scale;
  return stamp(scene, `sky-${width}`, { x: 0, y: 0, w: width, h: height }, (b) => {
    const g = b.ctx.createLinearGradient(0, 0, width * 0.25, height);
    g.addColorStop(0, css(PAL.sky));
    g.addColorStop(0.5, css(PAL.bg));
    g.addColorStop(1, css(mix(PAL.bg, PAL.card, 0.6)));
    b.grain = 0.35;
    b.fillStyle(g).fillRect(0, 0, width, height);
    const rnd = mulberry32(17);
    for (let i = 0; i < 16; i++) b.bloom(rnd() * width, rnd() * height * 0.6, 140 + rnd() * 220, 40 + rnd() * 60, i % 3 ? PAL.card : PAL.sky, 0.35);
  }).setScrollFactor(0);
}

export const makeSun = (scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Image =>
  stamp(scene, 'sun', { x: -110, y: -110, w: 220, h: 220 }, (b) => {
    b.bloom(0, 0, 108, 108, PAL.sun, 0.8);
    b.fillStyle(mix(PAL.sun, PAL.card, 0.4), 1).fillCircle(0, 0, 34).lineStyle(1, PAL.ochre, 0.5).strokeCircle(0, 0, 34);
  }).setPosition(x, y).setScrollFactor(0);
