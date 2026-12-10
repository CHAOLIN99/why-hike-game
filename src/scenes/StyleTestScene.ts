import Phaser from 'phaser';
import { drawHiker, HIKERS, type Pose } from '../art/hiker';
import { fbm, mulberry32 } from '../art/noise';
import { css, FONT, PAL } from '../art/palette';
import { drawPeak, PEAKS } from '../art/peaks';
import { makeCloud, makeRidge, updateRidge, type Ridge } from '../art/scenery';

const VIEW_W = 1280;
const VIEW_H = 720;
const WORLD_W = 6400;
const START_Y = 600;
const GROUND_BOTTOM = START_Y + 900;

// Movement tuning (px, px/s, px/s²).
const WALK = 170;
const SPRINT = 270;
const JUMP_V = 540;
const GRAVITY = 1500;
const MAX_STEP_SLOPE = 2.2; // steeper than this blocks walking: jump instead

// The featured peak sits far back and barely moves, like a real distant mountain.
const PEAK_X = VIEW_W * 0.6;
const PEAK_Y = 560;
const PEAK_H = 330;
const PEAK_PARALLAX = 0.04;

interface Rock {
  x: number;
  w: number;
  h: number;
}

export class StyleTestScene extends Phaser.Scene {
  private rocks: Rock[] = [];
  private ridges: Ridge[] = [];
  private peakGfx!: Phaser.GameObjects.Graphics;
  private peakIndex = 0;
  private clouds: Phaser.GameObjects.Graphics[] = [];
  private hikerGfx!: Phaser.GameObjects.Graphics;
  private npcs: Phaser.GameObjects.Graphics[] = [];
  private statText!: Phaser.GameObjects.Text;
  private nameText!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private hikerIndex = 0;
  private x = 340;
  private y = 0;
  private vy = 0;
  private grounded = true;
  private facing = 1;
  private phase = 0;
  private move = 0;
  private camStartY = 0;

  constructor() {
    super('StyleTest');
  }

  init(data: { x?: number; hikerIndex?: number; peakIndex?: number }): void {
    this.peakIndex = data.peakIndex ?? 0;
    this.rocks = [];
    this.ridges = [];
    this.clouds = [];
    this.npcs = [];
    this.x = data.x ?? 340;
    this.hikerIndex = data.hikerIndex ?? 0;
    this.vy = 0;
    this.grounded = true;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PAL.bg);
    this.buildRocks();
    this.y = this.groundY(this.x);

    // Backdrop: a pale sun, the featured peak, drifting translucent ridges, a few clouds.
    const peak = PEAKS[this.peakIndex];
    this.add.circle(VIEW_W - 180, 140, 34, PAL.sun, PAL.sunAlpha).setScrollFactor(0);
    this.peakGfx = drawPeak(this, peak, PEAK_H).setPosition(PEAK_X, PEAK_Y);
    for (let i = 0; i < 4; i++) this.clouds.push(makeCloud(this, 140 + i * 330, 110 + (i % 2) * 70, 70 + (i % 3) * 30));
    this.ridges.push(makeRidge(this, { y: 500, amp: 110, period: 1600, alpha: 0.22, color: PAL.sky, factor: 0.08, seed: 3, viewW: VIEW_W }));
    this.ridges.push(makeRidge(this, { y: 520, amp: 130, period: 1100, alpha: 0.32, color: PAL.sky, factor: 0.2, seed: 8, viewW: VIEW_W }));

    this.buildGround();

    this.hikerGfx = this.add.graphics().setDepth(10);
    for (let i = 0; i < 3; i++) this.npcs.push(this.add.graphics().setDepth(9));

