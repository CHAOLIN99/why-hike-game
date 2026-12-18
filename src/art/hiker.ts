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

interface P {
  x: number;
  y: number;
}

const LIMB = 7;
const OUTLINE = 1.6;

/** A round-capped polyline. */
function stroke(g: Phaser.GameObjects.Graphics, pts: P[], w: number, color: number): void {
  g.lineStyle(w, color, 1);
  for (let i = 0; i < pts.length - 1; i++) g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
  g.fillStyle(color, 1);
  for (const p of pts) g.fillCircle(p.x, p.y, w / 2);
}

/** A furry limb: a thin ink edge around the fur colour, ending in a big foot or a hand. */
function limb(g: Phaser.GameObjects.Graphics, pts: P[], w: number, fur: number, foot: boolean): void {
  stroke(g, pts, w + OUTLINE * 2, PAL.deep);
  stroke(g, pts, w, fur);
  const end = pts[pts.length - 1];
  if (!foot) return;
  g.fillStyle(fur, 1).fillEllipse(end.x + 4, end.y - 2.5, 16, 7);
  g.lineStyle(OUTLINE, PAL.deep, 1).strokeEllipse(end.x + 4, end.y - 2.5, 16, 7);
}

/** A shaggy blob: an ellipse whose edge is ragged with tufts of fur, filled and inked. */
function shaggy(g: Phaser.GameObjects.Graphics, c: P, rx: number, ry: number, fur: number): void {
  const n = 26;
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = i % 2 ? 1.13 : 0.97;
    pts.push({ x: c.x + Math.cos(a) * rx * r, y: c.y + Math.sin(a) * ry * r });
  }
  g.fillStyle(fur, 1).fillPoints(pts, true);
  g.lineStyle(OUTLINE, PAL.deep, 1).strokePoints(pts, true, true);
}

/** Short curved strokes of fur, a few here and there, in the darker shade. */
function tufts(g: Phaser.GameObjects.Graphics, c: P, spots: [number, number][], shade: number): void {
  g.lineStyle(1.3, shade, 1);
  for (const [dx, dy] of spots) {
    g.beginPath();
    g.moveTo(c.x + dx - 1.5, c.y + dy - 2);
    g.lineTo(c.x + dx, c.y + dy + 1.5);
    g.lineTo(c.x + dx + 1.5, c.y + dy - 2);
    g.strokePath();
  }
}

