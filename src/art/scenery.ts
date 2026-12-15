import Phaser from 'phaser';
import type { Land } from '../game/mountains';
import { drawAcacia } from './nature';
import { mulberry32 } from './noise';

/**
 * A soft, translucent ridge band in the backdrop.
 * It is drawn twice side by side, so shifting it by one period loops seamlessly.
 */
export interface Ridge {
  gfx: Phaser.GameObjects.Graphics;
  period: number;
  factor: number;
  baseY: number;
}

export function makeRidge(
  scene: Phaser.Scene,
  opts: { y: number; amp: number; period: number; alpha: number; color: number; factor: number; seed: number; viewW: number; shape: Land['backdrop'] },
): Ridge {
  const g = scene.add.graphics().setScrollFactor(0);
  const { period, amp, seed, shape } = opts;
  const f1 = (2 * Math.PI * (2 + (seed % 2))) / period;
  const f2 = (2 * Math.PI * (5 + (seed % 3))) / period;
  const f3 = (2 * Math.PI * 9) / period;
  const rolling = (x: number) => Math.abs(0.55 * Math.sin(x * f1 + seed) + 0.3 * Math.sin(x * f2 + seed * 2.1) + 0.15 * Math.sin(x * f3 + seed * 0.7));
  // Sharp skylines come from straight lines between random knots; the last knot repeats the first so the band loops.
  const rnd = mulberry32(seed);
  const knots: [number, number][] = [];
  for (let x = 0, i = 0; x < period; i++) {
    const high = shape === 'walls' ? (i % 4 === 3 ? 0.25 : 0.75 + rnd() * 0.2) : i % 2 ? 0.1 + rnd() * 0.3 : 0.5 + rnd() * 0.5;
    knots.push([x, high]);
    x += shape === 'walls' ? 60 + rnd() * 100 : 30 + rnd() * 50;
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
    // Flat-topped, like the layered ranges of the dry Andes.
    strata: (x) => Math.min(rolling(x) * 1.4, 0.75),
    domes: (x) => Math.pow(Math.abs(Math.sin(x * f1 * 0.5 + seed)), 0.6) * 0.85 + 0.15 * rolling(x),
  };
  const pts: Phaser.Types.Math.Vector2Like[] = [];
  const total = period * 2 + opts.viewW;
  for (let x = 0; x <= total; x += 4) pts.push({ x, y: -height[shape](x) * amp });
  g.fillStyle(opts.color, opts.alpha);
  g.fillPoints([...pts, { x: total, y: 900 }, { x: 0, y: 900 }], true);
  if (shape === 'strata') {
    // Layers of rock that follow the skyline, each band a shade deeper.
    for (const d of [16, 34, 56]) g.fillPoints([...pts.map((p) => ({ x: p.x, y: p.y + d })), { x: total, y: 900 }, { x: 0, y: 900 }], true);
  }
  if (shape === 'savanna') {
    for (let x = 40; x < period; x += 90 + rnd() * 140) {
      for (let c = x; c <= total; c += period) drawAcacia(g, c, -height.savanna(c) * amp + 4, 14 + rnd() * 10);
    }
  }
  g.y = opts.y;
  return { gfx: g, period, factor: opts.factor, baseY: opts.y };
}

/** lift: how far the camera has risen since the start, in px. */
export function updateRidge(r: Ridge, scrollX: number, lift: number): void {
  r.gfx.x = -((((scrollX * r.factor) % r.period) + r.period) % r.period);
  r.gfx.y = r.baseY + lift * r.factor;
}

/** A rounded pill cloud that drifts slowly on its own. */
export function makeCloud(scene: Phaser.Scene, x: number, y: number, w: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setScrollFactor(0);
  g.fillStyle(0xffffff, 0.7);
  g.fillRoundedRect(0, 0, w, 14, 7);
  g.fillRoundedRect(w * 0.2, -8, w * 0.45, 14, 7);
  g.setPosition(x, y);
  return g;
}
