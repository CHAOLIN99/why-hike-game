import Phaser from 'phaser';
import type { Trait } from '../game/body';
import { PAL } from './palette';

/** Four shaggy, big-footed hikers, told apart by fur colour and size. */
export interface HikerDef {
  name: string;
  trait: Trait;
  perk: string;
  drawback: string;
  /** Which of the palette's four fur colours this hiker wears. */
  fur: 0 | 1 | 2 | 3;
  /** Overall size multiplier. */
  scale: number;
}

export const HIKERS: HikerDef[] = [
  { name: 'Boulder', trait: 'warm', perk: 'Warm when wet · carries +20%', drawback: 'Slower · weaker jumps', fur: 3, scale: 1.08 },
  { name: 'Zippy', trait: 'fast', perk: 'Faster · cheaper sprinting', drawback: 'Gets hungry 20% faster', fur: 0, scale: 1.0 },
  { name: 'Moss', trait: 'efficient', perk: 'Food & water last 20% longer', drawback: 'Overheats in the sun', fur: 1, scale: 0.92 },
  { name: 'Patch', trait: 'medic', perk: 'First aid heals 50% more', drawback: '10 less stamina', fur: 2, scale: 1.0 },
];

export interface Pose {
  /** Walk-cycle phase in radians. */
  phase: number;
  /** 0 = standing, 1 = full stride. */
  move: number;
  airborne: boolean;
  vy: number;
  /** Resting: sitting on the ground with knees up and the pack set down. */
  sitting?: boolean;
  /** Asleep where sitting: head down on the chest, with a small "z". */
  asleep?: boolean;
}

export const STANDING: Pose = { phase: 0, move: 0, airborne: false, vy: 0 };

interface P {
  x: number;
  y: number;
}

const OUTLINE = 1.6;

/** Round tufts around an ellipse's edge, of slightly uneven sizes, so the outline is fluffy and soft. */
function tufts(b: { c: P; rx: number; ry: number }): { x: number; y: number; r: number }[] {
  const n = Math.max(5, Math.round((Math.PI * (b.rx + b.ry)) / 5));
  const base = Math.min(5, Math.max(2.6, Math.min(b.rx, b.ry) * 0.45));
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push({ x: b.c.x + Math.cos(a) * b.rx * 0.92, y: b.c.y + Math.sin(a) * b.ry * 0.92, r: base * (0.85 + 0.08 * ((i * 7) % 5)) });
  }
  return out;
}

/** Fluffy shapes drawn as one silhouette: every ink edge first, then every fill, so they merge without seams. */
function fluff(g: Phaser.GameObjects.Graphics, blobs: { c: P; rx: number; ry: number }[], fur: number, edge = true): void {
  for (const [color, grow] of [[PAL.deep, OUTLINE], [fur, 0]]) {
    g.fillStyle(color, 1);
    for (const b of blobs) {
      // A round puff as one arc: an ellipse becomes a 32-point polygon, far more to draw each frame.
      if (b.rx === b.ry) g.fillCircle(b.c.x, b.c.y, b.rx + grow);
      else g.fillEllipse(b.c.x, b.c.y, (b.rx + grow) * 2, (b.ry + grow) * 2);
      if (edge) for (const t of tufts(b)) g.fillCircle(t.x, t.y, t.r + grow);
    }
  }
}

/** Puffs of fur strung along a limb, of uneven sizes, so it reads fluffy without a tuft ring on each (that many shapes is slow to draw every frame). */
function along(pts: P[], r: number): { c: P; rx: number; ry: number }[] {
  const out: { c: P; rx: number; ry: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 4));
    for (let k = 0; k <= steps; k++) {
      const rr = r * (1 + 0.18 * (((i * 3 + k) * 7) % 3 - 1));
      out.push({ c: { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps }, rx: rr, ry: rr });
    }
  }
  return out;
}

