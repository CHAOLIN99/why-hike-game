import Phaser from 'phaser';
import { drawHiker, HIKERS, type HikerDef } from '../art/hiker';
import { drawDoor } from '../art/hut';
import { drawItemIcon } from '../art/icons';
import { fbm, mulberry32 } from '../art/noise';
import { PAL } from '../art/palette';
import { sound } from '../audio/sound';
import { drawPeak, PEAKS } from '../art/peaks';
import { makeCloud, makeRidge, updateRidge, type Ridge } from '../art/scenery';
import { amsSpeed, applyEffect, helps, feetSpeed, feltAltitude, freshBody, GAME_MIN_PER_SEC, HEADACHE, HUT_REST_MIN, HYPOTHERMIA, OVERHEAT, land, restInHut, severeAms, SHIVER, summitMeal, SICK, sleepAtStop, tickBody, traitJump, traitSpeed, WAKE_HOUR, WARM_BAND, warmIndoors, warmthSpeed, type Activity, type Body } from '../game/body';
import { altAt, descentStop, hutPrice, mountain, nightPrice, turnBackStop, type Mountain, type MountainId, type Stop } from '../game/mountains';
import { CONSUMABLES, fits, ITEMS, packCapacity, packWeight, pickItem, refillBottles, type ItemId, type Pack, type Use } from '../game/items';
import { breath } from '../game/breath';
import { fade, shuffleThings } from '../game/shuffle';
import { topNeed, type NeedAct } from '../game/needs';
import { dimAlpha, SNOOZE_MIN, windDown, WIND_DOWN_MIN } from '../game/winddown';
import { placeEvents, trailEvent, type EventId, type Trail } from '../game/events';
import type { RunResult } from '../game/run';
import { save } from '../game/save';
import { blockAt, rollWeather, weatherHere, weatherSpeed, type DayWeather, type Sky } from '../game/weather';
import { button, card, coins, keyHint, meter, text } from '../ui/widgets';
import { HutInterior, type Spot } from './HutInterior';
import { TrailLife } from './TrailLife';

// Layouts are drawn for 1280 px; a wider screen widens the game (main.ts), so full-width
// things use the real width and menus sit in the middle.
const VIEW_W = 1280;
const VIEW_H = 720;
const START_Y = 600;

// Movement tuning (px, px/s, px/s²).
// A steady hiking pace: the full Fuji ascent takes about 7 in-game hours.
const WALK = 85;
const SPRINT = 135;
const JUMP_V = 540;
const GRAVITY = 1500;
const JUMP_COST = 8;
const GROUND_CHUNK = 1000;

const PEAK_Y = 560;
const PEAK_PARALLAX = 0.04;

const DAY_START_MIN = 6 * 60;
const isDark = (hour: number) => hour >= 18.5 || hour < 5;
/** A rest plays out in game time, fast enough that its half hour takes 5 s. */
const REST_MIN_PER_SEC = 6;
/** Seconds the hiker is shown asleep before morning. */
const NIGHT_SEC = 6;

/** A camp's tent door, or an Alpine refuge's, sits this far right of the station's x. */
const DOOR_DX = 40;
/** Fuji huts: half-width, wall height, and how far each door sits in from the end. */
const HUT_HALF = 150;
const HUT_H = 130;
const HUT_DOOR_IN = 22;

const USE_KEYS: { key: 'Q' | 'E' | 'F' | 'G'; use: Use }[] = [
  { key: 'Q', use: 'eat' },
  { key: 'E', use: 'drink' },
  { key: 'F', use: 'heal' },
  { key: 'G', use: 'meds' },
];

interface Rise {
  x: number;
  w: number;
  h: number;
}

type Ending = 'summit' | 'turnedBack';

export class ClimbScene extends Phaser.Scene {
  /** One forecast per day of the climb; day 1 is the one shown at base camp. */
  private days: DayWeather[] = [];
  /** Highest point since the last night's sleep, for "climb high, sleep low". */
  private dayMaxM = 0;
  private m!: Mountain;
  private def!: HikerDef;
  private rises: Rise[] = [];
  private ridges: Ridge[] = [];
  private groundChunks: { g: Phaser.GameObjects.Graphics; x0: number; x1: number }[] = [];
  private clouds: Phaser.GameObjects.Graphics[] = [];
  private peakGfx!: Phaser.GameObjects.Graphics;
  private hikerGfx!: Phaser.GameObjects.Graphics;
  /** The breathing guide over a resting hiker, and real seconds of the rest so far. */
  private breathGfx!: Phaser.GameObjects.Graphics;
  /** Darkens the trail as the session winds down; menus stay above it. */
  private dim!: Phaser.GameObjects.Rectangle;
  private breathText!: Phaser.GameObjects.Text;
  private restSec = 0;
  private life!: TrailLife;
  /** The pill behind the need line. */
  private hud!: Phaser.GameObjects.Graphics;
  private rainGfx!: Phaser.GameObjects.Graphics;
  private night!: Phaser.GameObjects.Rectangle;
  private fog!: Phaser.GameObjects.Rectangle;
  private sun!: Phaser.GameObjects.Arc;
  private clockText!: Phaser.GameObjects.Text;
  private altText!: Phaser.GameObjects.Text;
  /** The one need shown on the trail, only when something needs care; tapping it helps. */
  private needText!: Phaser.GameObjects.Text;
  private bagUi?: Phaser.GameObjects.Container;
  /** On a phone the bag shows one part at a time, so its words can be large. */
  private bagTab: 'items' | 'feel' | 'gear' = 'items';
  private toastText!: Phaser.GameObjects.Text;
  private pauseUi?: Phaser.GameObjects.Container;
  private hutUi?: Phaser.GameObjects.Container;
  /** A rest or a night under way at a hut or camp: the panel is closed while it plays out, so it can't be stacked. */
  private stay?: { st: Stop; from: Body; fromMin: number; elapsed: number; night: boolean; ui: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text; dream?: Phaser.GameObjects.Text };
  /** One simple thing to picture each night in a bunk or tent (cognitive shuffling), never the same twice in a row. */
  private dreams = shuffleThings(Math.random);
  private nights = 0;
  private eventUi?: Phaser.GameObjects.Container;
  /** Encounters still ahead on this climb, nearest first. */
  private encounters: { x: number; id: EventId }[] = [];
  /** Inside a hut: the room the hiker walks in, and the hut it belongs to. */
  private room?: { st: Stop; ui: HutInterior };
  private doorPrompt!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private body: Body = freshBody();
  private pack: Pack = {};
  /** Water bottles brought from base camp: what a camp crew fills back up. */
  private bottles = 0;
  private x = 120;
  private y = 0;
  private vy = 0;
  private grounded = true;
  private airTop = 0;
  private facing = 1;
  private phase = 0;
  private move = 0;
  private minutes = DAY_START_MIN;
  private maxAltM = 0;
  private camStartY = 0;
  private drops: { x: number; y: number }[] = [];
  private shown = new Set<string>();
  private paused = false;
  /** Sitting down: toggled with R, ended by R or by walking or jumping. */
  private resting = false;
  /** Wearing the down jacket: toggled with L. */
  private layers = false;
  private lastStep = 0;
  private ended = false;
  /** Reached the top: now the way down to the highest hut or camp. */
  private summited = false;
  /** Turning back: the x where the walk down ends. */
  private backTo?: number;
  /** On-screen buttons on a touch screen: Sprint is held, Jump is one press. */
  private touchSprint = false;
  private jumpQueued = false;

  constructor() {
    super('Climb');
  }

  init(data: { weather: DayWeather; mountainId: MountainId }): void {
    this.days = [data.weather];
    this.m = mountain(data.mountainId);
    this.def = HIKERS[save.hiker];
    this.pack = { ...save.pack };
    this.bottles = save.pack.water ?? 0;
    this.encounters = placeEvents(this.m, Date.now(), this.bottles);
    this.body = freshBody(this.m.acclimatizedM);
    Object.assign(this, { rises: [], ridges: [], groundChunks: [], clouds: [], drops: [], shown: new Set<string>() });
    Object.assign(this, { x: 120, vy: 0, grounded: true, facing: 1, phase: 0, move: 0, minutes: DAY_START_MIN, maxAltM: this.m.startM, dayMaxM: this.m.startM, paused: false, ended: false, summited: false, backTo: undefined, resting: false, layers: false, lastStep: 0, touchSprint: false, jumpQueued: false, restSec: 0, room: undefined, bagUi: undefined });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PAL.bg);
    this.buildRises();
    this.y = this.groundY(this.x);

    this.sun = this.add.circle(this.scale.width - 180, 140, 34, PAL.sun, PAL.sunAlpha).setScrollFactor(0);
    this.peakGfx = drawPeak(this, PEAKS[this.m.peak], 330);
    for (let i = 0; i < 4; i++) this.clouds.push(makeCloud(this, 140 + i * 330, 110 + (i % 2) * 70, 70 + (i % 3) * 30));
    // Routes that start on the glacier are ringed by snow-covered ranges; on moraine, the nearer one is rock.
    const snow = this.m.startM >= (this.m.snowM ?? Infinity);
    this.ridges.push(makeRidge(this, { y: 500, amp: 110, period: 1600, alpha: 0.22, factor: 0.08, seed: 3, viewW: this.scale.width, shape: this.m.land.backdrop, snow }));
    // The savanna lies far below; nearer, Kilimanjaro's own foothills.
    const near = this.m.land.backdrop === 'savanna' ? 'foothills' : this.m.land.backdrop;
    this.ridges.push(makeRidge(this, { y: 520, amp: 130, period: 1100, alpha: 0.32, factor: 0.2, seed: 8, viewW: this.scale.width, shape: near, snow: snow && this.m.land.rock !== 'moraine' }));

