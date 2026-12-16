import Phaser from 'phaser';
import type { Trait } from '../game/body';
import { PAL } from './palette';

export type Hat = 'beanie' | 'cap' | 'band' | 'none';

/** Four hikers: same simple stick figure, told apart by height, pack colour and hat. */
export interface HikerDef {
  name: string;
  trait: Trait;
  perk: string;
  drawback: string;
  /** Which of the palette's four pack colours this hiker uses (also tints the hat). */
  pack: 0 | 1 | 2 | 3;
  hat: Hat;
  /** Overall size multiplier. */
  scale: number;
}

export const HIKERS: HikerDef[] = [
  { name: 'Boulder', trait: 'warm', perk: 'Warm when wet · carries +20%', drawback: 'Slower · weaker jumps', pack: 0, hat: 'beanie', scale: 1.08 },
  { name: 'Zippy', trait: 'fast', perk: 'Faster · cheaper sprinting', drawback: 'Gets hungry 20% faster', pack: 1, hat: 'cap', scale: 1.0 },
  { name: 'Moss', trait: 'efficient', perk: 'Food & water last 20% longer', drawback: 'Overheats in the sun', pack: 2, hat: 'none', scale: 0.92 },
  { name: 'Patch', trait: 'medic', perk: 'First aid heals 50% more', drawback: '10 less stamina', pack: 3, hat: 'band', scale: 1.0 },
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

const LINE = 4.2;

/** A round-capped polyline. */
function stroke(g: Phaser.GameObjects.Graphics, pts: P[], w: number, color: number): void {
  g.lineStyle(w, color, 1);
  for (let i = 0; i < pts.length - 1; i++) g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
  g.fillStyle(color, 1);
  for (const p of pts) g.fillCircle(p.x, p.y, w / 2);
}

/** Draws the hiker with its feet at (0,0), facing right. Flip with scaleX = -1. */
export function drawHiker(g: Phaser.GameObjects.Graphics, def: HikerDef, pose: Pose): void {
  g.clear();
  const m = pose.move;
  const ink = PAL.deep;
  const bob = pose.airborne ? 0 : -Math.abs(Math.sin(pose.phase)) * 2 * m;
  const lean = 3 * m;

  const sit = pose.sitting ?? false;
  const hip: P = sit ? { x: -2, y: -8 } : { x: 0, y: -26 + bob };
  const neck: P = sit ? { x: -5, y: -28 } : { x: lean + 2, y: -46 + bob };
  const head: P = sit ? (pose.asleep ? { x: 1, y: -31 } : { x: -4, y: -36 }) : { x: lean + 4, y: -54 + bob };

  const leg = (k: number): P[] => {
    if (sit) return [hip, { x: k ? 6 : 9, y: k ? -17 : -19 }, { x: k ? 13 : 17, y: -2 }];
    if (pose.airborne) {
      const up = pose.vy < 0 ? 1 : 0.5;
      const foot = { x: hip.x + (k ? -6 : 8) * up, y: hip.y + 24 - 8 * up };
      return [hip, { x: hip.x + (k ? 2 : 10) * up + 2, y: hip.y + 12 }, foot];
    }
    const ph = pose.phase + k * Math.PI;
    const foot = { x: Math.sin(ph) * 11 * m, y: -Math.max(0, Math.cos(ph)) * 6 * m };
    const knee = { x: (hip.x + foot.x) / 2 + 3, y: (hip.y + foot.y) / 2 - 1 };
    return [hip, knee, foot];
  };
  const shoulder: P = { x: neck.x - 0.5, y: neck.y + 5 };
  const arm = (k: number): P[] => {
    if (sit) return [shoulder, { x: shoulder.x + 6, y: shoulder.y + 7 }, { x: k ? 6 : 9, y: k ? -16 : -18 }];
    if (pose.airborne) return [shoulder, { x: shoulder.x + (k ? -8 : 12), y: shoulder.y - 12 }];
    const ph = pose.phase + k * Math.PI;
    const hand = { x: shoulder.x + 7 - Math.sin(ph) * 9 * m, y: shoulder.y + 17 };
    return [shoulder, { x: (shoulder.x + hand.x) / 2 + 2, y: shoulder.y + 9 }, hand];
  };

  // Back limbs in the softer steel colour for a little depth.
  stroke(g, leg(1), LINE, PAL.steel);
  stroke(g, arm(1), LINE - 0.6, PAL.steel);

  // Backpack: worn, or set down on the ground beside the hiker when sitting.
  const pack = sit ? { x: -27, y: -20 } : { x: neck.x - 15, y: neck.y + 1 };
  g.fillStyle(PAL.packs[def.pack], 1);
  g.fillRoundedRect(pack.x, pack.y, 12, 20, 4);
  g.lineStyle(1.6, ink, 1);
  g.strokeRoundedRect(pack.x, pack.y, 12, 20, 4);

  stroke(g, [hip, neck], LINE + 0.6, ink);
  stroke(g, leg(0), LINE, ink);
  g.fillStyle(ink, 1);
  g.fillCircle(head.x, head.y, 7.2);
  if (pose.asleep) stroke(g, [{ x: 7, y: -48 }, { x: 13, y: -48 }, { x: 7, y: -42 }, { x: 13, y: -42 }], 1.4, ink);

  g.fillStyle(PAL.packs[def.pack], 1);
  g.lineStyle(1.6, ink, 1);
  switch (def.hat) {
    case 'beanie':
      g.fillRoundedRect(head.x - 7.5, head.y - 10, 15, 7, 3);
      g.strokeRoundedRect(head.x - 7.5, head.y - 10, 15, 7, 3);
      g.fillCircle(head.x, head.y - 11.5, 2.6);
      break;
    case 'cap':
      g.fillRoundedRect(head.x - 7, head.y - 9, 13, 5.5, 2.5);
      g.strokeRoundedRect(head.x - 7, head.y - 9, 13, 5.5, 2.5);
      g.fillRect(head.x + 4, head.y - 5, 8, 2.4);
      break;
    case 'band':
      g.fillRect(head.x - 7.5, head.y - 4.5, 15, 3.2);
      break;
    case 'none':
      break;
  }

  // Front arm and trekking pole.
  const a = arm(0);
  const hand = a[a.length - 1];
  g.lineStyle(2, PAL.steel, 1);
  if (sit) g.lineBetween(-12, -1, 30, -1); // pole laid on the ground
  else g.lineBetween(hand.x, hand.y - 4, hand.x + 6, pose.airborne ? hand.y + 22 : 0);
  stroke(g, a, LINE - 0.6, ink);
}
