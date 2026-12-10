import Phaser from 'phaser';
import { drawHiker, HIKERS, type HikerDef } from '../art/hiker';
import { fbm, mulberry32 } from '../art/noise';
import { PAL } from '../art/palette';
import { drawPeak, PEAKS } from '../art/peaks';
import { makeCloud, makeRidge, updateRidge, type Ridge } from '../art/scenery';
import { applyEffect, fallDamage, freshBody, GAME_MIN_PER_SEC, tickBody, type Activity, type Body } from '../game/body';
import { altAt, FUJI } from '../game/fuji';
import { CONSUMABLES, ITEMS, packCapacity, packWeight, pickItem, type ItemId, type Pack, type Use } from '../game/items';
import type { RunResult } from '../game/run';
import { persist, save } from '../game/save';
import { blockAt, type DayWeather } from '../game/weather';
import { button, card, meter, text } from '../ui/widgets';

const VIEW_W = 1280;
const VIEW_H = 720;
const START_Y = 600;
const GROUND_BOTTOM = START_Y + (FUJI.summitM - FUJI.startM) * FUJI.pxPerM + 900;

// Movement tuning (px, px/s, px/s²).
// A steady hiking pace: the full Fuji ascent takes about 7 in-game hours.
const WALK = 110;
const SPRINT = 175;
const JUMP_V = 540;
const GRAVITY = 1500;
const MAX_STEP_SLOPE = 2.2; // steeper than this blocks walking: jump instead
const JUMP_COST = 8;
const GROUND_CHUNK = 1000;

const PEAK_X = VIEW_W * 0.62;
const PEAK_Y = 560;
const PEAK_PARALLAX = 0.04;

const DAY_START_MIN = 6 * 60;

const USE_KEYS: { key: 'Q' | 'E' | 'F'; use: Use; label: string }[] = [
  { key: 'Q', use: 'eat', label: 'Eat' },
  { key: 'E', use: 'drink', label: 'Drink' },
  { key: 'F', use: 'heal', label: 'First aid' },
];

interface Rock {
  x: number;
  w: number;
  h: number;
}

type Ending = 'summit' | 'collapse' | 'turnedBack';

export class ClimbScene extends Phaser.Scene {
  private weather!: DayWeather;
  private def!: HikerDef;
  private rocks: Rock[] = [];
  private ridges: Ridge[] = [];
  private groundChunks: { g: Phaser.GameObjects.Graphics; x0: number; x1: number }[] = [];
  private clouds: Phaser.GameObjects.Graphics[] = [];
  private peakGfx!: Phaser.GameObjects.Graphics;
  private hikerGfx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private rainGfx!: Phaser.GameObjects.Graphics;
  private night!: Phaser.GameObjects.Rectangle;
  private clockText!: Phaser.GameObjects.Text;
  private altText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private slotTexts: Phaser.GameObjects.Text[] = [];
  private toastText!: Phaser.GameObjects.Text;
  private pauseUi?: Phaser.GameObjects.Container;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private body: Body = freshBody();
  private pack: Pack = {};
  private x = 120;
  private y = 0;
  private vy = 0;
  private grounded = true;
  private airTop = 0;
  private facing = 1;
  private phase = 0;
  private move = 0;
  private minutes = DAY_START_MIN;
  private maxAltM: number = FUJI.startM;
  private camStartY = 0;
  private drops: { x: number; y: number }[] = [];
  private shown = new Set<string>();
  private paused = false;
  private ended = false;

  constructor() {
    super('Climb');
  }

  init(data: { weather: DayWeather }): void {
    this.weather = data.weather;
    this.def = HIKERS[save.hiker];
    this.pack = { ...save.pack };
    this.body = freshBody();
    Object.assign(this, { rocks: [], ridges: [], groundChunks: [], clouds: [], slotTexts: [], drops: [], shown: new Set<string>() });
    Object.assign(this, { x: 120, vy: 0, grounded: true, facing: 1, phase: 0, move: 0, minutes: DAY_START_MIN, maxAltM: FUJI.startM, paused: false, ended: false });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PAL.bg);
    this.buildRocks();
    this.y = this.groundY(this.x);