    this.buildGround();
    this.buildStops();
    this.life = new TrailLife(this, {
      worldW: this.m.worldW,
      groundY: (x) => this.groundY(x),
      altAt: (x) => this.alt(x),
      huts: this.m.stops.filter((st) => this.across(st)).map((st) => {
        const [left, right] = this.hutDoors(st);
        return { left, right };
      }),
      camps: this.m.stops.filter((st) => st.kind !== 'landmark' && !this.across(st)).map((st) => st.x),
      clear: this.m.stops.map((st) => ({ x: st.x, r: this.across(st) ? HUT_HALF + 60 : 130 })),
      treelineM: this.m.treelineM,
      shrublineM: this.m.shrublineM,
      snowM: this.m.snowM ?? Infinity,
      land: this.m.land,
      greetings: this.m.greetings,
    });
    this.hikerGfx = this.add.graphics().setDepth(10);
    this.breathGfx = this.add.graphics().setDepth(11);
    this.dim = this.add.rectangle(0, 0, this.scale.width, VIEW_H, PAL.deep).setOrigin(0).setScrollFactor(0).setDepth(150).setAlpha(0);
    this.breathText = text(this, 0, 0, '', 12, PAL.muted).setOrigin(0.5).setDepth(11);

    this.rainGfx = this.add.graphics().setScrollFactor(0).setDepth(80);
    for (let i = 0; i < 140; i++) this.drops.push({ x: Math.random() * this.scale.width, y: Math.random() * VIEW_H });
    this.night = this.add.rectangle(0, 0, this.scale.width, VIEW_H, PAL.deep).setOrigin(0).setScrollFactor(0).setDepth(90).setAlpha(0);
    // Under the hiker: in a whiteout you still see yourself, not the trail ahead.
    this.fog = this.add.rectangle(0, 0, this.scale.width, VIEW_H, PAL.card).setOrigin(0).setScrollFactor(0).setDepth(9).setAlpha(0);
    this.buildHud();

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,LEFT,RIGHT,SPACE,SHIFT,R,L,Q,E,F,G,B,ESC,TAB') as Record<string, Phaser.Input.Keyboard.Key>;
    this.keys.S.on('down', () => this.toggleHut());
    this.keys.R.on('down', () => this.toggleSit());
    this.keys.L.on('down', () => this.toggleJacket());
    this.keys.B.on('down', () => this.toggleBag());
    // main.ts has already toggled the sound by the time Phaser reads the key: say which way it went.
    // Queued from the key event: Phaser forgets a press that goes down and up within one slow frame.
    for (const key of ['W', 'UP', 'SPACE']) kb.on(`keydown-${key}`, (e: KeyboardEvent) => { if (!e.repeat && !this.paused && !this.room) this.jumpQueued = true; });
    kb.on('keydown-M', () => this.toast(save.muted ? 'Sound off. M turns it back on.' : 'Sound on.'));
    // Even a quick tap on A or D gets the hiker up (key-down and key-up can fall between frames).
    for (const key of ['A', 'D', 'LEFT', 'RIGHT'] as const) this.keys[key].on('down', () => (this.resting = false));
    for (const u of USE_KEYS) this.keys[u.key].on('down', () => this.useItem(u.use));
    this.keys.ESC.on('down', () => this.togglePause());
    this.keys.TAB.on('down', () => this.togglePause());

