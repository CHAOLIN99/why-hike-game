import Phaser from 'phaser';
import type { Land } from '../game/mountains';
import type { Brush, Pt } from './paint';
import { mulberry32 } from './noise';
import { mix, PAL } from './palette';

/** A filled, outlined polygon. */
export function shape(g: Brush, pts: Pt[]): void {
  g.fillPoints(pts);
  g.strokePoints(pts, true);
}

/** A conifer's tier: a drooping skirt of needles with an uneven hem. */
function tier(g: Brush, x: number, base: number, half: number, h: number, tipX: number): void {
  const hem = Array.from({ length: 7 }, (_, i) => ({ x: x + half - (half * 2 * i) / 6, y: base + (i % 2 ? -h * 0.1 : h * 0.04) }));
  shape(g, [{ x: tipX, y: base - h }, { x: x + half * 0.45, y: base - h * 0.42 }, ...hem, { x: x - half * 0.45, y: base - h * 0.42 }]);
}

/** One tree of the route's own forest. Origin at the base. */
export function drawTree(g: Brush, kind: Land['tree'], x: number, y: number, h: number, lean: number): void {
  const tx = x + lean;
  // No two trees are mixed from quite the same green.
  const vary = mulberry32(Math.round(x))() * 0.45;
  const trunk = (top: number, w: number) => g.lineStyle(w + 1.4, PAL.deep, 0.8).lineBetween(x, y, tx, top).lineStyle(w, PAL.wood, 1).lineBetween(x, y, tx, top);
  const crown = (ox: number, oy: number, w: number, hh: number) => g.fillEllipse(tx + ox, y - oy, w, hh).strokeEllipse(tx + ox, y - oy, w, hh);
  switch (kind) {
    case 'larch': // Japanese larch: a slim, open cone, turning gold
      trunk(y - h * 0.9, 2);
      g.fillStyle(mix(PAL.leaf, PAL.ochre, vary + 0.25), 1).lineStyle(1, PAL.deep, 0.85);
      for (let i = 0; i < 4; i++) tier(g, tx, y - h * (0.18 + i * 0.19), h * (0.22 - i * 0.04), h * 0.3, tx);
      break;
    case 'spruce': // Norway spruce: dense stacked tiers
      trunk(y - h * 0.35, 3);
      g.fillStyle(mix(PAL.green, PAL.navy, vary), 1).lineStyle(1, PAL.deep, 0.9);
      for (let i = 0; i < 4; i++) tier(g, tx, y - h * (0.18 + i * 0.18), h * (0.32 - i * 0.06), h * 0.36, tx + lean * 0.4);
      break;
    case 'pine': // Arolla pine: a ragged, rounded crown
      trunk(y - h * 0.7, 3);
      g.fillStyle(mix(PAL.green, PAL.leaf, vary), 1).lineStyle(1, PAL.deep, 0.85);
      crown(h * 0.15, h * 0.5, h * 0.36, h * 0.24);
      crown(-h * 0.14, h * 0.56, h * 0.4, h * 0.27);
      crown(0, h * 0.77, h * 0.42, h * 0.36);
      break;
    case 'rainforest': // tall trunks under a dense, billowing crown, hung with moss
      trunk(y - h * 0.7, 4);
      g.fillStyle(mix(PAL.green, PAL.leaf, vary), 1).lineStyle(1, PAL.deep, 0.85);
      crown(h * 0.22, h * 0.8, h * 0.44, h * 0.4);
      crown(-h * 0.22, h * 0.78, h * 0.44, h * 0.38);
      crown(0, h * 0.97, h * 0.56, h * 0.46);
      g.lineStyle(1, PAL.green, 0.9);
      for (const d of [-0.26, -0.12, 0.08, 0.22]) g.lineBetween(tx + h * d, y - h * 0.62, tx + h * d, y - h * 0.48);
      break;
    case 'none':
  }
}

