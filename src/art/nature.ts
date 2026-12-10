import Phaser from 'phaser';
import { PAL } from './palette';

/** A flat conifer: a thin trunk and two or three stacked canopy triangles. Origin at the base. */
export function drawTree(g: Phaser.GameObjects.Graphics, x: number, y: number, h: number, lean: number, tiers: number): void {
  g.lineStyle(2, PAL.steel, 1);
  g.lineBetween(x, y, x + lean, y - h * 0.35);
  g.fillStyle(PAL.sky, 0.95);
  for (let i = 0; i < tiers; i++) {
    const base = y - h * (0.25 + i * 0.22);
    const half = h * (0.32 - i * 0.07);
    const top = base - h * 0.42;
    g.fillTriangle(x + lean - half, base, x + lean + half, base, x + lean * 1.4, top);
  }
}

/** A low, rounded shrub. */
export function drawShrub(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
  g.fillStyle(PAL.sky, 0.85);
  g.fillEllipse(x, y - w * 0.2, w, w * 0.55);
  g.fillEllipse(x + w * 0.3, y - w * 0.1, w * 0.6, w * 0.4);
}

/** A bird as a flat "m" stroke; flap runs -1..1. */
export function drawBird(g: Phaser.GameObjects.Graphics, x: number, y: number, flap: number): void {
  g.lineStyle(1.8, PAL.deep, 0.7);
  const tip = 4 * flap;
  g.lineBetween(x - 7, y + tip, x - 2, y - 1);
  g.lineBetween(x - 2, y - 1, x, y + 1);
  g.lineBetween(x, y + 1, x + 2, y - 1);
  g.lineBetween(x + 2, y - 1, x + 7, y + tip);
}
