import type { Brush } from './paint';
import { mix, PAL } from './palette';

const BOARDS = mix(PAL.straw, PAL.card, 0.45);
const DARK_WOOD = mix(PAL.wood, PAL.deep, 0.3);

/**
 * A plank door in its frame: battens, a handle, a stone threshold, and over the top a
 * short split curtain (noren) like the ones hung at Fuji's huts.
 */
export function drawDoor(g: Brush, x: number, y: number, w: number, h: number, curtain: boolean): void {
  const x0 = x - w / 2;
  const top = y - h;
  g.fillStyle(DARK_WOOD, 1).fillRect(x0 - 5, top - 5, w + 10, h + 5);
  g.lineStyle(1.2, PAL.deep, 1).strokeRect(x0 - 5, top - 5, w + 10, h + 5);
  g.fillStyle(PAL.wood, 1).fillRect(x0, top, w, h);
  g.lineStyle(1, PAL.deep, 0.7);
  for (let i = 1; i < 4; i++) g.lineBetween(x0 + (w * i) / 4, top, x0 + (w * i) / 4, y);
  g.lineStyle(1.6, PAL.deep, 0.9);
  g.lineBetween(x0, top + h * 0.3, x0 + w, top + h * 0.3);
  g.lineBetween(x0, top + h * 0.78, x0 + w, top + h * 0.78);
  g.fillStyle(PAL.straw, 1).fillCircle(x0 + w - 7, top + h * 0.56, 2.8);
  g.lineStyle(1, PAL.deep, 1).strokeCircle(x0 + w - 7, top + h * 0.56, 2.8);
  g.fillStyle(PAL.stone, 1).fillRect(x0 - 8, y - 3, w + 16, 5);
  if (!curtain) return;
  const ch = Math.min(30, h * 0.3);
  g.lineStyle(1.2, PAL.deep, 1);
  g.fillStyle(PAL.navy, 1);
  for (const [a, b] of [[x0, x - 1.5], [x + 1.5, x0 + w]]) {
    g.fillRect(a, top, b - a, ch);
    g.strokeRect(a, top, b - a, ch);
  }
}

/** A length of timber with its pencil edge. */
function plank(g: Brush, x: number, y: number, w: number, h: number): void {
  g.fillRect(x, y, w, h).lineStyle(1, PAL.deep, 0.85).strokeRect(x, y, w, h);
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
  beds: number;
}

/**
 * The inside of a mountain hut, side on: a timber room far taller than anyone in it,
 * windows on the back wall, the shelves behind the counter, and two tiers of sleeping
 * platforms. The counter and table go in front of the people, drawn by the caller.
 */
export function drawRoom(g: Brush, p: RoomPlan): void {
  const { left, right, ceiling, floor } = p;
  g.fillStyle(BOARDS, 1).fillRect(left, 0, right - left, floor);
  g.lineStyle(1, PAL.wood, 0.45);
  for (let x = left + 32; x < right; x += 32) g.lineBetween(x, ceiling, x, floor);
  // Pale, because the HUD's words are read against it.
  g.fillStyle(mix(PAL.straw, PAL.card, 0.25), 1).fillRect(left, 0, right - left, ceiling);
  // Daylight from the two windows falls across the boards.
  for (const wx of [520, 800]) {
    g.bloom(wx, 250, 170, 170, PAL.card, 0.75);
    g.fillStyle(PAL.bg, 1).fillRect(wx - 50, 150, 100, 80);
    g.fillStyle(PAL.ice, 0.9).fillTriangle(wx - 50, 230, wx + 10, 178, wx + 50, 230);
    g.fillStyle(PAL.card, 1).fillTriangle(wx - 8, 193, wx + 10, 178, wx + 24, 196);
    g.lineStyle(4, PAL.wood, 1).strokeRect(wx - 50, 150, 100, 80).lineBetween(wx, 150, wx, 230);
    g.lineStyle(1, PAL.deep, 0.8).strokeRect(wx - 53, 147, 106, 86);
  }
  g.fillStyle(DARK_WOOD, 1).fillRect(left, ceiling - 10, right - left, 12);
  for (let x = 40; x < 1280; x += 200) g.fillRect(x, ceiling - 10, 14, 34);
  // The floor runs on past the bottom, so no gap shows on a tall screen.
  g.fillStyle(mix(PAL.wood, PAL.straw, 0.55), 1).fillRect(left, floor, right - left, 400);
  g.lineStyle(1, PAL.deep, 0.35);
  for (const [i, dy] of [16, 38, 68, 106, 152, 206].entries()) {
    g.lineBetween(left, floor + dy, right, floor + dy);
    for (let x = left + 90 + (i % 2) * 130; x < right; x += 260) g.lineBetween(x, floor + dy, x, floor + dy + 16 + i * 8);
  }
  g.lineStyle(1.8, PAL.deep, 1).lineBetween(left, floor, right, floor);
  // The end wall, where a refuge has no second door.
  if (p.doors.length === 1) {
    g.fillStyle(DARK_WOOD, 1);
    plank(g, 1250, ceiling, 12, floor - ceiling);
  }
  drawShelves(g, p.counter, floor);
  drawBunks(g, p.beds, floor);
}