    // Text, small and quiet.
    const text = (x: number, y: number, s: string, size: number, color: string, weight = '400') =>
      this.add
        .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: weight, resolution: 2 })
        .setScrollFactor(0)
        .setDepth(100);
    text(40, 34, 'Why Hike?', 26, css(PAL.deep), '600');
    const fmt = (m: number) => m.toLocaleString('en-US');
    text(40, 70, `${peak.name}, ${fmt(peak.summitM)} m  ·  ${peak.country}  ·  ${peak.route} from ${fmt(peak.startM)} m`, 15, css(PAL.muted));
    this.statText = text(VIEW_W - 40, 38, '', 16, css(PAL.deep), '600').setOrigin(1, 0);
    this.nameText = text(40, VIEW_H - 46, '', 15, css(PAL.deep), '600');
    text(VIEW_W - 40, VIEW_H - 46, '← → walk   Shift sprint   Space jump   1–4 hiker   M mountain', 14, css(PAL.muted)).setOrigin(1, 0);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('LEFT,RIGHT,A,D,SPACE,UP,W,SHIFT,ONE,TWO,THREE,FOUR,M') as Record<string, Phaser.Input.Keyboard.Key>;
    (['ONE', 'TWO', 'THREE', 'FOUR'] as const).forEach((k, i) => this.keys[k].on('down', () => (this.hikerIndex = i)));
    // Static art is drawn once, so switching mountain rebuilds the scene.
    this.keys.M.on('down', () => {
      this.scene.restart({ hikerIndex: this.hikerIndex, peakIndex: (this.peakIndex + 1) % PEAKS.length });
    });

    const cam = this.cameras.main;
    const top = this.groundY(WORLD_W);
    cam.setBounds(0, top - 600, WORLD_W, GROUND_BOTTOM - top + 300);
    this.hikerGfx.setPosition(this.x, this.y);
    cam.startFollow(this.hikerGfx, true, 0.08, 0.08, -160, 150);
    cam.preRender();
    this.camStartY = cam.scrollY;
  }

  // ------------------------------------------------------------------
  // Terrain: a smooth slope with a few rounded rocks to hop over.

  private buildRocks(): void {
    const rnd = mulberry32(7);
    for (let x = 800; x < WORLD_W - 300; x += 420 + rnd() * 380) {
      this.rocks.push({ x, w: 40 + rnd() * 40, h: 26 + rnd() * 34 });
    }
  }

  private baseY(x: number): number {
    return START_Y - x * 0.17 + Math.sin(x / 530) * 34 + (fbm(x / 160, 0.5, 3, 3) - 0.5) * 26;
  }

  groundY(x: number): number {
    let y = this.baseY(x);
    for (const r of this.rocks) {
      const d = (x - r.x) / r.w;
      if (Math.abs(d) < 1) y = Math.min(y, this.baseY(r.x) - r.h * Math.sqrt(1 - d * d));
    }
    return y;
  }

  private buildGround(): void {
    const surface: Phaser.Types.Math.Vector2Like[] = [];
    for (let x = 0; x <= WORLD_W; x += 4) surface.push({ x, y: this.groundY(x) });
    const fill = (offset: number, alpha: number) => {
      const pts = surface.map((p) => ({ x: p.x, y: p.y + offset }));
      pts.push({ x: WORLD_W, y: GROUND_BOTTOM }, { x: 0, y: GROUND_BOTTOM });
      g.fillStyle(PAL.sky, alpha);
      g.fillPoints(pts, true);
    };
    const g = this.add.graphics().setDepth(5);
    // Soft layers that deepen below the surface, then one clean edge line.
    fill(0, 0.45);
    fill(30, 0.35);
    fill(80, 0.35);
    g.lineStyle(3, PAL.steel, 1);
    g.strokePoints(surface, false);

    // Trailhead and summit flags.
    const flag = (x: number) => {
      const y = this.groundY(x);
      g.lineStyle(2, PAL.deep, 1);
      g.lineBetween(x, y, x, y - 46);
      g.fillStyle(PAL.accent, 1);
      g.fillTriangle(x, y - 46, x + 18, y - 40, x, y - 34);
      g.lineStyle(1.2, PAL.deep, 1);
      g.strokeTriangle(x, y - 46, x + 18, y - 40, x, y - 34);
    };
    flag(500);
    flag(WORLD_W - 80);
  }

  // ------------------------------------------------------------------
  // Loop

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    const k = this.keys;
    const dir = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
    if (dir) this.facing = dir;

    // Horizontal: slower uphill, blocked by steep rock faces.
    let speed = k.SHIFT.isDown ? SPRINT : WALK;
    const rise = (this.groundY(this.x) - this.groundY(this.x + dir * 4)) / 4;
    if (this.grounded) speed *= 1 - Phaser.Math.Clamp(rise, 0, 1) * 0.35;
    let dx = dir * speed * dt;
    if (dx !== 0) {
      const nx = Phaser.Math.Clamp(this.x + dx, 20, WORLD_W - 20);
      const wall = (this.groundY(this.x) - this.groundY(nx)) / Math.abs(nx - this.x);
      const feet = this.grounded ? this.groundY(this.x) : this.y;
      if (wall > MAX_STEP_SLOPE && this.groundY(nx) < feet - 4) dx = 0;
      else this.x = nx;
    }

    // Vertical.
    const jump = Phaser.Input.Keyboard.JustDown(k.SPACE) || Phaser.Input.Keyboard.JustDown(k.UP) || Phaser.Input.Keyboard.JustDown(k.W);
    if (this.grounded && jump) {
      this.vy = -JUMP_V;
      this.grounded = false;
    }
    const gy = this.groundY(this.x);
    if (this.grounded) {
      if (gy > this.y + 14) this.grounded = false; // walked off a ledge
      else this.y = gy;
    }
    if (!this.grounded) {
      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y >= gy) {
        this.y = gy;
        this.vy = 0;
        this.grounded = true;
      }
    }

    // Hiker.
    const targetMove = dir !== 0 && dx !== 0 ? 1 : 0;
    this.move += (targetMove - this.move) * Math.min(1, dt * 10);
    this.phase += Math.abs(dx) / 13;
    const def = HIKERS[this.hikerIndex];
    const pose: Pose = { phase: this.phase, move: this.move, airborne: !this.grounded, vy: this.vy };
    drawHiker(this.hikerGfx, def, pose);
    this.hikerGfx.setPosition(this.x, this.y).setScale(this.facing * def.scale, def.scale);

    // The other three wait at the trailhead.
    HIKERS.filter((_, i) => i !== this.hikerIndex).forEach((h, i) => {
      const nx = 130 + i * 70;
      drawHiker(this.npcs[i], h, { phase: 0, move: 0, airborne: false, vy: 0 });
      this.npcs[i].setPosition(nx, this.groundY(nx)).setScale(h.scale);
    });

    // Parallax + drifting clouds.
    const cam = this.cameras.main;
    const lift = Math.max(0, this.camStartY - cam.scrollY);
    for (const r of this.ridges) updateRidge(r, cam.scrollX, lift);
    this.peakGfx.setPosition(PEAK_X - cam.scrollX * PEAK_PARALLAX, PEAK_Y + lift * PEAK_PARALLAX);
    for (const [i, c] of this.clouds.entries()) {
      c.x -= dt * (6 + i * 2);
      if (c.x < -200) c.x = VIEW_W + 40;
    }

    const frac = Phaser.Math.Clamp((START_Y - this.y) / (START_Y - this.groundY(WORLD_W - 20)), 0, 1);
    const pk = PEAKS[this.peakIndex];
    this.statText.setText(`${Math.round(pk.startM + frac * (pk.summitM - pk.startM)).toLocaleString('en-US')} m`);
    this.nameText.setText(`${def.name}  ·  ${def.perk}`);
  }
}
