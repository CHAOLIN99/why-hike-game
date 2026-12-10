import Phaser from 'phaser';

/**
 * A soft, translucent ridge band (like the drifting sea bands in the tide chart).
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
  opts: { y: number; amp: number; period: number; alpha: number; color: number; factor: number; seed: number; viewW: number },
): Ridge {
  const g = scene.add.graphics().setScrollFactor(0);
  const { period, amp, seed } = opts;
  const f1 = (2 * Math.PI * (2 + (seed % 2))) / period;
  const f2 = (2 * Math.PI * (5 + (seed % 3))) / period;
  const f3 = (2 * Math.PI * 9) / period;
  const pts: Phaser.Types.Math.Vector2Like[] = [];
  const total = period * 2 + opts.viewW;
  for (let x = 0; x <= total; x += 8) {
    const peak = 0.55 * Math.sin(x * f1 + seed) + 0.3 * Math.sin(x * f2 + seed * 2.1) + 0.15 * Math.sin(x * f3 + seed * 0.7);
    pts.push({ x, y: -Math.abs(peak) * amp });
  }
  pts.push({ x: total, y: 900 }, { x: 0, y: 900 });
  g.fillStyle(opts.color, opts.alpha);
  g.fillPoints(pts, true);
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