/** Shelves behind the counter; the goods on them are drawn by the caller. */
function drawShelves(g: Brush, x: number, floor: number): void {
  g.fillStyle(PAL.wood, 1);
  for (const y of [floor - 190, floor - 130]) plank(g, x - 120, y, 240, 6);
  plank(g, x - 124, floor - 220, 6, 110);
  plank(g, x + 118, floor - 220, 6, 110);
}

/** Two tiers of sleeping platforms with futons and pillows, and a ladder up. */
function drawBunks(g: Brush, x: number, floor: number): void {
  for (const deck of [floor - 40, floor - 150]) {
    g.fillStyle(PAL.wood, 1);
    plank(g, x - 110, deck, 220, 10);
    for (let i = 0; i < 3; i++) {
      const fx = x - 104 + i * 72;
      g.fillStyle([PAL.green, PAL.navy, PAL.ochre][i], 1);
      g.fillRoundedRect(fx, deck - 10, 64, 10, 3);
      g.lineStyle(1, PAL.deep, 1);
      g.strokeRoundedRect(fx, deck - 10, 64, 10, 3);
      g.fillStyle(PAL.card, 1);
      g.fillRoundedRect(fx + 4, deck - 15, 16, 7, 3).strokeRoundedRect(fx + 4, deck - 15, 16, 7, 3);
    }
  }
  g.fillStyle(PAL.wood, 1);
  plank(g, x - 114, floor - 160, 6, 160);
  plank(g, x + 108, floor - 160, 6, 160);
  g.lineStyle(3.4, PAL.wood, 1);
  g.lineBetween(x + 126, floor, x + 126, floor - 150);
  g.lineBetween(x + 146, floor, x + 146, floor - 150);
  for (let y = floor - 20; y > floor - 150; y -= 26) g.lineBetween(x + 126, y, x + 146, y);
}

/** The shop counter, drawn in front of the keeper standing behind it. */
export function drawCounter(g: Brush, x: number, floor: number): void {
  // Waist-high, so the keeper behind it shows from the chest up.
  g.fillStyle(mix(PAL.wood, PAL.straw, 0.25), 1);
  plank(g, x - 110, floor - 36, 220, 36);
  g.lineStyle(1, PAL.deep, 0.6);
  for (let px = x - 110 + 22; px < x + 110; px += 22) g.lineBetween(px, floor - 32, px, floor);
  g.fillStyle(PAL.wood, 1);
  plank(g, x - 120, floor - 42, 240, 8);
}

/** A table with a chair at each side. */
export function drawTable(g: Brush, x: number, floor: number): void {
  g.fillStyle(PAL.wood, 1);
  plank(g, x - 60, floor - 50, 120, 8);
  plank(g, x - 52, floor - 42, 6, 42);
  plank(g, x + 46, floor - 42, 6, 42);
  for (const side of [-1, 1]) {
    const cx = x + side * 84;
    plank(g, cx - 16, floor - 26, 32, 6);
    plank(g, cx - 14, floor - 20, 4, 20);
    plank(g, cx + 10, floor - 20, 4, 20);
    plank(g, cx + side * 14 - 2, floor - 66, 4, 42);
  }
}
