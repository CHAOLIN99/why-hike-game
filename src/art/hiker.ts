import Phaser from 'phaser';
import type { Trait } from '../game/body';
import { bake, Brush, show, type Pt } from './paint';
import { css, mix, PAL } from './palette';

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

/** Always painted this finely: the hiker is what the eye rests on. */
const HIKER_RES = 4;
const BOX = { x: -48, y: -78, w: 100, h: 88 };
/** Drawings in one walk cycle (two steps). At a walking pace that is about 8 a second, the unhurried rhythm of animation shot "on threes". */
const WALK_DRAWINGS = 8;

interface Blob {
  c: Pt;
  rx: number;
  ry: number;
}

/** A round of the body, its edge broken by short hairs that hang down and back. */
function furry(ctx: CanvasRenderingContext2D, blobs: Blob[], hair: number): void {
  for (const { c, rx, ry } of blobs) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!hair) continue;
    const n = Math.round((rx + ry) * 1.5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [nx, ny] = [Math.cos(a), Math.sin(a)];
      const len = hair * (0.6 + 0.2 * ((i * 7) % 5));
      const root = { x: c.x + nx * (rx - 2), y: c.y + ny * (ry - 2) };
      // Never below the soles: the ground is there.
      const tip = { x: root.x + (nx - 0.4) * len, y: Math.min(-1, root.y + (ny * 0.7 + 0.7) * len) };
      ctx.beginPath();
      ctx.moveTo(root.x - ny * 2, root.y + nx * 2);
      ctx.quadraticCurveTo(root.x + nx * len, root.y + ny * len, tip.x, tip.y);
      ctx.quadraticCurveTo(root.x + nx * len * 0.3, root.y + ny * len * 0.3, root.x + ny * 2, root.y - nx * 2);
      ctx.fill();
    }
  }
}

/** A shaggy leg ending in a big bare foot, or an arm ending in a pale hand. */
function limb(b: Brush, pts: Pt[], r: number, fur: number, shade: number, foot: boolean): void {
  const end = pts[pts.length - 1];
  b.fillStyle(PAL.card, 1).lineStyle(1, PAL.deep, 1);
  if (foot) b.fillEllipse(end.x + 4.5, end.y - 3.4, 17, 7).strokeEllipse(end.x + 4.5, end.y - 3.4, 17, 7);
  else b.fillCircle(end.x + 0.5, end.y + 2.4, 3.7).strokeCircle(end.x + 0.5, end.y + 2.4, 3.7);
  // A leg's fur stops at the ankle, so nothing pokes below the sole (through a floor or under a hut's counter).
  const above = pts[pts.length - 2];
  const back = 3.5 / Math.hypot(end.x - above.x, end.y - above.y);
  const bones = [...pts.slice(0, -1), foot ? { x: end.x, y: end.y - r - 1.5 } : { x: end.x + (above.x - end.x) * back, y: end.y + (above.y - end.y) * back }];
  const cuff = bones[bones.length - 1];
  b.mass(fur, shade, Math.min(...pts.map((p) => p.y)) - r, end.y, (ctx) => {
    ctx.lineWidth = r * 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.beginPath();
    for (const p of bones) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    furry(ctx, [{ c: cuff, rx: r, ry: r * 0.7 }], foot ? 1.8 : 2.4);
  }, { ...pts[0], r: r * 1.5 });
}

/** Short pencil hairs that follow the round of the body. */
function hairs(b: Brush, at: Pt[], shade: number): void {
  b.lineStyle(0.8, shade, 0.9);
  for (const { x, y } of at) b.strokePoints([{ x, y }, { x: x - 1, y: y + 2.2 }, { x: x - 2.4, y: y + 3.8 }]);
}

