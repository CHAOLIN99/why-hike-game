import Phaser from 'phaser';
import type { Land } from '../game/mountains';
import { PAL } from './palette';

/** A filled, outlined polygon. */
export function shape(g: Phaser.GameObjects.Graphics, pts: Phaser.Types.Math.Vector2Like[]): void {
  g.fillPoints(pts, true);
  g.strokePoints(pts, true);
}

/** One tree of the route's own forest. Origin at the base. */
export function drawTree(g: Phaser.GameObjects.Graphics, kind: Land['tree'], x: number, y: number, h: number, lean: number): void {
  g.lineStyle(2, PAL.steel, 1);
  g.fillStyle(PAL.sky, 0.95);
  const tx = x + lean;
  switch (kind) {
    case 'larch': // Japanese larch: a slim, open cone
      g.lineBetween(x, y, tx, y - h * 0.9);
      for (let i = 0; i < 3; i++) {
        const base = y - h * (0.2 + i * 0.25);
        const half = h * (0.2 - i * 0.05);
        g.fillTriangle(tx - half, base, tx + half, base, tx, base - h * 0.32);
      }
      break;
    case 'spruce': // Norway spruce: dense stacked tiers
      g.lineBetween(x, y, tx, y - h * 0.35);
      for (let i = 0; i < 3; i++) {
        const base = y - h * (0.25 + i * 0.22);
        const half = h * (0.32 - i * 0.07);
        g.fillTriangle(tx - half, base, tx + half, base, tx + lean * 0.4, base - h * 0.42);
      }
      break;
    case 'pine': // Arolla pine: a ragged, rounded crown
      g.lineBetween(x, y, tx, y - h * 0.7);
      g.fillEllipse(tx, y - h * 0.75, h * 0.42, h * 0.32);
      g.fillEllipse(tx - h * 0.14, y - h * 0.55, h * 0.36, h * 0.24);
      g.fillEllipse(tx + h * 0.15, y - h * 0.5, h * 0.3, h * 0.22);
      break;
    case 'rainforest': // tall trunks under a dense, billowing crown, hung with moss
      g.lineStyle(3, PAL.steel, 1);
      g.lineBetween(x, y, tx, y - h * 0.7);
      g.fillCircle(tx, y - h * 0.95, h * 0.26);
      g.fillCircle(tx - h * 0.2, y - h * 0.78, h * 0.2);
      g.fillCircle(tx + h * 0.2, y - h * 0.8, h * 0.21);
      g.lineStyle(1, PAL.steel, 0.8);
      for (const d of [-0.15, 0.05, 0.18]) g.lineBetween(tx + h * d, y - h * 0.62, tx + h * d, y - h * 0.5);
      break;
    case 'none':
  }
}

/** A plant of the zone between the treeline and bare ground. w is its rough width. */
export function drawPlant(g: Phaser.GameObjects.Graphics, kind: Land['plant'], x: number, y: number, w: number): void {
  g.fillStyle(PAL.sky, 0.9);
  g.lineStyle(1.5, PAL.steel, 1);
  switch (kind) {
    case 'dwarfLarch': // a low shrub, pressed flat by the wind
      g.fillEllipse(x - w * 0.2, y - w * 0.12, w * 0.8, w * 0.3);
      g.fillEllipse(x + w * 0.25, y - w * 0.18, w * 0.7, w * 0.4);
      break;
    case 'groundsel': // a giant groundsel: a thick stem forking into leaf rosettes; or a lobelia's tall spike
      if (w > 20) {
        const h = w * 2.2;
        g.lineStyle(5, PAL.steel, 1);
        g.lineBetween(x, y, x, y - h * 0.75);
        g.lineBetween(x, y - h * 0.6, x + w * 0.5, y - h);
        g.fillEllipse(x, y - h * 0.78, w * 0.8, w * 0.38);
        g.fillEllipse(x + w * 0.5, y - h * 1.02, w * 0.7, w * 0.34);
      } else {
        g.fillEllipse(x, y - w * 1.4, w * 0.5, w * 2.8);
      }
      break;
    case 'meadow': // a grass tuft with a flower or two
      for (const d of [-4, -1, 2, 5]) g.lineBetween(x, y, x + d * 1.4, y - 8 - Math.abs(d));
      g.fillStyle(PAL.card, 1);
      g.fillCircle(x - 6, y - 10, 2);
      if (w > 18) g.fillCircle(x + 7, y - 12, 2);
      break;
    case 'tussock': // spiky dry bunch grass
      for (let d = -5; d <= 5; d++) g.lineBetween(x, y, x + d * 1.6, y - 6 - (5 - Math.abs(d)) * 1.2);
      break;
    case 'none':
  }
}

/** Rock on bare ground: volcanic scoria, scree or glacier rubble. */
export function drawRock(g: Phaser.GameObjects.Graphics, kind: Land['rock'], x: number, y: number, s: number): void {
  if (kind === 'scoria') {
    g.fillStyle(PAL.deep, 0.45);
    g.fillEllipse(x, y, 4, 3);
    g.fillEllipse(x + 5, y + 2, 3, 2);
    g.fillEllipse(x - 4, y + 3, 3, 2);
    return;
  }
  const r = kind === 'moraine' ? s : s * 0.5;
  g.fillStyle(PAL.sky, 1);
  g.lineStyle(1.5, PAL.steel, 1);
  const pts = [{ x: x - r, y }, { x: x - r * 0.6, y: y - r * 0.7 }, { x: x + r * 0.2, y: y - r * 0.9 }, { x: x + r, y: y - r * 0.3 }, { x: x + r * 0.9, y }];
  shape(g, pts);
}

/** What stands on the snow: a crevasse, a serac, or a cluster of penitentes. */
export function drawIce(g: Phaser.GameObjects.Graphics, kind: Required<Land>['ice'], x: number, y: number, s: number): void {
  g.fillStyle(PAL.card, 1);
  g.lineStyle(1.5, PAL.steel, 1);
  if (kind === 'crevasses') {
    g.fillStyle(PAL.steel, 0.55);
    g.fillTriangle(x - s * 0.3, y, x + s * 0.3, y, x + 1, y + 13);
    return;
  }
  if (kind === 'seracs') {
    const pts = [{ x: x - s * 0.5, y: y + 4 }, { x: x - s * 0.45, y: y - s }, { x: x + s * 0.1, y: y - s * 1.2 }, { x: x + s * 0.5, y: y - s * 0.7 }, { x: x + s * 0.5, y: y + 4 }];
    shape(g, pts);
    return;
  }
  // Penitentes all lean the same way, towards the midday sun.
  for (let i = 0; i < 5; i++) {
    const bx = x + (i - 2) * s * 0.35;
    const h = s * (0.7 + ((i * 7) % 3) * 0.2);
    const pts = [{ x: bx - 3, y: y + 3 }, { x: bx + 3, y: y + 3 }, { x: bx + 4, y: y - h }];
    shape(g, pts);
  }
}

/** A flat-topped acacia on the far savanna. */
export function drawAcacia(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
  g.lineStyle(1.5, PAL.steel, 0.8);
  g.lineBetween(x, y, x, y - w * 0.5);
  g.fillStyle(PAL.steel, 0.5);
  g.fillEllipse(x, y - w * 0.55, w, w * 0.22);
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