/** A plant of the zone between the treeline and bare ground. w is its rough width. */
export function drawPlant(g: Brush, kind: Land['plant'], x: number, y: number, w: number): void {
  g.fillStyle(PAL.leaf, 1);
  g.lineStyle(1.1, PAL.deep, 0.85);
  switch (kind) {
    case 'dwarfLarch': // a low shrub, pressed flat by the wind
      g.fillStyle(mix(PAL.ochre, PAL.leaf, 0.4), 1);
      g.fillEllipse(x + w * 0.25, y - w * 0.18, w * 0.7, w * 0.4).strokeEllipse(x + w * 0.25, y - w * 0.18, w * 0.7, w * 0.4);
      g.fillEllipse(x - w * 0.2, y - w * 0.12, w * 0.8, w * 0.3).strokeEllipse(x - w * 0.2, y - w * 0.12, w * 0.8, w * 0.3);
      break;
    case 'groundsel': // a giant groundsel: a thick stem forking into leaf rosettes; or a lobelia's tall spike
      if (w > 20) {
        const h = w * 2.2;
        g.lineStyle(5, PAL.wood, 1);
        g.lineBetween(x, y, x, y - h * 0.75);
        g.lineBetween(x, y - h * 0.6, x + w * 0.5, y - h);
        g.lineStyle(1.1, PAL.deep, 0.85);
        g.fillEllipse(x, y - h * 0.78, w * 0.8, w * 0.38).strokeEllipse(x, y - h * 0.78, w * 0.8, w * 0.38);
        g.fillEllipse(x + w * 0.5, y - h * 1.02, w * 0.7, w * 0.34).strokeEllipse(x + w * 0.5, y - h * 1.02, w * 0.7, w * 0.34);
      } else {
        g.fillEllipse(x, y - w * 1.4, w * 0.5, w * 2.8).strokeEllipse(x, y - w * 1.4, w * 0.5, w * 2.8);
      }
      break;
    case 'meadow': // a grass tuft with a flower or two
      g.lineStyle(1.4, PAL.green, 1);
      for (const d of [-4, -1, 2, 5]) g.lineBetween(x, y, x + d * 1.4, y - 8 - Math.abs(d));
      g.fillStyle(PAL.rust, 1);
      g.fillCircle(x - 6, y - 10, 2.2);
      if (w > 18) g.fillCircle(x + 7, y - 12, 2.2);
      break;
    case 'tussock': // spiky dry bunch grass
      g.lineStyle(1.4, PAL.ochre, 1);
      for (let d = -5; d <= 5; d++) g.lineBetween(x, y, x + d * 1.6, y - 6 - (5 - Math.abs(d)) * 1.2);
      break;
    case 'none':
  }
}

/** Rock on bare ground: volcanic scoria, scree or glacier rubble. */
export function drawRock(g: Brush, kind: Land['rock'], x: number, y: number, s: number): void {
  if (kind === 'scoria') {
    g.fillStyle(mix(PAL.rust, PAL.deep, 0.5), 0.8);
    g.fillEllipse(x, y, 4, 3);
    g.fillEllipse(x + 5, y + 2, 3, 2);
    g.fillEllipse(x - 4, y + 3, 3, 2);
    return;
  }
  const r = kind === 'moraine' ? s : s * 0.5;
  g.fillStyle(PAL.stone, 1);
  g.lineStyle(1.2, PAL.deep, 0.9);
  const pts = [{ x: x - r, y }, { x: x - r * 0.6, y: y - r * 0.7 }, { x: x + r * 0.2, y: y - r * 0.9 }, { x: x + r, y: y - r * 0.3 }, { x: x + r * 0.9, y }];
  shape(g, pts);
}

/** What stands on the snow: a crevasse, a serac, or a cluster of penitentes. */
export function drawIce(g: Brush, kind: Required<Land>['ice'], x: number, y: number, s: number): void {
  g.fillStyle(PAL.card, 1);
  g.lineStyle(1.2, PAL.navy, 0.8);
  if (kind === 'crevasses') {
    g.fillStyle(PAL.navy, 0.7);
    g.fillTriangle(x - s * 0.3, y, x + s * 0.3, y, x + 1, y + 13);
    return;
  }
  if (kind === 'seracs') {
    const pts = [{ x: x - s * 0.5, y: y + 4 }, { x: x - s * 0.45, y: y - s }, { x: x + s * 0.1, y: y - s * 1.2 }, { x: x + s * 0.5, y: y - s * 0.7 }, { x: x + s * 0.5, y: y + 4 }];
    shape(g, pts);
    // The face turned from the sun is blue ice.
    g.fillStyle(PAL.ice, 0.75).fillPoints([{ x: x + s * 0.1, y: y - s * 1.2 }, { x: x + s * 0.5, y: y - s * 0.7 }, { x: x + s * 0.5, y: y + 4 }, { x: x + s * 0.2, y: y + 4 }]);
    return;
  }
  // Penitentes all lean the same way, towards the midday sun.
  g.fillStyle(mix(PAL.ice, PAL.card, 0.45), 1);
  for (let i = 0; i < 5; i++) {
    const bx = x + (i - 2) * s * 0.35;
    const h = s * (0.7 + ((i * 7) % 3) * 0.2);
    const pts = [{ x: bx - 3, y: y + 3 }, { x: bx + 3, y: y + 3 }, { x: bx + 4, y: y - h }];
    shape(g, pts);
  }
}

/** A flat-topped acacia on the far savanna. */
export function drawAcacia(g: Brush, x: number, y: number, w: number): void {
  g.lineStyle(1.4, PAL.wood, 0.8).lineBetween(x, y, x, y - w * 0.5);
  g.fillStyle(PAL.leaf, 0.85).fillEllipse(x, y - w * 0.55, w, w * 0.24);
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