function paintHiker(b: Brush, furIndex: HikerDef['fur'], pose: Pose): void {
  const m = pose.move;
  const ink = PAL.deep;
  const fur = PAL.fur[furIndex];
  const shade = mix(fur, PAL.wood, 0.34);
  const bob = pose.airborne ? 0 : -Math.abs(Math.sin(pose.phase)) * 2 * m;
  const lean = 3 * m;

  const sit = pose.sitting ?? false;
  // Short legs and a hunch: the shoulders sit forward of the hips, ape-fashion.
  const hip: Pt = sit ? { x: -2, y: -9 } : { x: 0, y: -20 + bob };
  const neck: Pt = sit ? { x: -2, y: -29 } : { x: lean + 5, y: -42 + bob };
  const head: Pt = sit ? (pose.asleep ? { x: 3, y: -30 } : { x: 2, y: -37 }) : { x: lean + 10, y: -47 + bob };

  const leg = (k: number): Pt[] => {
    if (sit) return [hip, { x: k ? 6 : 9, y: k ? -16 : -18 }, { x: k ? 13 : 17, y: -1 }];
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
  const shoulder: Pt = { x: neck.x, y: neck.y + 4 };
  // Long arms: the hands hang down by the knees.
  const arm = (k: number): Pt[] => {
    if (sit) return [shoulder, { x: shoulder.x + 6, y: shoulder.y + 10 }, { x: k ? 14 : 17, y: k ? -20 : -17 }];
    if (pose.airborne) return [shoulder, { x: shoulder.x + (k ? -10 : 15), y: shoulder.y - (k ? 13 : 2) }];
    const ph = pose.phase + k * Math.PI;
    const hand = { x: shoulder.x + 5 - Math.sin(ph) * 10 * m, y: shoulder.y + 25 };
    return [shoulder, { x: (shoulder.x + hand.x) / 2 + 4, y: shoulder.y + 13 }, hand];
  };

  // A soft shadow holds the feet to the ground.
  if (!pose.airborne) b.bloom(3, 1, sit ? 30 : 24, 4.5, PAL.navy, 0.35);

  // Back limbs in the darker shade for a little depth.
  const dim = mix(fur, PAL.wood, 0.3);
  limb(b, leg(1), 5.6, dim, shade, true);
  if (!sit) limb(b, arm(1), 4.6, dim, shade, false); // sitting, it is out of sight behind the knee

  // Backpack: worn, or set down on the ground beside the hiker when sitting. A bedroll is strapped on top.
  const pack = sit ? { x: -39, y: -21 } : { x: hip.x - 26, y: neck.y + 3 };
  b.fillStyle(PAL.green, 1).lineStyle(1, ink, 1).fillRoundedRect(pack.x, pack.y, 14, 21, 5).strokeRoundedRect(pack.x, pack.y, 14, 21, 5);
  b.strokeRoundedRect(pack.x + 1.5, pack.y + 11, 8, 7, 2);
  b.fillStyle(PAL.navy, 1).fillRoundedRect(pack.x - 1, pack.y - 5, 15, 7, 3.4).strokeRoundedRect(pack.x - 1, pack.y - 5, 15, 7, 3.4);

  // A chubby, round body with a belly pushed forward, broad shoulders, and a big round head low in front of them.
  const body: Pt = { x: (hip.x + neck.x) / 2, y: (hip.y + neck.y) / 2 - 1 };
  const bh = Math.abs(hip.y - neck.y) / 2 + 9;
  const blobs: Blob[] = [{ c: body, rx: 17.5, ry: bh }, { c: { x: body.x + 4, y: body.y + 4 }, rx: 15, ry: 14.5 }, { c: { x: neck.x - 1, y: neck.y + 3 }, rx: 15, ry: 11.5 }];
  b.mass(fur, shade, head.y - 14, hip.y + 10, (ctx) => {
    furry(ctx, blobs, 2.8);
    furry(ctx, [{ c: head, rx: 13, ry: 13 }], 1.8);
  });
  hairs(b, [[-9, -5], [-3, -8], [5, 2], [-6, 3], [0, 8], [8, 8], [-10, 9]].map(([dx, dy]) => ({ x: body.x + dx, y: body.y + dy })), shade);
  hairs(b, [{ x: head.x - 4, y: head.y - 10 }, { x: head.x + 1, y: head.y - 11 }], shade);

  limb(b, leg(0), 6.2, fur, shade, true);

  // A small ear behind, and a broad pale face with very little on it: two dots, a long quiet smile, a cold-air blush.
  b.fillStyle(PAL.card, 1).lineStyle(0.9, ink, 1);
  b.fillCircle(head.x - 8, head.y, 3.2).strokeCircle(head.x - 8, head.y, 3.2);
  const face: Pt = { x: head.x + 4.5, y: head.y + 1 };
  b.fillEllipse(face.x, face.y - 1.5, 14.5, 10.5);
  b.fillEllipse(face.x + 2.5, face.y + 3.5, 13, 9);
  b.bloom(face.x - 2.6, face.y + 3.4, 3.4, 2.6, PAL.rust, 0.5);
  b.lineStyle(0.9, ink, 1);
  if (pose.asleep) {
    b.strokePoints([{ x: face.x - 3.6, y: face.y - 1 }, { x: face.x - 2.2, y: face.y - 0.3 }, { x: face.x - 0.8, y: face.y - 1 }]);
    b.strokePoints([{ x: face.x + 2.4, y: face.y - 1 }, { x: face.x + 3.8, y: face.y - 0.3 }, { x: face.x + 5.2, y: face.y - 1 }]);
    b.strokePoints([{ x: 14, y: -52 }, { x: 20, y: -52 }, { x: 14, y: -46 }, { x: 20, y: -46 }]);
  } else {
    const dot = (x: number, y: number, r: number) => {
      b.ctx.fillStyle = css(PAL.deep);
      b.ctx.beginPath();
      b.ctx.arc(x, y, r, 0, Math.PI * 2);
      b.ctx.fill();
    };
    dot(face.x - 1.8, face.y - 1.4, 1.15);
    dot(face.x + 4, face.y - 1.4, 1.15);
    dot(face.x + 6.2, face.y + 1.8, 0.55);
  }
  b.strokePoints([{ x: face.x - 0.6, y: face.y + 4 }, { x: face.x + 1.4, y: face.y + 5.3 }, { x: face.x + 4.4, y: face.y + 5.6 }, { x: face.x + 7.2, y: face.y + 4.4 }]);

  // Front arm and trekking pole.
  const a = arm(0);
  const hand = a[a.length - 1];
  const pole: [number, number, number, number] = sit ? [-12, -1, 30, -1] : [hand.x + 1, hand.y - 5, hand.x + 7, pose.airborne ? hand.y + 22 : 0]; // sitting: laid on the ground
  b.lineStyle(2.8, ink, 1).lineBetween(...pole).lineStyle(1.6, PAL.straw, 1).lineBetween(...pole);
  limb(b, a, 5, fur, shade, false);
}

export const makeHiker = (scene: Phaser.Scene): Phaser.GameObjects.Image => scene.add.image(0, 0, '__WHITE');

/** Shows the hiker in a pose, with its feet at the image's position, facing right. Flip with scaleX = -1. */
export function drawHiker(img: Phaser.GameObjects.Image, def: Pick<HikerDef, 'fur'>, pose: Pose): void {
  // The walk is a set of held drawings, each painted the first time it is needed.
  const walking = pose.move > 0.3 && !pose.airborne && !pose.sitting;
  const step = walking ? ((Math.round((pose.phase / (Math.PI * 2)) * WALK_DRAWINGS) % WALK_DRAWINGS) + WALK_DRAWINGS) % WALK_DRAWINGS : 0;
  const name = pose.sitting ? (pose.asleep ? 'asleep' : 'sit') : pose.airborne ? (pose.vy < 0 ? 'rise' : 'fall') : walking ? `walk${step}` : 'stand';
  const key = `hiker-${def.fur}-${name}`;
  if (img.texture.key === key) return;
  bake(img.scene, key, BOX, (b) => paintHiker(b, def.fur, { ...pose, phase: (step / WALK_DRAWINGS) * Math.PI * 2, move: walking ? 1 : 0 }), HIKER_RES);
  show(img, key, BOX);
}
