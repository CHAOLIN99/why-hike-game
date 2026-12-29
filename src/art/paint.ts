import Phaser from 'phaser';
import { fbm, mulberry32 } from './noise';
import { css, PAL } from './palette';

/**
 * The game's paintbox. Everything is painted once, onto a canvas, as a watercolour wash
 * with a loose pencil line, then shown as an image: a brush this fine is far too slow to
 * draw again every frame.
 */

export interface Pt {
  x: number;
  y: number;
}

/** The part of the world a painting covers. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Canvas pixels per game pixel: 2 on any screen with more dots than the 1280-wide game, so nothing is stretched soft. */
export const RES = Math.max(innerWidth, innerHeight) * devicePixelRatio > 1400 ? 2 : 1;

const TILE = 512;

function tile(pixel: (x: number, y: number, rnd: () => number) => [number, number, number, number]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(TILE, TILE);
  const rnd = mulberry32(5);
  for (let i = 0; i < TILE * TILE; i++) img.data.set(pixel(i % TILE, Math.floor(i / TILE), rnd), i * 4);
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Pigment pooling and thinning on rough paper: darker where it settles, paper showing where it doesn't. */
const pigment = tile((x, y, rnd) => {
  const v = (fbm(x / 128, y / 128, 9, 5, 4) - 0.5) * 1.5 + (rnd() - 0.5) * 0.45;
  return v < 0 ? [32, 62, 82, -v * 0.2 * 255] : [255, 255, 255, v * 0.32 * 255];
});

/** How firmly the pencil presses on an outline: opaque in places, nearly lifted in others. */
const pressure = tile((x, y) => [0, 0, 0, Math.min(1, Math.max(0.3, (fbm(x / 32, y / 32, 3, 2, 16) - 0.2) * 1.9)) * 255]);

const oval = (x: number, y: number, rx: number, ry: number, from = 0, to = Math.PI * 2): Pt[] => {
  const n = Math.max(8, Math.round((to - from) * 4), Math.round((Math.max(rx, ry) * (to - from)) / 2.5));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return { x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry };
  });
};

const rect = (x: number, y: number, w: number, h: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];

const rounded = (x: number, y: number, w: number, h: number, r: number): Pt[] => {
  const q = Math.PI / 2;
  return [
    ...oval(x + w - r, y + r, r, r, -q, 0),
    ...oval(x + w - r, y + h - r, r, r, 0, q),
    ...oval(x + r, y + h - r, r, r, q, q * 2),
    ...oval(x + r, y + r, r, r, q * 2, q * 3),
  ];
};

const outline = (pts: Pt[]): Path2D => {
  const p = new Path2D();
  for (const { x, y } of pts) p.lineTo(x, y);
  p.closePath();
  return p;
};

/** Paints with the same calls as Phaser's Graphics, so a drawing reads the same; only the look is by hand. */
export class Brush {
  private paint: string | CanvasGradient = '';
  private paintAlpha = 1;
  private lead = '';
  private leadAlpha = 1;
  private width = 1;
  /** How much pigment shows: 1 for solid things, less for bare paper and sky, which should stay clean. */
  grain = 1;

  constructor(
    readonly ctx: CanvasRenderingContext2D,
    private readonly box: Box,
    private readonly res: number,
  ) {}

  fillStyle(paint: number | CanvasGradient, alpha = 1): this {
    this.paint = typeof paint === 'number' ? css(paint) : paint;
    this.paintAlpha = alpha;
    return this;
  }

  lineStyle(width: number, color: number, alpha = 1): this {
    this.width = width;
    this.lead = css(color);
    this.leadAlpha = alpha;
    return this;
  }

  fillPoints(pts: Pt[]): this {
    const { ctx } = this;
    const path = outline(pts);
    ctx.globalAlpha = this.paintAlpha;
    ctx.fillStyle = this.paint;
    ctx.fill(path);
    ctx.globalAlpha = this.paintAlpha * this.grain;
    ctx.fillStyle = ctx.createPattern(pigment, 'repeat')!;
    ctx.fill(path);
    ctx.globalAlpha = 1;
    return this;
  }