/** Draws the hiker with its feet at (0,0), facing right. Flip with scaleX = -1. */
export function drawHiker(g: Phaser.GameObjects.Graphics, def: HikerDef, pose: Pose): void {
  g.clear();
  const m = pose.move;
  const ink = PAL.deep;
  const fur = PAL.fur[def.fur];
  const shade = Phaser.Display.Color.ObjectToColor(Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(fur), Phaser.Display.Color.ValueToColor(ink), 100, 35)).color;
  const bob = pose.airborne ? 0 : -Math.abs(Math.sin(pose.phase)) * 2 * m;
  const lean = 3 * m;

  const sit = pose.sitting ?? false;
  const hip: P = sit ? { x: -2, y: -9 } : { x: 0, y: -24 + bob };
  const neck: P = sit ? { x: -4, y: -30 } : { x: lean + 1, y: -45 + bob };
  // No neck to speak of: the head sits low on the shoulders.
  const head: P = sit ? (pose.asleep ? { x: 1, y: -30 } : { x: -2, y: -35 }) : { x: lean + 3, y: -48 + bob };

  const leg = (k: number): P[] => {
    if (sit) return [hip, { x: k ? 6 : 9, y: k ? -17 : -19 }, { x: k ? 13 : 17, y: -2 }];
    if (pose.airborne) {
      const up = pose.vy < 0 ? 1 : 0.5;
      const foot = { x: hip.x + (k ? -6 : 8) * up, y: hip.y + 22 - 8 * up };
      return [hip, { x: hip.x + (k ? 2 : 10) * up + 2, y: hip.y + 11 }, foot];
    }
    const ph = pose.phase + k * Math.PI;
    const foot = { x: Math.sin(ph) * 11 * m, y: -Math.max(0, Math.cos(ph)) * 6 * m };
    const knee = { x: (hip.x + foot.x) / 2 + 3, y: (hip.y + foot.y) / 2 - 1 };
    return [hip, knee, foot];
  };
  const shoulder: P = { x: neck.x, y: neck.y + 4 };
  // Long arms that swing down past the hips.
  const arm = (k: number): P[] => {
    if (sit) return [shoulder, { x: shoulder.x + 7, y: shoulder.y + 8 }, { x: k ? 7 : 10, y: k ? -15 : -17 }];
    if (pose.airborne) return [shoulder, { x: shoulder.x + (k ? -10 : 14), y: shoulder.y - (k ? 12 : 3) }];
    const ph = pose.phase + k * Math.PI;
    const hand = { x: shoulder.x + 6 - Math.sin(ph) * 10 * m, y: shoulder.y + 21 };
    return [shoulder, { x: (shoulder.x + hand.x) / 2 + 3, y: shoulder.y + 11 }, hand];
  };

  // Back limbs in the darker shade for a little depth.
  limb(g, leg(1), LIMB, shade, true);
  limb(g, arm(1), LIMB - 1, shade, false);

  // Backpack: worn, or set down on the ground beside the hiker when sitting.
  const pack = sit ? { x: -30, y: -20 } : { x: neck.x - 21, y: neck.y + 3 };
  g.fillStyle(PAL.card, 1).fillRoundedRect(pack.x, pack.y, 12, 19, 4);
  g.lineStyle(OUTLINE, ink, 1).strokeRoundedRect(pack.x, pack.y, 12, 19, 4);

  // A round shaggy body from hips to shoulders.
  const body: P = { x: (hip.x + neck.x) / 2, y: (hip.y + neck.y) / 2 };
  // A barrel chest: broad at the shoulders, the head sunk into them.
  body.y -= 2;
  shaggy(g, body, 14, Math.abs(hip.y - neck.y) / 2 + 8, fur);
  tufts(g, body, [[-6, -6], [2, -8], [5, -1], [-3, 2], [-6, 8], [4, 8]], shade);

  limb(g, leg(0), LIMB, fur, true);

  // Head: fur all round, a pale face, dot eyes, a small smile and a tuft on top.
  shaggy(g, head, 10, 9.5, fur);
  stroke(g, [{ x: head.x - 2, y: head.y - 10 }, { x: head.x, y: head.y - 14 }], 1.6, ink);
  stroke(g, [{ x: head.x + 1, y: head.y - 10 }, { x: head.x + 4, y: head.y - 13 }], 1.6, ink);
  const face: P = { x: head.x + 2.5, y: head.y + 1 };
  g.fillStyle(PAL.card, 1).fillEllipse(face.x, face.y, 12, 10.5);
  g.fillStyle(ink, 1);
  if (pose.asleep) {
    stroke(g, [{ x: face.x - 3, y: face.y - 1 }, { x: face.x - 1, y: face.y - 1 }], 1.2, ink);
    stroke(g, [{ x: face.x + 2, y: face.y - 1 }, { x: face.x + 4, y: face.y - 1 }], 1.2, ink);
    stroke(g, [{ x: 9, y: -50 }, { x: 15, y: -50 }, { x: 9, y: -44 }, { x: 15, y: -44 }], 1.4, ink);
  } else {
    g.fillCircle(face.x - 2, face.y - 1.5, 1.3);
    g.fillCircle(face.x + 3, face.y - 1.5, 1.3);
    g.lineStyle(1.1, ink, 1);
    g.beginPath();
    g.arc(face.x + 0.5, face.y + 1.5, 2.2, 0.3, Math.PI - 0.3);
    g.strokePath();
  }

  // Front arm and trekking pole.
  const a = arm(0);
  const hand = a[a.length - 1];
  g.lineStyle(2, PAL.steel, 1);
  if (sit) g.lineBetween(-12, -1, 30, -1); // pole laid on the ground
  else g.lineBetween(hand.x, hand.y - 4, hand.x + 6, pose.airborne ? hand.y + 22 : 0);
  limb(g, a, LIMB - 1, fur, false);
}
