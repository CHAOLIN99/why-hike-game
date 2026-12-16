import Phaser from 'phaser';
import { PAL } from './palette';

/**
 * A plank door in its frame: battens, a handle, a stone threshold, and over the top a
 * short split curtain (noren) like the ones hung at Fuji's huts.
 */
export function drawDoor(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, curtain: boolean): void {
  const x0 = x - w / 2;
  const top = y - h;
  g.fillStyle(PAL.steel, 1);
  g.fillRect(x0 - 5, top - 5, w + 10, h + 5);
  g.fillStyle(PAL.sky, 1);
  g.fillRect(x0, top, w, h);
  g.lineStyle(1, PAL.steel, 0.8);
  for (let i = 1; i < 4; i++) g.lineBetween(x0 + (w * i) / 4, top, x0 + (w * i) / 4, y);
  g.lineStyle(2, PAL.steel, 1);
  g.lineBetween(x0, top + h * 0.3, x0 + w, top + h * 0.3);
  g.lineBetween(x0, top + h * 0.78, x0 + w, top + h * 0.78);
  g.fillStyle(PAL.deep, 1);
  g.fillCircle(x0 + w - 7, top + h * 0.56, 2.8);
  g.fillStyle(PAL.steel, 1);
  g.fillRect(x0 - 8, y - 3, w + 16, 5);
  if (!curtain) return;
  const ch = Math.min(30, h * 0.3);
  g.lineStyle(1.2, PAL.deep, 1);
  g.fillStyle(PAL.card, 1);
  for (const [a, b] of [[x0, x - 1.5], [x + 1.5, x0 + w]]) {
    g.fillRect(a, top, b - a, ch);
    g.strokeRect(a, top, b - a, ch);
  }
}

/** Where the room's walls, floor and furniture stand, in its 1280-wide frame. */
export interface RoomPlan {
  /** Screen-space edges of the room, wider than 1280 on a wide screen. */
  left: number;
  right: number;
  ceiling: number;
  floor: number;
  doors: number[];
  counter: number;
  table: number;
  beds: number;
}

/**
 * The inside of a mountain hut, side on: a timber room far taller than anyone in it,
 * windows on the back wall, the shop counter with its shelves, a table with two chairs,
 * and two tiers of sleeping platforms laid with futons.
 */
export function drawRoom(g: Phaser.GameObjects.Graphics, p: RoomPlan): void {
  const { left, right, ceiling, floor } = p;
  // Back wall of vertical boards.
  g.fillStyle(PAL.card, 1);
  g.fillRect(left, 0, right - left, floor);
  g.lineStyle(1, PAL.sky, 0.6);
  for (let x = left + 24; x < right; x += 24) g.lineBetween(x, ceiling, x, floor);
  // Ceiling with its beams.
  g.fillStyle(PAL.sky, 0.55);
  g.fillRect(left, 0, right - left, ceiling);
  g.fillStyle(PAL.steel, 1);
  g.fillRect(left, ceiling - 10, right - left, 12);
  for (let x = 40; x < 1280; x += 200) g.fillRect(x, ceiling - 10, 14, 34);
  // Windows looking out at the slope.
  for (const wx of [520, 800]) {
    g.fillStyle(PAL.bg, 1);
    g.fillRect(wx - 50, 150, 100, 80);
    g.fillStyle(PAL.sky, 0.8);
    g.fillTriangle(wx - 50, 230, wx + 10, 178, wx + 50, 230);
    g.lineStyle(3, PAL.steel, 1);
    g.strokeRect(wx - 50, 150, 100, 80);
    g.lineBetween(wx, 150, wx, 230);
  }
  // Floorboards, on down behind the HUD strip.
  g.fillStyle(PAL.sky, 1);
  g.fillRect(left, floor, right - left, 400);
  g.lineStyle(2, PAL.steel, 1);
  g.lineBetween(left, floor, right, floor);
  // The end wall, where a refuge has no second door.
  if (p.doors.length === 1) {
    g.fillStyle(PAL.steel, 1);
    g.fillRect(1250, ceiling, 12, floor - ceiling);
  }
  drawShelves(g, p.counter, floor);
  drawBunks(g, p.beds, floor);
}

/** Shelves behind the counter; the goods on them are drawn by the caller. */
function drawShelves(g: Phaser.GameObjects.Graphics, x: number, floor: number): void {
  g.fillStyle(PAL.steel, 1);
  for (const y of [floor - 190, floor - 130]) g.fillRect(x - 120, y, 240, 6);
  g.fillRect(x - 124, floor - 220, 6, 110);
  g.fillRect(x + 118, floor - 220, 6, 110);
}

/** Two tiers of sleeping platforms with futons and pillows, and a ladder up. */
function drawBunks(g: Phaser.GameObjects.Graphics, x: number, floor: number): void {
  for (const deck of [floor - 40, floor - 150]) {
    g.fillStyle(PAL.steel, 1);
    g.fillRect(x - 110, deck, 220, 10);
    for (let i = 0; i < 3; i++) {
      const fx = x - 104 + i * 72;
      g.fillStyle(PAL.card, 1);
      g.fillRoundedRect(fx, deck - 10, 64, 10, 3);
      g.lineStyle(1, PAL.deep, 1);
      g.strokeRoundedRect(fx, deck - 10, 64, 10, 3);
      g.fillStyle(PAL.sky, 1);
      g.fillRoundedRect(fx + 4, deck - 15, 16, 7, 3);
    }
  }
  g.fillStyle(PAL.steel, 1);
  g.fillRect(x - 114, floor - 160, 6, 160);
  g.fillRect(x + 108, floor - 160, 6, 160);
  // Ladder at the near end.
  g.lineStyle(3, PAL.steel, 1);
  g.lineBetween(x + 126, floor, x + 126, floor - 150);
  g.lineBetween(x + 146, floor, x + 146, floor - 150);
  for (let y = floor - 20; y > floor - 150; y -= 26) g.lineBetween(x + 126, y, x + 146, y);
}

/** The shop counter, drawn in front of the keeper standing behind it. */
export function drawCounter(g: Phaser.GameObjects.Graphics, x: number, floor: number): void {
  // Waist-high, so the keeper behind it shows from the chest up.
  g.fillStyle(PAL.sky, 1);
  g.fillRect(x - 110, floor - 36, 220, 36);
  g.lineStyle(1, PAL.steel, 0.8);
  for (let px = x - 110 + 22; px < x + 110; px += 22) g.lineBetween(px, floor - 32, px, floor);
  g.fillStyle(PAL.steel, 1);
  g.fillRect(x - 120, floor - 42, 240, 8);
}

/** A low table with a chair at each side; people sit on the chairs. */
export function drawTable(g: Phaser.GameObjects.Graphics, x: number, floor: number): void {
  g.fillStyle(PAL.steel, 1);
  g.fillRect(x - 60, floor - 50, 120, 8);
  g.fillRect(x - 52, floor - 42, 6, 42);
  g.fillRect(x + 46, floor - 42, 6, 42);
  for (const side of [-1, 1]) {
    const cx = x + side * 84;
    g.fillRect(cx - 16, floor - 26, 32, 6);
    g.fillRect(cx - 14, floor - 20, 4, 20);
    g.fillRect(cx + 10, floor - 20, 4, 20);
    // The backrest stands on the side away from the table.
    g.fillRect(cx + side * 14 - 2, floor - 66, 4, 42);
  }
}