/** A shaggy leg ending in a big bare foot, or an arm ending in a pale hand. */
function limb(g: Phaser.GameObjects.Graphics, pts: P[], r: number, fur: number, foot: boolean): void {
  const end = pts[pts.length - 1];
  // A leg's fur stops at the ankle, so nothing pokes below the sole (through a floor or under a hut's counter).
  fluff(g, along(foot ? [...pts.slice(0, -1), { x: end.x, y: end.y - r }] : pts, r), fur, false);
  g.fillStyle(PAL.card, 1).lineStyle(OUTLINE, PAL.deep, 1);
  if (foot) {
    g.fillEllipse(end.x + 4, end.y - 4, 16, 6.5).strokeEllipse(end.x + 4, end.y - 4, 16, 6.5);
  } else {
    g.fillCircle(end.x + 1, end.y + 1, 3).strokeCircle(end.x + 1, end.y + 1, 3);
  }
}

/** A few short strokes of fur in the darker shade. */
function marks(g: Phaser.GameObjects.Graphics, c: P, spots: [number, number][], shade: number): void {
  g.lineStyle(1.3, shade, 1);
  for (const [dx, dy] of spots) {
    g.beginPath();
    g.moveTo(c.x + dx - 1.8, c.y + dy - 2);
    g.lineTo(c.x + dx, c.y + dy + 1.8);
    g.lineTo(c.x + dx + 1.8, c.y + dy - 2);
    g.strokePath();
  }
}