  /** A pencil line: it wavers and swells and thins. Filled as one ribbon, so it stays clean where it overlaps itself. */
  strokePoints(pts: Pt[], closed = false): this {
    const { ctx, width } = this;
    const waver = Math.min(1.5, width * 0.7) * 2;
    const line = closed ? [...pts, pts[0]] : pts;
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!len) continue;
      const [nx, ny] = [-(b.y - a.y) / len, (b.x - a.x) / len];
      const steps = Math.max(1, Math.round(len / 3));
      for (let k = 0; k <= steps; k++) {
        const x = a.x + ((b.x - a.x) * k) / steps;
        const y = a.y + ((b.y - a.y) * k) / steps;
        const cx = x + (fbm(x / 26, y / 26, 41, 2) - 0.5) * waver;
        const cy = y + (fbm(x / 26, y / 26, 87, 2) - 0.5) * waver;
        const half = (width / 2) * (0.45 + 0.8 * fbm(x / 34, y / 34, 63, 2));
        left.push({ x: cx + nx * half, y: cy + ny * half });
        right.push({ x: cx - nx * half, y: cy - ny * half });
      }
    }
    ctx.globalAlpha = this.leadAlpha;
    ctx.fillStyle = this.lead;
    ctx.fill(outline([...left, ...right.reverse()]));
    ctx.globalAlpha = 1;
    return this;
  }

  lineBetween(x1: number, y1: number, x2: number, y2: number): this {
    return this.strokePoints([{ x: x1, y: y1 }, { x: x2, y: y2 }]);
  }

  fillRect(x: number, y: number, w: number, h: number): this {
    return this.fillPoints(rect(x, y, w, h));
  }

  strokeRect(x: number, y: number, w: number, h: number): this {
    return this.strokePoints(rect(x, y, w, h), true);
  }

  fillRoundedRect(x: number, y: number, w: number, h: number, r: number): this {
    return this.fillPoints(rounded(x, y, w, h, r));
  }

  strokeRoundedRect(x: number, y: number, w: number, h: number, r: number): this {
    return this.strokePoints(rounded(x, y, w, h, r), true);
  }

  fillEllipse(x: number, y: number, w: number, h: number): this {
    return this.fillPoints(oval(x, y, w / 2, h / 2));
  }

  strokeEllipse(x: number, y: number, w: number, h: number): this {
    return this.strokePoints(oval(x, y, w / 2, h / 2));
  }

  fillCircle(x: number, y: number, r: number): this {
    return this.fillPoints(oval(x, y, r, r));
  }

  strokeCircle(x: number, y: number, r: number): this {
    return this.strokePoints(oval(x, y, r, r));
  }

  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): this {
    return this.fillPoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }]);
  }

  strokeTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): this {
    return this.strokePoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }], true);
  }

  /** Paints only inside an outline. */
  within(pts: Pt[], draw: () => void): this {
    this.ctx.save();
    this.ctx.clip(outline(pts));
    draw();
    this.ctx.restore();
    return this;
  }

  /** A soft-edged bloom of wet paint. */
  bloom(x: number, y: number, rx: number, ry: number, color: number, alpha: number): this {
    const { ctx } = this;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `${css(color)}ff`);
    g.addColorStop(0.5, `${css(color)}90`);
    g.addColorStop(1, `${css(color)}00`);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    return this;
  }

  /** Dry-brush streaks: bundles of thin bristle lines starting at each point and running along (dx, dy). */
  streaks(starts: Pt[], dx: number, dy: number, color: number, alpha: number): this {
    const { ctx } = this;
    const rnd = mulberry32(starts.length * 31 + Math.round(starts[0]?.x ?? 0));
    ctx.strokeStyle = css(color);
    ctx.lineCap = 'round';
    for (const s of starts) {
      for (let i = 0; i < 7; i++) {
        const off = i * 1.8;
        const from = rnd() * 0.3;
        const to = 0.6 + rnd() * 0.4;
        ctx.globalAlpha = alpha * (0.3 + rnd() * 0.7);
        ctx.lineWidth = 0.7 + rnd() * 1.2;
        ctx.beginPath();
        ctx.moveTo(s.x + dx * from, s.y + dy * from + off);
        ctx.quadraticCurveTo(s.x + dx * 0.5, s.y + dy * 0.5 + off - 1.5, s.x + dx * to, s.y + dy * to + off);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    return this;
  }

  /**
   * Overlapping shapes painted as one body: a single wash, lit from above, inside a single
   * pencil edge. `draw` fills the shapes; their colour doesn't matter. The light runs out
   * from `top` to `bottom`. At `joint` the edge is lifted, so a limb grows out of the body.
   */
  mass(color: number, shade: number, top: number, bottom: number, draw: (ctx: CanvasRenderingContext2D) => void, joint?: Pt & { r: number }): this {
    const { box, res } = this;
    const sheet = (paint: (ctx: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = this.ctx.canvas.width;
      c.height = this.ctx.canvas.height;
      const ctx = c.getContext('2d')!;
      paint(ctx);
      return c;
    };
    const toWorld = (ctx: CanvasRenderingContext2D) => {
      ctx.scale(res, res);
      ctx.translate(-box.x, -box.y);
    };
    const shape = sheet((ctx) => {
      toWorld(ctx);
      ctx.fillStyle = css(PAL.deep);
      draw(ctx);
    });
    const edge = sheet((ctx) => {
      for (let i = 0; i < 12; i++) ctx.drawImage(shape, Math.cos((i * Math.PI) / 6) * res * 0.95, Math.sin((i * Math.PI) / 6) * res * 0.95);
      toWorld(ctx);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = ctx.createPattern(pressure, 'repeat')!;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      if (!joint) return;
      const lift = ctx.createRadialGradient(joint.x, joint.y, joint.r * 0.7, joint.x, joint.y, joint.r * 1.6);
      lift.addColorStop(0, '#000f');
      lift.addColorStop(1, '#0000');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = lift;
      ctx.fillRect(box.x, box.y, box.w, box.h);
    });
    const wash = sheet((ctx) => {
      ctx.drawImage(shape, 0, 0);
      toWorld(ctx);
      ctx.globalCompositeOperation = 'source-atop';
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0.4, css(color));
      g.addColorStop(1, css(shade));
      ctx.fillStyle = g;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = ctx.createPattern(pigment, 'repeat')!;
      ctx.fillRect(box.x, box.y, box.w, box.h);
    });
    this.ctx.save();
    this.ctx.resetTransform();
    this.ctx.drawImage(edge, 0, 0);
    this.ctx.drawImage(wash, 0, 0);
    this.ctx.restore();
    return this;
  }
}

/** Paints a texture under `key`, unless it is already there. */
export function bake(scene: Phaser.Scene, key: string, box: Box, draw: (b: Brush) => void, res = RES): void {
  if (scene.textures.exists(key)) return;
  const c = document.createElement('canvas');
  c.width = Math.ceil(box.w * res);
  c.height = Math.ceil(box.h * res);
  const ctx = c.getContext('2d')!;
  ctx.scale(res, res);
  ctx.translate(-box.x, -box.y);
  draw(new Brush(ctx, box, res));
  const texture = scene.textures.addCanvas(key, c)!;
  // Phaser keeps a second, readable copy of every canvas; nothing reads these, and a stretch of trail is many megabytes.
  Object.assign(texture, { imageData: null, data: null, pixels: null, buffer: null });
  const frame = texture.get();
  // The frame keeps its size in game pixels, so the finer canvas shows sharper, not bigger.
  frame.source.resolution = res;
  Object.assign(frame, { width: box.w, height: box.h });
  // WebGL draws a frame at its cut size; the plain canvas renderer divides by the resolution itself.
  if (scene.sys.renderer.type === Phaser.WEBGL) Object.assign(frame, { cutWidth: box.w, cutHeight: box.h });
  Object.assign((frame as unknown as { data: { sourceSize: object } }).data.sourceSize, { w: box.w, h: box.h });
}

/** Shows a baked texture with the painting's own (0, 0) at the image's position. */
export const show = (img: Phaser.GameObjects.Image, key: string, box: Box): Phaser.GameObjects.Image =>
  img.setTexture(key).setOrigin(-box.x / box.w, -box.y / box.h);

let made = 0;

/** A one-off painting, whose texture goes when its image does. */
export function paint(scene: Phaser.Scene, box: Box, draw: (b: Brush) => void): Phaser.GameObjects.Image {
  const key = `painting-${made++}`;
  bake(scene, key, box, draw);
  return show(scene.add.image(0, 0, key), key, box).once('destroy', () => scene.textures.remove(key));
}

/** A painting used again and again, kept for the whole visit. */
export function stamp(scene: Phaser.Scene, key: string, box: Box, draw: (b: Brush) => void, res = RES): Phaser.GameObjects.Image {
  bake(scene, key, box, draw, res);
  return show(scene.add.image(0, 0, key), key, box);
}