    const cam = this.cameras.main;
    const top = this.groundY(this.m.worldW);
    cam.setBounds(0, top - 600, this.m.worldW, this.groundBottom() - top);
    this.hikerGfx.setPosition(this.x, this.y);
    cam.startFollow(this.hikerGfx, true, 0.08, 0.08, -160, 150);
    cam.preRender();
    this.camStartY = cam.scrollY;
    this.toast(`${this.m.route}, ${this.m.startM.toLocaleString('en-US')} m. ${{ sun: 'Clear skies.', rain: 'It is raining.', wind: 'It is windy.', fog: 'It is foggy.', storm: 'A storm is blowing.' }[this.days[0].blocks[0]]}`);
  }

  private toggleSit(): void {
    if (this.bagUi) return;
    if (this.stay) return this.toggleHut();
    // No time passes in a hut's room, so sitting there means the table's rest (S is for the bunks).
    if (this.room) {
      const spot = this.room.ui.spot();
      return !this.hutUi && spot === 'table' ? this.useSpot(spot) : undefined;
    }
    if (this.paused || this.ended || !this.grounded) return;
    this.resting = !this.resting;
    sound.sfx('rustle');
    this.toast(this.resting ? 'You sit down to rest. Breathe along with the circle; walk or sit again to get up.' : 'You get up.');
  }

  /** A slow-breathing pacer over the hiker while resting: follow the circle as it grows and shrinks. */
  private drawBreath(sec: number): void {
    const g = this.breathGfx.clear();
    this.breathText.setVisible(sec > 0);
    if (!sec) return;
    const { full, inhale } = breath(sec);
    const y = this.y - 118;
    g.fillStyle(PAL.card, 0.55).fillCircle(this.x, y, 8 + 20 * full);
    g.lineStyle(1.5, PAL.steel, 0.7).strokeCircle(this.x, y, 8 + 20 * full);
    this.breathText.setText(inhale ? 'breathe in' : 'breathe out').setPosition(this.x, y + 40);
  }

  private toggleJacket(): void {
    // The bag stops time, but the jacket can still go on or off from it.
    if ((this.paused && !this.bagUi) || this.ended) return;
    if (!save.gear.includes('downJacket')) return this.toast('No down jacket. Buy one at base camp.');
    this.layers = !this.layers;
    sound.sfx('rustle');
    this.toast(this.layers ? 'You put on your down jacket.' : 'You take off your down jacket.');
  }

  private alt(x: number): number {
    return altAt(this.m, x);
  }

  private groundBottom(): number {
    return START_Y + (this.m.summitM - this.m.startM) * this.m.pxPerM + 900;
  }

  private buildRises(): void {
    const rnd = mulberry32(7);
    // Rises get more frequent and taller towards the top, and stay clear of the station huts.
    // Each is 3–4× wider than tall, so it can always be walked up (max slope about 0.5).
    for (let x = 600; x < this.m.summitX - 300; ) {
      const t = x / this.m.worldW;
      const h = 30 + rnd() * 30 + t * 30;
      if (this.m.stops.every((s) => Math.abs(s.x - x) > 400)) {
        const w = h * (3 + rnd());
        // A rise must end before the summit, or the top of the mountain sits in a dip after it.
        if (x + w < this.m.summitX - 100) this.rises.push({ x, w, h });
      }
      x += 700 - t * 380 + rnd() * 300;
    }
  }

  private baseY(x: number): number {
    return START_Y - (this.alt(x) - this.m.startM) * this.m.pxPerM + (fbm(x / 160, 0.5, 3, 3) - 0.5) * 22;
  }

  private groundY(x: number): number {
    let y = this.baseY(x);
    for (const r of this.rises) {
      const d = (x - r.x) / r.w;
      if (Math.abs(d) < 1) y -= r.h * (0.5 + 0.5 * Math.cos(Math.PI * d));
    }
    return y;
  }

  // Graphics are re-triangulated every frame, so the 20,000 px trail is split into
  // chunks and only the ones on screen are drawn (matters on machines without a GPU).
  private buildGround(): void {
    for (let x0 = 0; x0 < this.m.worldW; x0 += GROUND_CHUNK) {
      const x1 = Math.min(x0 + GROUND_CHUNK, this.m.worldW);
      const surface: Phaser.Types.Math.Vector2Like[] = [];
      for (let x = x0; x <= x1; x += 4) surface.push({ x, y: this.groundY(x) });
      const g = this.add.graphics().setDepth(5);
      for (const [offset, alpha] of [[0, 0.45], [30, 0.35], [80, 0.35]]) {
        g.fillStyle(PAL.sky, alpha);
        g.fillPoints([...surface.map((p) => ({ x: p.x, y: p.y + offset })), { x: x1, y: this.groundBottom() }, { x: x0, y: this.groundBottom() }], true);
      }
      // Snow and glacier lie on top of the ground above the snowline.
      const snowM = this.m.snowM;
      const snow = snowM === undefined ? [] : surface.filter((p) => this.alt(p.x) >= snowM);
      if (snow.length > 1) {
        g.fillStyle(PAL.card, 1);
        g.fillPoints([...snow, ...snow.map((p) => ({ x: p.x, y: p.y + 14 })).reverse()], true);
      }
      g.lineStyle(3, PAL.steel, 1);
      g.strokePoints(surface, false);
      this.groundChunks.push({ g, x0, x1 });
    }
  }

  /**
   * A Fuji mountain hut: a long lodge across the trail, dug into the slope on a stone
   * footing, a row of windows, stones weighing the roof against the wind, and a curtained
   * door at each end: you go in one side and out the other.
   */
  private drawHut(g: Phaser.GameObjects.Graphics, st: Stop, y: number, rnd: () => number): void {
    if (this.m.id !== 'fuji') return this.drawAlpineHut(g, st, y);
    const x0 = st.x - HUT_HALF;
    const x1 = st.x + HUT_HALF;
    const top = y - HUT_H;
    g.fillStyle(PAL.steel, 0.35);
    g.fillRect(x0 - 6, y - 6, x1 - x0 + 12, 24);
    g.fillStyle(PAL.card, 1);
    g.fillRect(x0, top, x1 - x0, HUT_H);
    g.lineStyle(1, PAL.sky, 0.8);
    for (let x = x0 + 16; x < x1; x += 16) g.lineBetween(x, top, x, y);
    for (let x = x0 + 64; x <= x1 - 92; x += 52) {
      g.fillStyle(PAL.sky, 0.7);
      g.fillRect(x, top + 30, 28, 26);
      g.lineStyle(1.5, PAL.steel, 1);
      g.strokeRect(x, top + 30, 28, 26);
      g.lineBetween(x + 14, top + 30, x + 14, top + 56);
    }
    g.lineStyle(1.5, PAL.steel, 1);
    g.strokeRect(x0, top, x1 - x0, HUT_H);
    g.fillStyle(PAL.steel, 1);
    g.fillPoints([{ x: x0 - 14, y: top }, { x: x1 + 14, y: top }, { x: x1 + 4, y: top - 18 }, { x: x0 - 4, y: top - 18 }], true);
    g.fillStyle(PAL.deep, 0.85);
    for (let x = x0 + 8; x < x1; x += 18 + rnd() * 12) g.fillCircle(x, top - 21, 3.5 + rnd() * 2.5);
    for (const dx of this.hutDoors(st)) drawDoor(g, dx, y, 34, 92, true);
    g.lineStyle(2, PAL.steel, 1);
    g.lineBetween(x1 + 22, y - 12, x1 + 50, y - 12);
    g.lineBetween(x1 + 26, y - 12, x1 + 26, y);
    g.lineBetween(x1 + 46, y - 12, x1 + 46, y);
  }

  /** Only Fuji's long station huts stand across the trail; a refuge or camp sits beside it. */
  private across(st: Stop): boolean {
    return st.kind === 'hut' && this.m.id === 'fuji';
  }

  /** The way down ends at the highest stop's door: for a Fuji hut, the upper one, where a blocking hut stops you. */
  private descentEndX(): number {
    return this.doors(descentStop(this.m)).at(-1)!;
  }

  /** Where a stop's doors are, left to right: none at a landmark. */
  private doors(st: Stop): number[] {
    return this.across(st) ? this.hutDoors(st) : st.kind !== 'landmark' ? [st.x + DOOR_DX] : [];
  }

  /** A hut's two doors (x), near each end. */
  private hutDoors(st: Stop): [number, number] {
    return [st.x - HUT_HALF + HUT_DOOR_IN, st.x + HUT_HALF - HUT_DOOR_IN];
  }

  /**
   * An Alpine refuge: a stone ground floor, a wooden upper floor with small shuttered
   * windows, and a steep gable roof that sheds snow.
   */
  private drawAlpineHut(g: Phaser.GameObjects.Graphics, st: Stop, y: number): void {
    // Two storeys well above a hiker's height, so the door is a real door.
    const x0 = st.x - 80;
    const x1 = st.x + 80;
    g.fillStyle(PAL.sky, 1);
    g.fillRect(x0, y - 56, x1 - x0, 56);
    g.fillStyle(PAL.steel, 0.5);
    for (let row = 0; row < 6; row++) for (let x = x0 + 4 + (row % 2) * 9; x < x1 - 8; x += 18) g.fillRoundedRect(x, y - 53 + row * 9, 14, 6, 2);
    g.fillStyle(PAL.card, 1);
    g.fillRect(x0, y - 112, x1 - x0, 56);
    g.lineStyle(1.5, PAL.deep, 1);
    g.strokeRect(x0, y - 112, x1 - x0, 112);
    g.lineBetween(x0, y - 56, x1, y - 56);
    g.fillStyle(PAL.deep, 0.85);
    for (const wx of [x0 + 16, st.x - 26]) g.fillRect(wx, y - 102, 18, 16);
    g.fillStyle(PAL.steel, 1);
    g.fillTriangle(x0 - 12, y - 112, x1 + 12, y - 112, st.x, y - 176);
    g.strokeTriangle(x0 - 12, y - 112, x1 + 12, y - 112, st.x, y - 176);
    drawDoor(g, st.x + DOOR_DX, y, 30, 84, false);
  }

  /** A crew camp: three tents, the nearest with an open door, and a flag. Dark edges keep them clear on snow. */
  private drawCamp(g: Phaser.GameObjects.Graphics, st: Stop, y: number): void {
    // A tent stands about two-thirds of a hiker's height.
    for (const [dx, fill] of [[-80, PAL.sky], [-18, PAL.steel], [DOOR_DX, PAL.card]] as const) {
      const x = st.x + dx;
      g.fillStyle(fill, 1);
      g.fillTriangle(x - 32, y, x + 32, y, x, y - 48);
      g.lineStyle(2, PAL.deep, 1);
      g.strokeTriangle(x - 32, y, x + 32, y, x, y - 48);
    }
    g.fillStyle(PAL.deep, 0.85);
    g.fillTriangle(st.x + DOOR_DX - 12, y, st.x + DOOR_DX + 12, y, st.x + DOOR_DX, y - 28);
    g.lineStyle(2, PAL.deep, 1);
    g.lineBetween(st.x + 80, y, st.x + 80, y - 44);
    g.fillStyle(PAL.sky, 1);
    g.fillTriangle(st.x + 80, y - 44, st.x + 96, y - 39, st.x + 80, y - 34);
  }

  /** A landmark you pass: a stone cairn and a sign. */
  private drawCairn(g: Phaser.GameObjects.Graphics, st: Stop, y: number): void {
    g.fillStyle(PAL.steel, 1);
    [[0, 6, 12], [-3, 17, 9], [2, 26, 7], [0, 33, 5]].forEach(([dx, dy, r]) => g.fillEllipse(st.x + dx, y - dy, r * 2.2, r * 1.4));
    g.lineStyle(2, PAL.deep, 1);
    g.lineBetween(st.x + 30, y, st.x + 30, y - 30);
    g.fillStyle(PAL.card, 1);
    g.fillRect(st.x + 18, y - 40, 26, 12);
    g.strokeRect(st.x + 18, y - 40, 26, 12);
  }

  private buildStops(): void {
    const g = this.add.graphics().setDepth(6);
    const label = (x: number, y: number, s: string) => text(this, x, y, s, 12, PAL.muted).setOrigin(0.5, 1).setDepth(6);
    const rnd = mulberry32(11);
    for (const st of this.m.stops) {
      const y = this.groundY(st.x);
      if (st.kind === 'hut') this.drawHut(g, st, y, rnd);
      else if (st.kind === 'camp') this.drawCamp(g, st, y);
      else this.drawCairn(g, st, y);
      label(st.x, y - (this.across(st) ? HUT_H + 34 : st.kind === 'hut' ? 186 : 80), `${st.name} · ${st.m.toLocaleString('en-US')} m`); // above the hut's roof
    }
    const sx = this.m.summitX + 40;
    const sy = this.groundY(sx);
    g.lineStyle(2, PAL.deep, 1);
    g.lineBetween(sx, sy, sx, sy - 46);
    g.fillStyle(PAL.accent, 1);
    g.fillTriangle(sx, sy - 46, sx + 18, sy - 40, sx, sy - 34);
    g.lineStyle(1.2, PAL.deep, 1);
    g.strokeTriangle(sx, sy - 46, sx + 18, sy - 40, sx, sy - 34);
    label(sx, sy - 84, `${this.m.summitName} · ${this.m.summitM.toLocaleString('en-US')} m`); // above the tallest hiker's head
  }

  private buildHud(): void {
    const fixed = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(o: T): T => {
      o.setScrollFactor(0);
      o.setDepth(100);
      return o;
    };
    // On a phone the whole game is drawn at about half size: text and controls grow to stay readable.
    const touch = this.sys.game.device.input.touch;
    const phone = touch && Math.min(screen.width, screen.height) < 500;
    fixed(text(this, 40, 26, `${this.m.name} · ${this.m.route}`, phone ? 24 : 17, PAL.deep, '600'));
    this.clockText = fixed(text(this, 40, phone ? 60 : 56, '', phone ? 20 : 14, PAL.muted));
    this.altText = fixed(text(this, this.scale.width - 40, 26, '', phone ? 28 : 20, PAL.deep, '600').setOrigin(1, 0));
    if (!phone) fixed(text(this, this.scale.width - 40, 58, `Summit ${this.m.summitM.toLocaleString('en-US')} m`, 13, PAL.muted).setOrigin(1, 0));

    // No meters on the trail: a calm walk stays clear, and one line asks for care when it is needed.
    this.hud = fixed(this.add.graphics());
    this.needText = fixed(text(this, 40, phone ? 656 : 662, '', phone ? 30 : touch ? 20 : 17, PAL.deep, '600').setOrigin(0, 0.5).setPadding(phone ? 26 : 18, phone ? 18 : 12).setWordWrapWidth(phone ? 740 : 560).setVisible(false).setInteractive({ cursor: 'pointer' }));
    this.needText.on('pointerup', () => this.actOnNeed());
    // A pressable card: the action buttons on a touch screen.
    const pad = (x: number, y: number, w: number, h: number, down: () => void, up?: () => void) => {
      fixed(card(this, x, y, w, h));
      const zone = fixed(this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ cursor: 'pointer' }));
      zone.on('pointerdown', down);
      if (up) zone.on('pointerup', up).on('pointerout', up);
    };
    // Shown for the first moments of a climb, then gone: the pause menu keeps the full list.
    const hint = (t: Phaser.GameObjects.Text) => this.tweens.add({ targets: fixed(t), alpha: 0, delay: 9000, duration: 1500 });
    if (touch) {
      const dx = this.scale.width - VIEW_W; // the thumb buttons keep to the right edge
      const label = (x: number, y: number, s: string) => fixed(text(this, x, y, s, phone ? 18 : 14, PAL.deep, '600').setOrigin(0.5));
      const act = phone ? { x: 920 + dx, y: 88, w: 100, h: 92, gap: 108 } : { x: 972 + dx, y: 556, w: 84, h: 56, gap: 92 };
      for (const [i, name, fn] of [[-1, 'Bag', () => this.toggleBag()], [0, 'Sit', () => this.toggleSit()], [1, 'Jacket', () => this.toggleJacket()], [2, 'Pause', () => this.togglePause()]] as const) {
        pad(act.x + i * act.gap, act.y, act.w, act.h, fn);
        label(act.x + i * act.gap + act.w / 2, act.y + act.h / 2, name);
      }
      const move = phone ? { y: 606, h: 100, sprint: [828 + dx, 196], jump: [1040 + dx, 200] } : { y: 628, h: 70, sprint: [970 + dx, 130], jump: [1110 + dx, 130] };
      const [sx, sw] = move.sprint;
      const [jx, jw] = move.jump;
      pad(sx, move.y, sw, move.h, () => (this.touchSprint = true), () => (this.touchSprint = false));
      label(sx + sw / 2, move.y + move.h / 2, 'Sprint (hold)');
      pad(jx, move.y, jw, move.h, () => (this.jumpQueued = true));
      label(jx + jw / 2, move.y + move.h / 2, 'Jump');
      hint(text(this, 40, phone ? 112 : 92, 'Hold left or right\nof your hiker to walk', phone ? 22 : 15, PAL.muted).setLineSpacing(2));
    } else hint(text(this, 40, 80, 'A D / ← → walk · W / ↑ jump · Shift sprint · R sit / stand · B bag · L jacket · M sound · Esc pause', 13, PAL.muted)); // on the pale sky, not the green ground
    this.toastText = fixed(text(this, this.scale.width / 2, phone ? 216 : 110, '', phone ? 24 : 16, PAL.deep, '600').setOrigin(0.5).setAlign('center').setWordWrapWidth(phone ? 760 : 900).setAlpha(0));
    this.doorPrompt = text(this, 0, 0, '', phone ? 20 : 13, PAL.deep, '600').setOrigin(0.5, 1).setDepth(20).setVisible(false).setPadding(phone ? 24 : 10).setInteractive({ cursor: 'pointer' });
    this.doorPrompt.on('pointerup', () => this.toggleHut());
  }

  private missing(use: Use): number {
    return use === 'meds' ? this.body.ams : 100 - { eat: this.body.hunger, drink: this.body.thirst, heal: this.body.health }[use];
  }

  private drawHud(): void {
    const h = Math.floor(this.minutes / 60) % 24;
    const m = Math.floor(this.minutes % 60);
    const sky = this.sky();
    const names = [sky.hot ? 'Hot sun' : '', sky.rain ? 'Rain' : '', sky.snow ? 'Snow' : '', sky.wind ? 'Wind' : '', sky.fog ? 'Fog' : '', sky.whiteout ? 'Whiteout' : '', sky.cold ? 'Cold' : ''].filter(Boolean);
    this.clockText.setText(`Day ${Math.floor(this.minutes / 1440) + 1} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${names.length ? names.join(' · ') : 'Clear'}`);
    this.altText.setText(`${Math.round(this.alt(this.x)).toLocaleString('en-US')} m`);

    const g = this.hud;
    g.clear();
    const need = this.need();
    this.needText.setVisible(!!need);
    if (!need) return;
    const verb: Record<NeedAct, [string, string]> = { eat: ['Q', 'eat'], drink: ['E', 'drink'], heal: ['F', 'use first aid'], meds: ['G', 'take medicine'], jacketOn: ['L', 'put on your jacket'], jacketOff: ['L', 'take off your jacket'], sit: ['R', 'sit and rest'] };
    const how = need.act ? (keyHint('k') ? `${verb[need.act][0]} · ${verb[need.act][1]}` : `tap to ${verb[need.act][1]}`) : need.advice;
    this.needText.setText(`${need.title} · ${how}`);
    const r = this.needText.getBounds();
    g.fillStyle(PAL.card, 0.94);
    g.fillRoundedRect(r.x, r.y, r.width, r.height, Math.min(r.height / 2, 28));
    g.lineStyle(1.5, need.act ? PAL.steel : PAL.sky, 1);
    g.strokeRoundedRect(r.x, r.y, r.width, r.height, Math.min(r.height / 2, 28));
  }

  private need() {
    return topNeed(this.body, { has: (u) => !!pickItem(this.pack, u, this.missing(u)), ownsJacket: save.gear.includes('downJacket'), wearing: this.layers, resting: this.resting });
  }

  private actOnNeed(): void {
    const act = this.need()?.act;
    if (act === 'jacketOn' || act === 'jacketOff') this.toggleJacket();
    else if (act === 'sit') this.toggleSit();
    else if (act) this.useItem(act);
  }

  /** Everything the hiker feels, for the bag's list. */
  private conditions(): string[] {
    const b = this.body;
    return [b.wet > 0.5 ? 'Wet' : '', b.hunger < 30 ? 'Hungry' : '', b.thirst < 30 ? 'Thirsty' : '', b.health < 30 ? 'Hurt' : '', severeAms(b.ams, this.alt(this.x)) ? 'HAPE / HACE' : b.ams >= SICK ? 'Altitude sick' : b.ams >= HEADACHE ? 'Headache' : '', b.warmth < HYPOTHERMIA ? 'Hypothermia' : b.warmth < SHIVER ? 'Shivering' : b.warmth > OVERHEAT ? 'Overheating' : '', b.blisters ? 'Blisters' : '', b.sprain ? 'Sprained ankle' : '', b.frostbite > 0 ? 'Frostbite' : '', b.stomachBug ? 'Stomach bug' : ''].filter(Boolean);
  }

  private toast(msg: string): void {
    // A key letter like "(E)" means nothing to a finger.
    this.toastText.setText(keyHint('k') ? msg : msg.replace(/ \([A-Z]\)/g, '')).setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 2200, duration: 600 });
  }

  /** Shows a message when a condition becomes true: again each time it turns true, or with `again` false only once a climb. */
  private once(key: string, when: boolean, msg: string, again = true): void {
    if (when && !this.shown.has(key)) {
      this.shown.add(key);
      this.toast(msg);
    } else if (!when && again) this.shown.delete(key);
  }

  private useItem(use: Use): void {
    // A hut's room pauses the trail, but you can still eat and drink there, outside its menus.
    const inRoom = this.room && !this.hutUi && !this.stay && !this.bagUi;
    if ((this.paused && !inRoom) || this.ended) return;
    const id = pickItem(this.pack, use, this.missing(use));
    if (!id) {
      this.toast({ eat: 'Nothing left to eat.', drink: 'Nothing left to drink.', heal: 'No first-aid kit left.', meds: 'No altitude medicine left.' }[use]);
      return;
    }
    this.consume(id);
  }

  private consume(id: ItemId): void {
    if (!this.pack[id]) return;
    const item = ITEMS[id];
    if (!helps(this.body, item.effect ?? {}, this.def.trait)) {
      this.toast({ eat: 'You are not hungry right now.', drink: 'You are not thirsty right now.', heal: 'You feel fine. Save the kit for later.', meds: 'No altitude sickness to ease.' }[item.use!]);
      return;
    }
    this.body = applyEffect(this.body, item.effect ?? {}, this.def.trait);
    sound.sfx(item.use === 'meds' ? 'heal' : item.use!);
    this.pack[id] = (this.pack[id] ?? 1) - 1;
    this.toast(item.verb ?? item.name);
    this.drawHud();
  }

  /** B, or the Bag card: everything carried, each item used on its own. Out on the trail, time stops while it is open. */
  private toggleBag(): void {
    if (this.bagUi) {
      this.bagUi.destroy();
      this.bagUi = undefined;
      if (!this.room) this.paused = false;
      return;
    }
    if (this.ended || this.stay || this.hutUi || this.eventUi || (this.paused && !this.room)) return;
    if (!this.room) this.paused = true;
    this.bagTab = 'items';
    this.renderBag();
  }

  /** The whole game is drawn at about half size on a phone, so its menus need larger words. */
  private get phone(): boolean {
    return this.sys.game.device.input.touch && Math.min(screen.width, screen.height) < 500;
  }

  private renderBag(): void {
    this.bagUi?.destroy();
    const c = this.panel();
    this.bagUi = c;
    if (this.phone) return this.renderPhoneBag(c);
    const b = this.body;
    const ids = CONSUMABLES.filter((id) => (this.pack[id] ?? 0) > 0);
    const top = 56;
    const y0 = top + 240;
    // Gear bought at base camp gets its own column, so you can see it is with you.
    const gear = save.gear;
    const x0 = gear.length ? 140 : 360;
    const dx = x0 - 360;
    c.add(card(this, x0, top, gear.length ? 1000 : 560, Math.max(y0 - top + Math.max(ids.length, 1) * 42 + 64, 100 + gear.length * 42)));
    c.add(text(this, 392 + dx, top + 24, 'Bag', 20, PAL.deep, '600'));
    // The meters live here, out of sight until wanted.
    const g = this.add.graphics();
    c.add(g);
    const rows: [string, number, boolean][] = [['Health', b.health, b.health < 30], ['Food', b.hunger, b.hunger < 30], ['Water', b.thirst, b.thirst < 30], ['Stamina', b.stamina, b.stamina < 15], ['Warmth', b.warmth, b.warmth < WARM_BAND[0] || b.warmth > WARM_BAND[1]]];
    rows.forEach(([label, v, low], i) => {
      const y = top + 66 + i * 24;
      c.add(text(this, 392 + dx, y - 2, label, 14, PAL.muted));
      meter(g, 480 + dx, y + 2, 260, 10, v / 100, low ? PAL.deep : PAL.steel);
    });
    g.fillStyle(PAL.deep, 1);
    for (const t of WARM_BAND) g.fillRect(480 + dx + 2.6 * t - 1, top + 66 + 4 * 24 - 1, 2, 16); // the comfort band
    const cond = this.conditions();
    c.add(text(this, 392 + dx, top + 190, cond.length ? cond.join(' · ') : 'You feel fine.', 14, PAL.deep, '600').setWordWrapWidth(496));
    if (!ids.length) c.add(text(this, 392 + dx, y0 + 4, 'Nothing left. Huts sell food, water and first aid.', 14, PAL.muted));
    const row = (id: ItemId, x: number, y: number, name: string) => {
      const icon = this.add.graphics();
      drawItemIcon(icon, id, x, y + 2);
      c.add(icon);
      c.add(text(this, x + 44, y, name, 15, PAL.deep, '600'));
      c.add(text(this, x + 44, y + 20, ITEMS[id].desc, 12, PAL.muted));
    };
    ids.forEach((id, i) => {
      const y = y0 + i * 42;
      row(id, 392 + dx, y, `${ITEMS[id].name} × ${this.pack[id]}`);
      c.add(button(this, 790 + dx, y + 2, 96, 32, { eat: 'Eat', drink: 'Drink', heal: 'Use', meds: 'Take' }[ITEMS[id].use!], () => {
        this.consume(id);
        this.renderBag();
      }));
    });
    if (gear.length) {
      const gx = x0 + 600;
      c.add(text(this, gx, top + 24, 'Gear', 20, PAL.deep, '600'));
      c.add(text(this, gx, top + 52, 'Always with you. It works by itself.', 13, PAL.muted));
      gear.forEach((id, i) => {
        const y = top + 84 + i * 42;
        row(id, gx, y, ITEMS[id].name);
        if (id === 'downJacket') c.add(button(this, gx + 270, y + 2, 110, 32, this.layers ? 'Take off' : 'Put on', () => {
          this.toggleJacket();
          this.renderBag();
        }));
      });
    }
    c.add(button(this, 392 + dx, y0 + 8 + Math.max(ids.length, 1) * 42, 160, 38, `Close${keyHint('  (B)')}`, () => this.toggleBag()));
    c.setScrollFactor(0, 0, true);
  }

  /** The bag on a phone: one part at a time (food and water, how you feel, gear), in words a thumb can use. */
  private renderPhoneBag(c: Phaser.GameObjects.Container): void {
    const b = this.body;
    const gear = save.gear;
    c.add(card(this, 160, 24, 960, 672));
    const tabs: [ClimbScene['bagTab'], string][] = [['items', 'Food & water'], ['feel', 'How you feel'], ...(gear.length ? [['gear', 'Gear'] as [ClimbScene['bagTab'], string]] : [])];
    tabs.forEach(([tab, name], i) =>
      c.add(button(this, 190 + i * 245, 44, 230, 64, name, () => {
        this.bagTab = tab;
        this.renderBag();
      }, { primary: this.bagTab === tab, size: 24 })));
    c.add(button(this, 930, 44, 160, 64, 'Close', () => this.toggleBag(), { size: 24 }));
    const icon = (id: ItemId, x: number, y: number) => {
      const g = this.add.graphics({ x, y }).setScale(1.5);
      drawItemIcon(g, id, 0, 0);
      c.add(g);
    };
    if (this.bagTab === 'feel') {
      const g = this.add.graphics();
      c.add(g);
      const rows: [string, number, boolean][] = [['Health', b.health, b.health < 30], ['Food', b.hunger, b.hunger < 30], ['Water', b.thirst, b.thirst < 30], ['Stamina', b.stamina, b.stamina < 15], ['Warmth', b.warmth, b.warmth < WARM_BAND[0] || b.warmth > WARM_BAND[1]]];
      rows.forEach(([label, v, low], i) => {
        const y = 150 + i * 72;
        c.add(text(this, 200, y, label, 28, PAL.muted));
        meter(g, 400, y + 10, 640, 20, v / 100, low ? PAL.deep : PAL.steel);
      });
      g.fillStyle(PAL.deep, 1);
      for (const t of WARM_BAND) g.fillRect(400 + 6.4 * t - 2, 150 + 4 * 72 + 4, 4, 32); // the comfort band
      const cond = this.conditions();
      c.add(text(this, 200, 530, cond.length ? cond.join(' · ') : 'You feel fine.', 30, PAL.deep, '600').setWordWrapWidth(880));
    } else if (this.bagTab === 'gear') {
      gear.forEach((id, i) => {
        const [x, y] = [200 + Math.floor(i / 5) * 460, 140 + (i % 5) * 104];
        icon(id, x, y);
        c.add(text(this, x + 70, y, ITEMS[id].name, 28, PAL.deep, '600'));
        if (id !== 'downJacket') return void c.add(text(this, x + 70, y + 40, ITEMS[id].desc, 20, PAL.muted).setWordWrapWidth(370));
        c.add(button(this, x + 70, y + 40, 180, 56, this.layers ? 'Take off' : 'Put on', () => {
          this.toggleJacket();
          this.renderBag();
        }, { size: 24 }));
      });
    } else {
      const ids = CONSUMABLES.filter((id) => (this.pack[id] ?? 0) > 0);
      if (!ids.length) c.add(text(this, 200, 150, 'Nothing left. Huts sell food,\nwater and first aid.', 28, PAL.muted));
      ids.forEach((id, i) => {
        const y = 140 + i * 86;
        icon(id, 200, y);
        c.add(text(this, 270, y - 2, `${ITEMS[id].name} × ${this.pack[id]}`, 30, PAL.deep, '600'));
        c.add(text(this, 270, y + 38, ITEMS[id].desc, 22, PAL.muted));
        c.add(button(this, 930, y + 6, 160, 64, { eat: 'Eat', drink: 'Drink', heal: 'Use', meds: 'Take' }[ITEMS[id].use!], () => {
          this.consume(id);
          this.renderBag();
        }, { size: 26 }));
      });
    }
    c.setScrollFactor(0, 0, true);
  }

  private togglePause(): void {
    if (this.ended) return;
    if (this.bagUi) return this.toggleBag();
    if (this.hutUi || this.stay) {
      this.toggleHut();
      return;
    }
    // In a hut, Esc goes out by the nearer door.
    if (this.room) return this.leaveRoom(this.room.ui.x > 640);
    if (this.eventUi) return; // an encounter needs an answer first
    this.paused = !this.paused;
    this.pauseUi?.destroy();
    this.pauseUi = undefined;
    if (!this.paused) return;
    const c = this.panel();
    c.add(card(this, 440, 170, 400, 380));
    c.add(text(this, 470, 196, 'Paused', 20, PAL.deep, '600'));
    const gear = save.gear.map((id) => ITEMS[id].short);
    c.add(text(this, 470, 236, [gear.length ? `Wearing: ${gear.join(', ')}` : 'No extra gear.', '', keyHint('Food, water, first aid and how you feel are in your bag (B).\n\nA D / ← → walk · W / ↑ jump · Shift sprint · R sit · L jacket · M sound') || 'Food, water, first aid and how you feel are in your bag.'].join('\n'), 14, PAL.deep).setLineSpacing(4).setWordWrapWidth(340));
    c.add(button(this, 470, 486, 160, 40, `Resume${keyHint('  (Esc)')}`, () => this.togglePause(), { primary: true }));
    // Leave the climb for the title screen without reloading the page; the climb is not counted.
    c.add(button(this, 470, 436, 160, 40, 'Exit to title', () => this.scene.start('Title')));
    // After the summit there is no turning back: the only way is down.
    if (!this.summited && this.backTo === undefined) c.add(button(this, 650, 486, 160, 40, 'Turn back', () => this.turnBack()));
    this.pauseUi = c.setScrollFactor(0, 0, true); // children too, or their click areas scroll with the camera
  }

  /** The session clock runs on real time across climbs (capped, so a hidden tab's long frame doesn't count). */
  private windDown(deltaMs: number): void {
    const sec = (this.registry.get('sessionSec') ?? 0) + Math.min(deltaMs, 100) / 1000;
    this.registry.set('sessionSec', sec);
    const k = windDown(sec);
    this.dim.setAlpha(dimAlpha(k));
    sound.setWindDown(k);
    if (sec >= (this.registry.get('goodnightAt') ?? WIND_DOWN_MIN * 60) && !this.paused && !this.room && !this.ended) this.askGoodnight();
  }

  /** The end of the wind-down: a gentle nudge to put the screen away, which the player may put off. */
  private askGoodnight(): void {
    this.paused = true;
    this.resting = false;
    const c = this.panel();
    this.eventUi = c; // like an encounter: it needs an answer before anything else
    c.add(card(this, 360, 200, 560, 210));
    c.add(text(this, 392, 228, `${WIND_DOWN_MIN} calm minutes on the trail.`, 18, PAL.deep, '600'));
    c.add(text(this, 392, 262, 'Time to rest your eyes. The mountain will still be here tomorrow.', 14, PAL.muted).setWordWrapWidth(496));
    const kb = this.input.keyboard!;
    const onEnter = () => this.goodnight();
    kb.once('keydown-ENTER', onEnter);
    c.add(button(this, 392, 340, 240, 44, `Goodnight${keyHint('  (Enter)')}`, onEnter, { primary: true }));
    c.add(button(this, 652, 340, 236, 44, 'A few more minutes', () => {
      kb.off('keydown-ENTER', onEnter);
      this.registry.set('goodnightAt', this.registry.get('sessionSec') + SNOOZE_MIN * 60);
      c.destroy();
      this.eventUi = undefined;
      this.paused = false;
    }));
    c.setScrollFactor(0, 0, true);
  }

  private goodnight(): void {
    if (this.ended) return;
    this.ended = true;
    this.registry.remove('weather');
    sound.fadeOut();
    const rgb = Phaser.Display.Color.IntegerToRGB(PAL.deep);
    this.cameras.main.fadeOut(4000, rgb.r, rgb.g, rgb.b);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Goodnight'));
  }

  /** The way back is walked, like the way down from the summit, so the safe-return pay is earned on foot. */
  private turnBack(): void {
    const st = turnBackStop(this.m, this.x);
    this.backTo = st ? this.doors(st).at(-1)! : 160;
    this.togglePause();
    this.toast(`You turn back. Walk down to ${st?.name ?? 'the trailhead'}${keyHint(' (A)')}.`);
  }

  /** A menu centred on the screen, dimming it unless the scene behind has to stay in view. */
  private panel(dim = true): Phaser.GameObjects.Container {
    const dx = (this.scale.width - VIEW_W) / 2;
    const c = this.add.container(dx, 0).setScrollFactor(0).setDepth(200);
    return dim ? c.add(this.add.rectangle(-dx, 0, this.scale.width, VIEW_H, PAL.deep, 0.25).setOrigin(0)) : c;
  }

  private openEvent(id: EventId): void {
    this.paused = true;
    this.resting = false;
    const now = (): Trail => ({ body: this.body, pack: this.pack, minutes: this.minutes, coins: save.coins, aheadPx: 0 });
    const ev = trailEvent(id, now(), { animal: this.m.animal, bottles: this.bottles, filter: save.gear.includes('filter'), trait: this.def.trait, altitudeM: feltAltitude(this.alt(this.x), save.gear.includes('oxygen')), fits: (item) => fits(this.pack, save.gear, this.def.trait, item) });
    const c = this.panel();
    this.eventUi = c;
    c.add(card(this, 360, 200, 560, 120 + ev.choices.length * 50));
    c.add(text(this, 392, 228, ev.text, 16, PAL.deep, '600').setWordWrapWidth(496));
    const kb = this.input.keyboard!;
    const choose = (i: number) => {
      kb.off('keydown', onKey);
      const { trail, msg } = ev.choices[i].pick(now(), Math.random());
      Object.assign(this, { body: trail.body, pack: trail.pack, minutes: trail.minutes });
      if (trail.coins !== save.coins) {
        save.coins = trail.coins;
        sound.sfx('coin');
      }
      if (trail.aheadPx) {
        this.x += trail.aheadPx;
        this.y = this.groundY(this.x);
      }
      this.eventUi?.destroy();
      this.eventUi = undefined;
      this.paused = false;
      if (msg) this.toast(msg);
    };
    // Number keys pick a choice, so a keyboard player needn't reach for the mouse.
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (ev.choices[i]?.enabled) choose(i);
    };
    kb.on('keydown', onKey);
    ev.choices.forEach((ch, i) => {
      c.add(button(this, 392, 290 + i * 50, 496, 38, `${ch.label}${keyHint(`  (${i + 1})`)}`, () => choose(i), { enabled: ch.enabled, primary: i === 0 && ch.enabled }));
    });
    c.setScrollFactor(0, 0, true);
  }

  /** The door the hiker is standing at, if any: a Fuji hut has one at each end. */
  private doorHere(): { st: Stop; x: number } | undefined {
    if (!this.grounded) return undefined;
    for (const st of this.m.stops) {
      const x = this.doors(st).find((d) => Math.abs(this.x - d) < 28);
      if (x !== undefined) return { st, x };
    }
    return undefined;
  }

  /** S: at a door, go in; in a hut, use what you stand at; in a menu, close it; resting, get up. */
  private toggleHut(tap = false): void {
    if (this.ended || this.bagUi) return;
    // A rest can be cut short; a night can't.
    if (this.stay) {
      if (!this.stay.night) this.endStay();
      return;
    }
    if (this.hutUi) {
      this.hutUi.destroy();
      this.hutUi = undefined;
      if (this.room) return; // the shop closes, back in the room at the counter
      this.paused = false;
      sound.sfx('door');
      return;
    }
    if (this.room) {
      const spot = this.room.ui.spot();
      // R sits at the table and S sleeps in the bunks; a tap on the prompt does either.
      return spot === 'table' && !tap ? undefined : this.useSpot(spot);
    }
    const door = this.doorHere();
    if (!door || this.paused) return;
    sound.sfx('door');
    this.paused = true;
    this.doorPrompt.setVisible(false);
    if (door.st.kind !== 'hut') return this.renderHut(door.st);
    const touch = this.sys.game.device.input.touch;
    const ui = new HutInterior(this, {
      def: this.def,
      twoDoors: this.across(door.st),
      fromRight: this.across(door.st) && door.x === this.hutDoors(door.st)[1],
      width: this.scale.width,
      phone: touch && Math.min(screen.width, screen.height) < 500,
      onUse: () => this.toggleHut(true),
    });
    this.room = { st: door.st, ui };
    // "There is a hut here" and other trail news don't belong inside.
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setAlpha(0);
  }

  /** What standing at each place in a hut offers, as its prompt says. */
  private spotPrompt(spot: Spot): string {
    const st = this.room!.st;
    const how = this.sys.game.device.input.touch ? 'Tap here' : 'S';
    if (spot === 'counter') return `${how} · Buy supplies`;
    if (spot === 'table') return `${this.sys.game.device.input.touch ? 'Tap here' : 'R'} · Sit down and rest · ${HUT_REST_MIN} min`;
    if (spot === 'beds') {
      const night = nightPrice(this.m, st.m);
      return `${how} · Stay the night · ${night}${!this.canSleep() ? ' (not after 05:00)' : save.coins < night ? ' (not enough coins)' : ''}`;
    }
    return `${how} · Leave`;
  }

  /** Any time but the last hour before 06:00, which would be a night of minutes. */
  private canSleep(): boolean {
    return this.hourOfDay() >= WAKE_HOUR || this.hourOfDay() < WAKE_HOUR - 1;
  }

  private useSpot(spot: Spot | undefined): void {
    const st = this.room!.st;
    if (spot === 'counter') return this.renderShop(st);
    if (spot === 'table') return this.startStay(st, false);
    if (spot === 'beds') {
      const night = nightPrice(this.m, st.m);
      if (!this.canSleep() || save.coins < night) return;
      save.coins -= night;
      return this.startStay(st, true);
    }
    if (spot) this.leaveRoom(spot === 'rightDoor');
  }

  /** Out of the hut: a Fuji hut's far door carries you on the way you were going. */
  private leaveRoom(byRight: boolean): void {
    const { st, ui } = this.room!;
    ui.destroy();
    this.room = undefined;
    this.paused = false;
    sound.sfx('door');
    if (!this.across(st)) return;
    const [left, right] = this.hutDoors(st);
    this.facing = byRight ? 1 : -1;
    this.x = byRight ? right + 30 : left - 30;
    this.y = this.groundY(this.x);
  }

  /** Walking about inside a hut, and the prompt for whatever the hiker stands at. */
  private updateRoom(dt: number): void {
    const ui = this.room!.ui;
    if (this.hutUi || this.bagUi) return ui.setPrompt(undefined);
    this.body = warmIndoors(this.body, dt);
    ui.update(dt, this.keyDir() || this.pointerDir(ui.screenX()));
    const spot = ui.spot();
    ui.setPrompt(spot && this.spotPrompt(spot));
    this.drawHud();
  }

  /** A/D or the arrow keys: -1 left, 1 right. */
  private keyDir(): number {
    const k = this.keys;
    return (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
  }

  /** A finger or mouse held on the trail walks towards it; one on a button or the prompt presses it instead. */
  private pointerDir(hikerScreenX: number): number {
    const held = this.input.manager.pointers.find((p) => p.isDown && !this.input.hitTestPointer(p).length);
    const towards = held ? held.x - hikerScreenX : 0;
    return Math.abs(towards) > 20 ? Math.sign(towards) : 0;
  }

  /** A crew camp's tent: rest, sleep, fill bottles from the crew's water. */
  private renderHut(st: Stop): void {
    this.hutUi?.destroy();
    const c = this.panel();
    this.hutUi = c;
    const b = this.body;
    c.add(card(this, 360, 100, 560, 260));
    c.add(text(this, 392, 126, `${st.name} · ${st.m.toLocaleString('en-US')} m`, 20, PAL.deep, '600'));
    c.add(text(this, 392, 158, 'Your crew has the tents up and is cooking. Meals are included.', 13, PAL.muted));
    c.add(text(this, 392, 190, `Food ${Math.round(b.hunger)} · Water ${Math.round(b.thirst)} · Stamina ${Math.round(b.stamina)} · Health ${Math.round(b.health)}${b.wet > 0.5 ? ' · Wet' : ''} · Used to ${Math.round(b.ceilingM).toLocaleString('en-US')} m`, 14, PAL.deep));
    c.add(text(this, 888, 126, coins(save.coins), 16, PAL.deep, '600').setOrigin(1, 0));
    c.add(button(this, 392, 222, 240, 38, `Rest in the tent · ${HUT_REST_MIN} min`, () => this.startStay(st, false), { primary: true }));
    c.add(button(this, 648, 222, 240, 38, 'Sleep until 06:00', () => this.startStay(st, true), { enabled: this.canSleep() }));
    c.add(text(this, 392, 266, `Rest: dries you, refills stamina. Night: dinner, sleep until 06:00, breakfast${this.canSleep() ? '' : ' (not after 05:00)'}.`, 12, PAL.muted));
    c.add(button(this, 568, 306, 240, 38, `Fill your bottles · ${this.bottles} L`, () => {
      this.pack = refillBottles(this.pack, this.bottles);
      sound.sfx('drink');
      this.toast('The crew fills your bottles with treated water.');
      this.renderHut(st);
    }, { enabled: (this.pack.water ?? 0) < this.bottles }));
    c.add(button(this, 392, 306, 160, 38, `Leave${keyHint('  (S)')}`, () => this.toggleHut()));
    c.setScrollFactor(0, 0, true);
  }

  /** The hut's counter: everything is carried up the mountain, so prices rise with altitude. */
  private renderShop(st: Stop): void {
    this.hutUi?.destroy();
    const c = this.panel();
    this.hutUi = c;
    c.add(card(this, 360, 110, 560, 120 + CONSUMABLES.length * 42 + 56));
    c.add(text(this, 392, 136, `${st.name} · hut shop`, 20, PAL.deep, '600'));
    c.add(text(this, 392, 168, 'Everything here is carried up the mountain, so prices rise with altitude.', 13, PAL.muted));
    c.add(text(this, 888, 136, coins(save.coins), 16, PAL.deep, '600').setOrigin(1, 0));
    CONSUMABLES.forEach((id, i) => {
      const item = ITEMS[id];
      const price = hutPrice(item.price, this.m, st.m);
      const y = 206 + i * 42;
      const icon = this.add.graphics();
      drawItemIcon(icon, id, 392, y + 2);
      c.add(icon);
      c.add(text(this, 436, y, item.name, 15, PAL.deep, '600'));
      c.add(text(this, 436, y + 20, `${item.desc} · you carry ${this.pack[id] ?? 0}`, 12, PAL.muted));
      c.add(text(this, 770, y + 8, `${price}`, 15, PAL.deep, '600').setOrigin(1, 0));
      const room = fits(this.pack, save.gear, this.def.trait, id);
      c.add(button(this, 790, y + 2, 96, 32, room ? 'Buy' : 'Pack full', () => {
        save.coins -= price;
        sound.sfx('coin');
        this.pack[id] = (this.pack[id] ?? 0) + 1;
        this.renderShop(st);
      }, { enabled: room && save.coins >= price }));
    });
    c.add(button(this, 392, 214 + CONSUMABLES.length * 42, 200, 38, `Back to the room${keyHint('  (S)')}`, () => this.toggleHut()));
    c.setScrollFactor(0, 0, true);
  }

  /** Shows the hiker sitting at the hut's table or the tent, or asleep, while the rest or night plays out. */
  private startStay(st: Stop, night: boolean): void {
    this.hutUi?.destroy();
    this.hutUi = undefined;
    const ui = this.panel(false);
    ui.add(card(this, 440, 150, 400, night ? 112 : 126));
    const label = text(this, 470, 174, '', 16, PAL.deep, '600');
    ui.add(label);
    const dream = night ? text(this, 470, 208, `Picture ${this.dreams[this.nights++ % this.dreams.length]}…`, 18, PAL.muted).setAlpha(0) : undefined;
    if (dream) ui.add(dream);
    if (!night) ui.add(button(this, 470, 218, 220, 38, `Stop resting${keyHint('  (S)')}`, () => this.endStay(), { primary: true }));
    ui.setScrollFactor(0, 0, true);
    this.stay = { st, from: this.body, fromMin: this.minutes, elapsed: 0, night, ui, label, dream };
    if (this.room) this.room.ui.sit(night);
    else {
      const doorX = this.doorHere()?.x ?? this.x;
      drawHiker(this.hikerGfx, this.def, { phase: 0, move: 0, airborne: false, vy: 0, sitting: true, asleep: night });
      this.hikerGfx.setPosition(doorX, this.groundY(doorX));
    }
    sound.sfx('rustle');
    this.tickStay(0);
  }

  /** Only the ground chunks on screen are drawn; the camera may still be settling while you rest. */
  private showGround(): void {
    const cam = this.cameras.main;
    for (const c of this.groundChunks) c.g.setVisible(c.x1 > cam.scrollX && c.x0 < cam.scrollX + this.scale.width);
  }

  private tickStay(dt: number): void {
    this.showGround();
    const s = this.stay!;
    if (s.night) {
      s.elapsed += dt;
      // A clock running to 06:00, so the night is seen to pass rather than seeming to end at once.
      const wake = (Math.floor((s.fromMin - WAKE_HOUR * 60) / 1440) + 1) * 1440 + WAKE_HOUR * 60;
      const t = s.fromMin + (wake - s.fromMin) * Math.min(1, s.elapsed / NIGHT_SEC);
      s.dream?.setAlpha(fade(s.elapsed, NIGHT_SEC));
      s.label.setText(`Asleep at ${s.st.name} · ${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
      if (s.elapsed >= NIGHT_SEC) this.endStay();
      return;
    }
    s.elapsed = Math.min(s.elapsed + dt * REST_MIN_PER_SEC, HUT_REST_MIN);
    this.body = restInHut(s.from, this.def.trait, s.st.m, s.elapsed);
    this.minutes = s.fromMin + s.elapsed;
    s.label.setText(`Resting · ${Math.floor(s.elapsed)} of ${HUT_REST_MIN} min`);
    this.drawHud();
    if (s.elapsed >= HUT_REST_MIN) this.endStay();
  }

  /** The rest or night is over, or the rest was stopped: back on your feet, in the hut or at the tent's menu. */
  private endStay(): void {
    const s = this.stay!;
    this.stay = undefined;
    s.ui.destroy();
    if (s.night) {
      const r = sleepAtStop(this.body, { trait: this.def.trait, sleepM: s.st.m, dayMaxM: this.dayMaxM, minutes: this.minutes, meals: true });
      this.body = r.body;
      this.minutes = r.minutes;
      this.dayMaxM = s.st.m;
      this.toast(`Dinner, a night's sleep and breakfast. Day ${Math.floor(this.minutes / 1440) + 1}, 06:00.`);
    } else this.toast(s.elapsed >= HUT_REST_MIN ? 'A good rest. Stamina restored and clothes dried.' : `You get up after ${Math.floor(s.elapsed)} min.`);
    this.drawHud();
    if (this.room) return this.room.ui.stand();
    drawHiker(this.hikerGfx, this.def, { phase: this.phase, move: 0, airborne: false, vy: 0 });
    this.hikerGfx.setPosition(this.x, this.y);
    this.renderHut(s.st);
  }

  private end(how: Ending): void {
    if (this.ended) return;
    this.ended = true;
    this.paused = false;
    this.pauseUi?.destroy();
    this.registry.remove('weather'); // the next climb is a new day

    save.pack = this.pack;

    const result: RunResult = {
      reachedM: Math.round(this.maxAltM),
      summited: this.summited,
      turnedBack: how === 'turnedBack',
      health: this.body.health,
      hours: (this.minutes - DAY_START_MIN) / 60,
    };
    this.toast({ summit: `Back at ${descentStop(this.m).name}. Summit and safe return!`, turnedBack: 'Back down safely.' }[how]);
    this.time.delayedCall(how === 'turnedBack' ? 600 : 1800, () => this.scene.start('Result', { result, mountainId: this.m.id }));
  }

  /** Weather where the hiker stands: the day's sky, strong midday sun, and cold (night or high up). */
  private sky() {
    const hour = this.hourOfDay();
    const sky = this.skyNow();
    // Mountains without a snowy route still get snow storms near 5,000 m.
    return { ...weatherHere(sky, this.alt(this.x), this.m.snowM ?? 5000), hot: sky === 'sun' && hour >= 10 && hour < 15, cold: isDark(hour) || this.alt(this.x) > 3300 };
  }

  private hourOfDay(): number {
    return (this.minutes / 60) % 24;
  }

  private skyNow(): Sky {
    const day = Math.floor(this.minutes / 1440);
    this.days[day] ??= rollWeather(Date.now() + day);
    return this.days[day].blocks[blockAt(this.minutes % 1440)];
  }

  update(_time: number, deltaMs: number): void {
    this.windDown(deltaMs);
    if (this.stay || this.room) sound.quiet();
    if (this.stay) return this.tickStay(Math.min(deltaMs, 50) / 1000);
    if (this.room) return this.updateRoom(Math.min(deltaMs, 50) / 1000);
    if (this.paused || this.ended) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    const k = this.keys;
    const startAltM = this.alt(this.x);
    let b = this.body;
    const gear = (id: ItemId) => save.gear.includes(id);
    const sky = this.sky();
    const { rain, snow } = sky;
    const hour = this.hourOfDay();
    const dark = isDark(hour);

    const pointerDir = this.pointerDir(this.x - this.cameras.main.scrollX);
    if (pointerDir) this.resting = false;
    const dir = this.keyDir() || pointerDir;
    if (dir) this.facing = dir;
    const sprinting = dir !== 0 && (k.SHIFT.isDown || this.touchSprint) && b.stamina > 5 && !b.sprain;
    const heavy = packWeight(this.pack, save.gear) > packCapacity(this.def.trait, save.gear) * 0.7;

    // Horizontal: every condition that slows a real hiker slows this one.
    let speed = sprinting ? SPRINT : WALK;
    speed *= traitSpeed(this.def.trait);
    if (gear('boots')) speed *= 1.08;
    if (heavy) speed *= 0.85;
    if (b.stamina < 15) speed *= 0.8;
    if (b.health < 30) speed *= 0.8;
    speed *= amsSpeed(b.ams) * warmthSpeed(b.warmth) * feetSpeed(b);
    if (rain && !gear('boots')) speed *= 0.92; // slippery
    speed *= weatherSpeed(sky);
    if (dark && !gear('headlamp')) speed *= 0.75;
    const rise = (this.groundY(this.x) - this.groundY(this.x + dir * 4)) / 4;
    // Steep ground is walked up slowly rather than blocked: at a 0.5 slope you move at 65%.
    if (this.grounded) speed *= 1 - Phaser.Math.Clamp(rise, 0, 1) * 0.7;
    const dx = dir * speed * dt;
    let nx = Phaser.Math.Clamp(this.x + dx, 20, this.m.worldW - 20);
    // A hut stands across the trail: you stop at its door and go through it with S.
    for (const st of this.m.stops) {
      if (!this.across(st)) continue;
      const [left, right] = this.hutDoors(st);
      if (this.x <= left && nx > left) nx = left;
      if (this.x >= right && nx < right) nx = right;
    }
    const moved = nx - this.x;
    this.x = nx;

    const jump = this.jumpQueued;
    this.jumpQueued = false;
    if (this.resting && jump) this.resting = false; // W while sitting gets up rather than jumping
    else if (this.grounded && jump) {
      if (b.stamina >= JUMP_COST) {
        this.vy = -JUMP_V * traitJump(this.def.trait) * (heavy ? 0.9 : 1) * (b.stamina < 20 ? 0.85 : 1);
        this.grounded = false;
        this.airTop = this.y;
        b.stamina -= JUMP_COST;
      } else this.once('noJump', true, 'Too tired to jump. Sit and rest a moment (R).');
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
        const landed = land(b, gy - this.airTop, gear('boots'));
        if (landed.sprain && !b.sprain) this.toast('You turned your ankle. A first-aid kit (F) will help.');
        else if (landed.health < b.health) this.toast('A bumpy landing. Steady now.');
        b = landed;
        this.y = gy;
        this.vy = 0;
        this.grounded = true;
      }
    }

    const resting = this.resting && this.grounded;
    const activity: Activity = resting ? 'rest' : dir === 0 ? 'stand' : sprinting ? 'sprint' : rise > 0.15 ? 'climb' : 'walk';
    this.body = tickBody(b, { dtSec: dt, gainM: Math.max(0, this.alt(this.x) - startAltM), activity, ...sky, jacket: gear('rainJacket'), night: dark, layers: this.layers, sheltered: false, boots: gear('boots'), altitudeM: feltAltitude(this.alt(this.x), gear('oxygen')), trait: this.def.trait });
    this.minutes += dt * GAME_MIN_PER_SEC;
    this.maxAltM = Math.max(this.maxAltM, this.alt(this.x));
    this.dayMaxM = Math.max(this.dayMaxM, this.alt(this.x));

    const arrive = { hut: ' There is a hut here.', camp: ' Your crew has made camp here.', landmark: '' };
    // A hut stops you at its door, well short of its middle, so its message reaches further. Once a climb is enough: repeats on the way down are noise.
    for (const st of this.m.stops) this.once(`st-${st.name}`, Math.abs(this.x - st.x) < (this.across(st) ? HUT_HALF + 40 : 100), `${st.name} · ${st.m.toLocaleString('en-US')} m.${arrive[st.kind]}`, false);
    const door = this.doorHere();
    this.doorPrompt.setVisible(!!door);
    if (door) {
      this.doorPrompt.setText(`${this.sys.game.device.input.touch ? 'Tap here' : 'S'} · ${door.st.kind === 'camp' ? 'Go to your tent' : 'Enter the hut'}`);
      // The tap padding adds room below the text.
      this.doorPrompt.setPosition(door.x, this.groundY(door.x) - (this.across(door.st) ? HUT_H + 54 : door.st.kind === 'hut' ? 112 : 88));
    }
    this.once('rain', rain, gear('rainJacket') ? 'Soft rain. Your jacket keeps you dry.' : 'Soft rain. A jacket would keep you dry.');
    this.once('snow', snow, gear('rainJacket') ? 'Snow is falling. Your jacket keeps it off.' : 'Snow is falling, settling on your shoulders.');
    this.once('wind', sky.wind, 'The wind picks up. Take it slowly.');
    this.once('fog', sky.fog, 'Fog drifts in. The world goes quiet and soft.');
    this.once('whiteout', sky.whiteout, 'Everything turns white. A hut is a cosy place to wait it out.');
    this.once('night', dark, gear('headlamp') ? 'Night falls. Your headlamp lights the way.' : 'Night falls. The stars come out; go gently.');
    this.once('hungry', this.body.hunger < 30, 'Your stomach rumbles. Time for a snack (Q).');
    this.once('thirsty', this.body.thirst < 30, 'A sip of water would be nice (E).');
    this.once('hurt', this.body.health < 30, 'You feel worn. Sit for a while (R), or rest in a hut.');
    this.once('headache', this.body.ams >= HEADACHE, 'The air is thin up here. Slow steps help.');
    this.once('shiver', this.body.warmth < SHIVER, this.layers || !gear('downJacket') ? 'A little chilly. Keep moving, or warm up in a hut.' : 'A little chilly. Your down jacket (L) would be cosy.');
    this.once('hypothermia', this.body.warmth < HYPOTHERMIA, 'You are cold. A hut or your jacket will warm you up.');
    this.once('overheat', this.body.warmth > OVERHEAT, this.layers ? 'Warm work. Take the jacket off (L).' : 'Warm work. Slow down and have a drink.');
    this.once('blisters', this.body.blisters, 'Your feet are sore. A night\'s sleep or a first-aid kit (F) will help.');
    this.once('frostbite', this.body.frostbite > 0, 'Your fingers are numb. Time to warm up.');
    this.once('severe', severeAms(this.body.ams, this.alt(this.x)), 'Your body is asking for lower ground. Head down a little, or take medicine (G).');
    this.once('sick', this.body.ams >= SICK, 'You feel the height. Going lower, or a night in a hut, will ease it.');

    if (this.encounters.length && this.x >= this.encounters[0].x && this.grounded) this.openEvent(this.encounters.shift()!.id);
    if (!this.summited && this.x >= this.m.summitX) {
      this.summited = true;
      this.body = summitMeal(this.body);
      sound.sfx('summit');
      this.toast(`${this.m.summitName}! ${this.m.summitM.toLocaleString('en-US')} m. You eat and drink at the top. Now down to ${descentStop(this.m).name}${keyHint(' (A)')}.`);
    } else if (this.summited && this.x <= this.descentEndX()) this.end('summit');
    else if (this.backTo !== undefined && this.x <= this.backTo) this.end('turnedBack');

    const targetMove = moved !== 0 ? 1 : 0;
    this.move += (targetMove - this.move) * Math.min(1, dt * 10);
    this.phase += Math.abs(moved) / 13;
    const stepIndex = Math.floor(this.phase / Math.PI); // one footfall per half stride
    if (this.grounded && stepIndex !== this.lastStep) sound.sfx('step');
    this.lastStep = stepIndex;
    sound.setEnvironment({ altitudeM: this.alt(this.x), rain, birds: !rain && !dark && this.alt(this.x) < 3200 });
    drawHiker(this.hikerGfx, this.def, { phase: this.phase, move: this.move, airborne: !this.grounded, vy: this.vy, sitting: resting });
    this.hikerGfx.setPosition(this.x, this.y).setScale(this.facing * this.def.scale, this.def.scale);
    this.drawBreath(resting ? (this.restSec += deltaMs / 1000) : (this.restSec = 0));

    const cam = this.cameras.main;
    const lift = Math.max(0, this.camStartY - cam.scrollY);
    this.showGround();
    this.life.update(dt, cam, this.x, { daylight: !dark, rain });
    for (const r of this.ridges) updateRidge(r, cam.scrollX, lift);
    this.peakGfx.setPosition(this.scale.width * 0.62 - cam.scrollX * PEAK_PARALLAX, PEAK_Y + lift * PEAK_PARALLAX);
    // The silhouette is the summit ahead, so it fades out before you stand on it.
    this.peakGfx.setAlpha(Phaser.Math.Clamp((this.m.summitM - this.alt(this.x)) / ((this.m.summitM - this.m.startM) * 0.2), 0, 1));
    for (const [i, c] of this.clouds.entries()) {
      c.x -= dt * (6 + i * 2);
      if (c.x < -200) c.x = this.scale.width + 40;
    }

    this.rainGfx.clear();
    // The wind drives everything sideways.
    if (rain || snow || sky.wind) {
      const fall = rain ? 520 : snow ? 90 : 30;
      const blow = sky.wind ? 420 : rain ? 90 : 30;
      this.rainGfx.lineStyle(1.5, PAL.steel, rain ? 0.45 : 0.3);
      this.rainGfx.fillStyle(PAL.card, 0.9);
      for (const [i, d] of this.drops.entries()) {
        d.y += fall * dt;
        d.x -= blow * dt;
        if (d.y > VIEW_H || d.x < -20) {
          d.y = Math.random() * VIEW_H * (d.y > VIEW_H ? 0 : 1) - 10;
          d.x = d.x < -20 ? this.scale.width + 10 : Math.random() * (this.scale.width + 100);
        }
        if (rain) this.rainGfx.lineBetween(d.x, d.y, d.x - 3 - blow / 40, d.y + 12);
        else if (snow) this.rainGfx.fillCircle(d.x, d.y, 2);
        // Dry wind: a few long, gentle waves rather than many short dashes, which flicker.
        else if (i % 3 === 0) this.rainGfx.strokePoints(Array.from({ length: 9 }, (_, k) => ({ x: d.x + k * 7, y: d.y + Math.sin(k * 0.8 + d.x / 40) * 3 })));
      }
    }
    this.fog.setAlpha(sky.whiteout ? 0.8 : sky.fog ? 0.45 : snow ? 0.15 : 0);
    // Darkness fades in from 17:30 and out again by 06:00.
    const darkness = Math.max(Phaser.Math.Clamp((hour - 17.5) / 1.5, 0, 1), Phaser.Math.Clamp((6 - hour) / 1.5, 0, 1));
    this.night.setAlpha(darkness * (gear('headlamp') ? 0.3 : 0.55) + (rain || snow ? 0.05 : 0));
    this.sun.setAlpha(rain || snow || sky.fog || sky.whiteout ? 0 : PAL.sunAlpha * (1 - darkness));
    this.drawHud();
  }
}