/** Draws the hiker with its feet at (0,0), facing right. Flip with scaleX = -1. */
export function drawHiker(g: Phaser.GameObjects.Graphics, def: Pick<HikerDef, 'fur'>, pose: Pose): void {
  g.clear();
  const m = pose.move;
  const ink = PAL.deep;
  const fur = PAL.fur[def.fur];
  const C = Phaser.Display.Color;
  const shade = C.ObjectToColor(C.Interpolate.ColorWithColor(C.ValueToColor(fur), C.ValueToColor(ink), 100, 35)).color;
  const bob = pose.airborne ? 0 : -Math.abs(Math.sin(pose.phase)) * 2 * m;
  const lean = 3 * m;

  const sit = pose.sitting ?? false;
  // Short legs and a hunch: the shoulders sit forward of the hips, ape-fashion.
  const hip: P = sit ? { x: -2, y: -9 } : { x: 0, y: -20 + bob };
  const neck: P = sit ? { x: -2, y: -29 } : { x: lean + 5, y: -42 + bob };
  const head: P = sit ? (pose.asleep ? { x: 3, y: -28 } : { x: 2, y: -35 }) : { x: lean + 10, y: -45 + bob };

  const leg = (k: number): P[] => {
    if (sit) return [hip, { x: k ? 6 : 9, y: k ? -16 : -18 }, { x: k ? 13 : 17, y: -2 }];
    if (pose.airborne) {
      const up = pose.vy < 0 ? 1 : 0.5;
      const foot = { x: hip.x + (k ? -6 : 8) * up, y: hip.y + 18 - 7 * up };
      return [hip, { x: hip.x + (k ? 2 : 10) * up + 2, y: hip.y + 9 }, foot];
    }
    const ph = pose.phase + k * Math.PI;
    const foot = { x: Math.sin(ph) * 10 * m, y: -Math.max(0, Math.cos(ph)) * 5 * m };
    const knee = { x: (hip.x + foot.x) / 2 + 3, y: (hip.y + foot.y) / 2 - 1 };
    return [hip, knee, foot];
  };
  const shoulder: P = { x: neck.x, y: neck.y + 4 };
  // Long arms: the hands hang down by the knees.
  const arm = (k: number): P[] => {
    if (sit) return [shoulder, { x: shoulder.x + 8, y: shoulder.y + 8 }, { x: k ? 8 : 11, y: k ? -14 : -16 }];
    if (pose.airborne) return [shoulder, { x: shoulder.x + (k ? -10 : 15), y: shoulder.y - (k ? 13 : 2) }];
    const ph = pose.phase + k * Math.PI;
    const hand = { x: shoulder.x + 5 - Math.sin(ph) * 10 * m, y: shoulder.y + 27 };
    return [shoulder, { x: (shoulder.x + hand.x) / 2 + 4, y: shoulder.y + 13 }, hand];
  };

  // Back limbs in the darker shade for a little depth.
  limb(g, leg(1), 5.6, shade, true);
  limb(g, arm(1), 4.6, shade, false);

  // Backpack: worn, or set down on the ground beside the hiker when sitting.
  const pack = sit ? { x: -36, y: -20 } : { x: hip.x - 25, y: neck.y + 2 };
  g.fillStyle(PAL.card, 1).fillRoundedRect(pack.x, pack.y, 12, 19, 4);
  g.lineStyle(OUTLINE, ink, 1).strokeRoundedRect(pack.x, pack.y, 12, 19, 4);

  // A chubby, round body with a belly pushed forward, broad shoulders, and a big round head low in front of them.
  const body: P = { x: (hip.x + neck.x) / 2, y: (hip.y + neck.y) / 2 - 1 };
  const bh = Math.abs(hip.y - neck.y) / 2 + 9;
  const belly = { c: { x: body.x + 4, y: body.y + 4 }, rx: 13, ry: 13 };
  fluff(g, [{ c: body, rx: 17, ry: bh }, belly, { c: { x: neck.x - 1, y: neck.y + 3 }, rx: 14, ry: 10 }, { c: head, rx: 11.5, ry: 11.5 }], fur);
  marks(g, body, [[-6, -4], [2, -7], [5, 1], [-3, 4], [-7, 10], [3, 10]], shade);

  limb(g, leg(0), 6, fur, true);

  // An ape's face: a small ear behind, a brow, a heart-shaped mask with a muzzle pushed forward.
  g.fillStyle(PAL.card, 1).lineStyle(OUTLINE, ink, 1);
  g.fillCircle(head.x - 7, head.y - 1, 3.2).strokeCircle(head.x - 7, head.y - 1, 3.2);
  const face: P = { x: head.x + 4, y: head.y + 1 };
  g.fillEllipse(face.x, face.y - 1.5, 13, 9);
  g.fillEllipse(face.x + 3, face.y + 3, 11, 8);
  stroke(g, [{ x: face.x - 4.5, y: face.y - 4.2 }, { x: face.x + 4.5, y: face.y - 4.2 }], 1.6, ink);
  g.fillStyle(ink, 1);
  if (pose.asleep) {
    stroke(g, [{ x: face.x - 3, y: face.y - 1.5 }, { x: face.x - 0.5, y: face.y - 1.5 }], 1.2, ink);
    stroke(g, [{ x: face.x + 1.5, y: face.y - 1.5 }, { x: face.x + 4, y: face.y - 1.5 }], 1.2, ink);
    stroke(g, [{ x: 10, y: -46 }, { x: 16, y: -46 }, { x: 10, y: -40 }, { x: 16, y: -40 }], 1.4, ink);
  } else {
    g.fillCircle(face.x - 1.8, face.y - 1.6, 1.2);
    g.fillCircle(face.x + 2.6, face.y - 1.6, 1.2);
    g.fillCircle(face.x + 4.4, face.y + 1.6, 0.6);
    g.fillCircle(face.x + 5.8, face.y + 1.6, 0.6);
  }
  g.lineStyle(1.1, ink, 1);
  g.beginPath();
  g.arc(face.x + 3.2, face.y + 3, 2.2, 0.3, Math.PI - 0.3);
  g.strokePath();

  // Front arm and trekking pole.
  const a = arm(0);
  const hand = a[a.length - 1];
  g.lineStyle(2, PAL.steel, 1);
  if (sit) g.lineBetween(-12, -1, 30, -1); // pole laid on the ground
  else g.lineBetween(hand.x, hand.y - 4, hand.x + 6, pose.airborne ? hand.y + 22 : 0);
  limb(g, a, 4.8, fur, false);
}

/** A round-capped polyline. */
function stroke(g: Phaser.GameObjects.Graphics, pts: P[], w: number, color: number): void {
  g.lineStyle(w, color, 1);
  for (let i = 0; i < pts.length - 1; i++) g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
  g.fillStyle(color, 1);
  for (const p of pts) g.fillCircle(p.x, p.y, w / 2);
}