    // Backdrop: sun, Fuji's summit cone ahead, drifting ridges and clouds.
    this.add.circle(VIEW_W - 180, 140, 34, PAL.sun, PAL.sunAlpha).setScrollFactor(0);
    this.peakGfx = drawPeak(this, PEAKS[0], 330);
    for (let i = 0; i < 4; i++) this.clouds.push(makeCloud(this, 140 + i * 330, 110 + (i % 2) * 70, 70 + (i % 3) * 30));
    this.ridges.push(makeRidge(this, { y: 500, amp: 110, period: 1600, alpha: 0.22, color: PAL.sky, factor: 0.08, seed: 3, viewW: VIEW_W }));
    this.ridges.push(makeRidge(this, { y: 520, amp: 130, period: 1100, alpha: 0.32, color: PAL.sky, factor: 0.2, seed: 8, viewW: VIEW_W }));

    this.buildGround();
    this.buildStations();
    this.hikerGfx = this.add.graphics().setDepth(10);

    this.rainGfx = this.add.graphics().setScrollFactor(0).setDepth(80);
    for (let i = 0; i < 140; i++) this.drops.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H });
    this.night = this.add.rectangle(0, 0, VIEW_W, VIEW_H, PAL.deep).setOrigin(0).setScrollFactor(0).setDepth(90).setAlpha(0);
    this.buildHud();

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,SPACE,SHIFT,R,Q,E,F,ESC,TAB') as Record<string, Phaser.Input.Keyboard.Key>;
    for (const u of USE_KEYS) this.keys[u.key].on('down', () => this.useItem(u.use));
    this.keys.ESC.on('down', () => this.togglePause());
    this.keys.TAB.on('down', () => this.togglePause());

    const cam = this.cameras.main;
    const top = this.groundY(FUJI.worldW);
    cam.setBounds(0, top - 600, FUJI.worldW, GROUND_BOTTOM - top);
    this.hikerGfx.setPosition(this.x, this.y);
    cam.startFollow(this.hikerGfx, true, 0.08, 0.08, -160, 150);
    cam.preRender();
    this.camStartY = cam.scrollY;
    this.toast(`${FUJI.route}, ${FUJI.startM.toLocaleString('en-US')} m. ${this.weather.blocks[0] === 'rain' ? 'It is raining.' : 'Clear skies.'}`);
  }

  // ------------------------------------------------------------------
  // Terrain

  private buildRocks(): void {
    const rnd = mulberry32(7);
    // Rocks get more frequent and taller towards the top, and stay clear of the station huts.
    for (let x = 600; x < FUJI.summitX - 300; ) {
      const t = x / FUJI.worldW;
      if (FUJI.stations.every((s) => Math.abs(s.x - x) > 260)) this.rocks.push({ x, w: 36 + rnd() * 40, h: 22 + rnd() * 26 + t * 24 });
      x += 700 - t * 380 + rnd() * 300;
    }
  }

  private baseY(x: number): number {
    return START_Y - (altAt(x) - FUJI.startM) * FUJI.pxPerM + (fbm(x / 160, 0.5, 3, 3) - 0.5) * 22;
  }

  private groundY(x: number): number {
    let y = this.baseY(x);
    for (const r of this.rocks) {
      const d = (x - r.x) / r.w;
      if (Math.abs(d) < 1) y = Math.min(y, this.baseY(r.x) - r.h * Math.sqrt(1 - d * d));
    }
    return y;
  }

  // Graphics are re-triangulated every frame, so the 20,000 px trail is split into
  // chunks and only the ones on screen are drawn (matters on machines without a GPU).
  private buildGround(): void {
    for (let x0 = 0; x0 < FUJI.worldW; x0 += GROUND_CHUNK) {
      const x1 = Math.min(x0 + GROUND_CHUNK, FUJI.worldW);
      const surface: Phaser.Types.Math.Vector2Like[] = [];
      for (let x = x0; x <= x1; x += 4) surface.push({ x, y: this.groundY(x) });
      const g = this.add.graphics().setDepth(5);
      for (const [offset, alpha] of [[0, 0.45], [30, 0.35], [80, 0.35]]) {
        g.fillStyle(PAL.sky, alpha);
        g.fillPoints([...surface.map((p) => ({ x: p.x, y: p.y + offset })), { x: x1, y: GROUND_BOTTOM }, { x: x0, y: GROUND_BOTTOM }], true);
      }
      g.lineStyle(3, PAL.steel, 1);
      g.strokePoints(surface, false);
      this.groundChunks.push({ g, x0, x1 });
    }
  }

  private buildStations(): void {
    const g = this.add.graphics().setDepth(6);
    const label = (x: number, y: number, s: string) => text(this, x, y, s, 12, PAL.muted).setOrigin(0.5, 1).setDepth(6);
    for (const s of FUJI.stations) {
      const y = this.groundY(s.x);
      g.fillStyle(PAL.card, 1);
      g.fillRect(s.x - 34, y - 34, 68, 34);
      g.lineStyle(1.5, PAL.steel, 1);
      g.strokeRect(s.x - 34, y - 34, 68, 34);
      g.fillStyle(PAL.steel, 1);
      g.fillTriangle(s.x - 42, y - 34, s.x + 42, y - 34, s.x, y - 58);
      label(s.x, y - 64, `${s.name} · ${s.m.toLocaleString('en-US')} m`);
    }
    const sx = FUJI.summitX + 40;
    const sy = this.groundY(sx);
    g.lineStyle(2, PAL.deep, 1);
    g.lineBetween(sx, sy, sx, sy - 46);
    g.fillStyle(PAL.accent, 1);
    g.fillTriangle(sx, sy - 46, sx + 18, sy - 40, sx, sy - 34);
    g.lineStyle(1.2, PAL.deep, 1);
    g.strokeTriangle(sx, sy - 46, sx + 18, sy - 40, sx, sy - 34);
    label(sx, sy - 54, `Summit · ${FUJI.summitM.toLocaleString('en-US')} m`);
  }

  // ------------------------------------------------------------------
  // HUD

  private buildHud(): void {
    const fixed = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(o: T): T => {
      o.setScrollFactor(0);
      o.setDepth(100);
      return o;
    };
    fixed(text(this, 40, 30, `${FUJI.name} · ${FUJI.route}`, 17, PAL.deep, '600'));
    this.clockText = fixed(text(this, 40, 56, '', 14, PAL.muted));
    this.altText = fixed(text(this, VIEW_W - 40, 30, '', 20, PAL.deep, '600').setOrigin(1, 0));
    fixed(text(this, VIEW_W - 40, 58, `Summit ${FUJI.summitM.toLocaleString('en-US')} m`, 13, PAL.muted).setOrigin(1, 0));

    this.hud = fixed(this.add.graphics());
    ['Health', 'Food', 'Water', 'Stamina'].forEach((l, i) => fixed(text(this, 40, 594 + i * 26, l, 12, PAL.muted)));
    this.statusText = fixed(text(this, 40, 568, '', 13, PAL.deep, '600'));
    USE_KEYS.forEach((_, i) => {
      fixed(card(this, 486 + i * 104, 636, 96, 52));
      this.slotTexts.push(fixed(text(this, 534 + i * 104, 662, '', 12, PAL.deep).setOrigin(0.5).setAlign('center')));
    });
    fixed(text(this, VIEW_W - 40, 690, 'A D walk · W jump · Shift sprint · R rest · Esc pause', 12, PAL.muted).setOrigin(1, 1));
    this.toastText = fixed(text(this, VIEW_W / 2, 110, '', 16, PAL.deep, '600').setOrigin(0.5).setAlpha(0));
  }

  private missing(use: Use): number {
    return 100 - { eat: this.body.hunger, drink: this.body.thirst, heal: this.body.health }[use];
  }

  private drawHud(): void {
    const g = this.hud;
    g.clear();
    const b = this.body;
    [b.health, b.hunger, b.thirst, b.stamina].forEach((v, i) => meter(g, 110, 598 + i * 26, 220, 9, v / 100, v < 30 ? PAL.deep : PAL.steel));
    USE_KEYS.forEach(({ key, use, label }, i) => {
      const id = pickItem(this.pack, use, this.missing(use));
      const left = CONSUMABLES.filter((c) => ITEMS[c].use === use).reduce((n, c) => n + (this.pack[c] ?? 0), 0);
      this.slotTexts[i].setText(id ? `${key} · ${label}\n${ITEMS[id].short}  (${left})` : `${key} · ${label}\nnone left`);
    });
    const h = Math.floor(this.minutes / 60) % 24;
    const m = Math.floor(this.minutes % 60);
    const rain = this.isRaining();
    this.clockText.setText(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${rain ? 'Rain' : 'Clear'}`);
    this.altText.setText(`${Math.round(altAt(this.x)).toLocaleString('en-US')} m`);
    const status = [b.wet > 0.5 ? 'Wet' : '', b.hunger < 30 ? 'Hungry' : '', b.thirst < 30 ? 'Thirsty' : '', b.health < 30 ? 'Hurt' : ''].filter(Boolean);
    this.statusText.setText(status.join(' · '));
  }

  private toast(msg: string): void {
    this.toastText.setText(msg).setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 2200, duration: 600 });
  }

  /** Shows a message the first time a condition becomes true. */
  private once(key: string, when: boolean, msg: string): void {
    if (when && !this.shown.has(key)) {
      this.shown.add(key);
      this.toast(msg);
    } else if (!when) this.shown.delete(key);
  }

  // ------------------------------------------------------------------
  // Actions

  private useItem(use: Use): void {
    if (this.paused || this.ended) return;
    const id = pickItem(this.pack, use, this.missing(use));
    if (!id) {
      this.toast({ eat: 'Nothing left to eat.', drink: 'Nothing left to drink.', heal: 'No first-aid kit left.' }[use]);
      return;
    }
    const item = ITEMS[id];
    this.body = applyEffect(this.body, item.effect ?? {}, this.def.trait);
    this.pack[id] = (this.pack[id] ?? 1) - 1;
    this.toast(item.verb ?? item.name);
  }

  private togglePause(): void {
    if (this.ended) return;
    this.paused = !this.paused;
    this.pauseUi?.destroy();
    this.pauseUi = undefined;
    if (!this.paused) return;
    const c = this.add.container().setScrollFactor(0).setDepth(200);
    c.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, PAL.deep, 0.25).setOrigin(0));
    c.add(card(this, 440, 180, 400, 340));
    c.add(text(this, 470, 206, 'Paused', 20, PAL.deep, '600'));
    const items = CONSUMABLES.filter((id) => (this.pack[id] ?? 0) > 0).map((id) => `${ITEMS[id].name} × ${this.pack[id]}`);
    const gear = save.gear.map((id) => ITEMS[id].name);
    c.add(text(this, 470, 246, [...(items.length ? items : ['Nothing left to eat or drink.']), '', gear.length ? `Wearing: ${gear.join(', ')}` : 'No extra gear.'].join('\n'), 14, PAL.deep).setLineSpacing(4));
    c.add(button(this, 470, 450, 160, 40, 'Resume', () => this.togglePause(), { primary: true }));
    c.add(button(this, 650, 450, 160, 40, 'Turn back', () => this.end('turnedBack')));
    this.pauseUi = c;
  }

  private end(how: Ending): void {
    if (this.ended) return;
    this.ended = true;
    this.paused = false;
    this.pauseUi?.destroy();
    this.registry.remove('weather'); // the next climb is a new day

    const lost: Pack = {};
    if (how === 'collapse') {
      for (const id of CONSUMABLES) {
        let n = 0;
        for (let k = 0; k < (this.pack[id] ?? 0); k++) if (Math.random() < 0.5) n++;
        if (n) {
          lost[id] = n;
          this.pack[id] = (this.pack[id] ?? 0) - n;
        }
      }
    }
    save.pack = this.pack;
    persist();

    const result: RunResult = {
      reachedM: Math.round(this.maxAltM),
      summited: how === 'summit',
      rescued: how === 'collapse',
      turnedBack: how === 'turnedBack',
      health: this.body.health,
      hours: (this.minutes - DAY_START_MIN) / 60,
      lost,
    };
    const msg = { summit: `Summit! ${FUJI.summitM.toLocaleString('en-US')} m`, collapse: 'You collapsed. A rescue team carries you down.', turnedBack: 'You turn back and walk down safely.' }[how];
    this.toast(msg);
    this.time.delayedCall(how === 'turnedBack' ? 600 : 1800, () => this.scene.start('Result', { result }));
  }

  private isRaining(): boolean {
    return this.weather.blocks[blockAt(this.minutes)] === 'rain';
  }

  // ------------------------------------------------------------------
  // Loop

  update(_time: number, deltaMs: number): void {
    if (this.paused || this.ended) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    const k = this.keys;
    const startAltM = altAt(this.x);
    const b = this.body;
    const gear = (id: ItemId) => save.gear.includes(id);
    const rain = this.isRaining();
    const hour = this.minutes / 60;
    const dark = hour >= 18.5 || hour < 5;

    const dir = (k.D.isDown ? 1 : 0) - (k.A.isDown ? 1 : 0);
    if (dir) this.facing = dir;
    const sprinting = dir !== 0 && k.SHIFT.isDown && b.stamina > 5;
    const heavy = packWeight(this.pack, save.gear) > packCapacity(this.def.trait) * 0.7;

    // Horizontal: every condition that slows a real hiker slows this one.
    let speed = sprinting ? SPRINT : WALK;
    if (this.def.trait === 'fast') speed *= 1.15;
    if (gear('boots')) speed *= 1.08;
    if (heavy) speed *= 0.85;
    if (b.stamina < 15) speed *= 0.8;
    if (b.health < 30) speed *= 0.8;
    if (rain && !gear('boots')) speed *= 0.92; // slippery
    if (dark && !gear('headlamp')) speed *= 0.75;
    const rise = (this.groundY(this.x) - this.groundY(this.x + dir * 4)) / 4;
    if (this.grounded) speed *= 1 - Phaser.Math.Clamp(rise, 0, 1) * 0.35;
    let dx = dir * speed * dt;
    if (dx !== 0) {
      const nx = Phaser.Math.Clamp(this.x + dx, 20, FUJI.worldW - 20);
      const wall = (this.groundY(this.x) - this.groundY(nx)) / Math.abs(nx - this.x);
      const feet = this.grounded ? this.groundY(this.x) : this.y;
      if (wall > MAX_STEP_SLOPE && this.groundY(nx) < feet - 4) dx = 0;
      else this.x = nx;
    }

    // Vertical.
    const jump = Phaser.Input.Keyboard.JustDown(k.W) || Phaser.Input.Keyboard.JustDown(k.SPACE);
    if (this.grounded && jump) {
      if (b.stamina >= JUMP_COST) {
        this.vy = -JUMP_V * (heavy ? 0.9 : 1) * (b.stamina < 20 ? 0.85 : 1);
        this.grounded = false;
        this.airTop = this.y;
        b.stamina -= JUMP_COST;
      } else this.once('noJump', true, 'Too tired to jump. Rest with R.');
    }
    const gy = this.groundY(this.x);
    if (this.grounded) {
      if (gy > this.y + 14) {
        this.grounded = false; // walked off a ledge
        this.airTop = this.y;
      } else this.y = gy;
    }
    if (!this.grounded) {
      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;
      this.airTop = Math.min(this.airTop, this.y);
      if (this.y >= gy) {
        const dmg = fallDamage(gy - this.airTop, gear('boots'));
        if (dmg > 0) {
          b.health -= dmg;
          this.toast('Ouch. That was a hard landing.');
        }
        this.y = gy;
        this.vy = 0;
        this.grounded = true;
      }
    }

    // Body.
    const resting = this.grounded && dir === 0 && k.R.isDown;
    const activity: Activity = resting ? 'rest' : dir === 0 ? 'stand' : sprinting ? 'sprint' : rise > 0.15 ? 'climb' : 'walk';
    this.body = tickBody(b, { dtSec: dt, gainM: Math.max(0, altAt(this.x) - startAltM), activity, rain, jacket: gear('rainJacket'), hot: !rain && hour >= 10 && hour < 15, altitudeM: altAt(this.x), trait: this.def.trait });
    this.minutes += dt * GAME_MIN_PER_SEC;
    this.maxAltM = Math.max(this.maxAltM, altAt(this.x));

    // Messages.
    for (const s of FUJI.stations) this.once(`st-${s.name}`, Math.abs(this.x - s.x) < 60, `${s.name} · ${s.m.toLocaleString('en-US')} m`);
    this.once('rain', rain, gear('rainJacket') ? 'Rain. Your jacket keeps you dry.' : 'Rain. You are getting wet.');
    this.once('night', dark, gear('headlamp') ? 'Night. You switch on your headlamp.' : 'Night. It is hard to see the trail.');
    this.once('hungry', this.body.hunger < 30, 'You are getting hungry.');
    this.once('thirsty', this.body.thirst < 30, 'You are thirsty.');
    this.once('hurt', this.body.health < 30, 'You are hurt. Rest, eat, or use first aid.');

    if (this.body.health <= 0) this.end('collapse');
    else if (this.x >= FUJI.summitX) this.end('summit');

    // Drawing.
    const targetMove = dir !== 0 && dx !== 0 ? 1 : 0;
    this.move += (targetMove - this.move) * Math.min(1, dt * 10);
    this.phase += Math.abs(dx) / 13;
    drawHiker(this.hikerGfx, this.def, { phase: this.phase, move: this.move, airborne: !this.grounded, vy: this.vy, sitting: resting });
    this.hikerGfx.setPosition(this.x, this.y).setScale(this.facing * this.def.scale, this.def.scale);

    const cam = this.cameras.main;
    const lift = Math.max(0, this.camStartY - cam.scrollY);
    for (const c of this.groundChunks) c.g.setVisible(c.x1 > cam.scrollX && c.x0 < cam.scrollX + VIEW_W);
    for (const r of this.ridges) updateRidge(r, cam.scrollX, lift);
    this.peakGfx.setPosition(PEAK_X - cam.scrollX * PEAK_PARALLAX, PEAK_Y + lift * PEAK_PARALLAX);
    for (const [i, c] of this.clouds.entries()) {
      c.x -= dt * (6 + i * 2);
      if (c.x < -200) c.x = VIEW_W + 40;
    }

    this.rainGfx.clear();
    if (rain) {
      this.rainGfx.lineStyle(1.5, PAL.steel, 0.45);
      for (const d of this.drops) {
        d.y += 520 * dt;
        d.x -= 90 * dt;
        if (d.y > VIEW_H) {
          d.y = -10;
          d.x = Math.random() * (VIEW_W + 100);
        }
        this.rainGfx.lineBetween(d.x, d.y, d.x - 3, d.y + 12);
      }
    }
    const dusk = Phaser.Math.Clamp((hour - 17.5) / 1.5, 0, 1);
    this.night.setAlpha(dusk * (gear('headlamp') ? 0.3 : 0.55) + (rain ? 0.05 : 0));
    this.drawHud();
  }
}
