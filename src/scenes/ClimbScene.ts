import Phaser from 'phaser';
import { drawHiker, HIKERS, makeHiker, STANDING, type HikerDef } from '../art/hiker';
import { drawDoor } from '../art/hut';
import { itemIcon } from '../art/icons';
import { fbm, mulberry32 } from '../art/noise';
import { paint, type Box, type Brush, type Pt } from '../art/paint';
import { css, mix, PAL } from '../art/palette';
import { sound } from '../audio/sound';
import { drawPeak, PEAKS } from '../art/peaks';
import { makeCloud, makeRidge, makeSky, makeSun, updateRidge, type Ridge } from '../art/scenery';
import { amsSpeed, applyEffect, helps, feetSpeed, feltAltitude, freshBody, GAME_MIN_PER_SEC, HEADACHE, HUT_REST_MIN, HYPOTHERMIA, OVERHEAT, land, restInHut, severeAms, SHIVER, SICK, sleepAtStop, tickBody, traitJump, traitSpeed, wakeAt, WAKE_HOUR, WARM_BAND, warmIndoors, warmthSpeed, type Activity, type Body } from '../game/body';
import { altAt, hutPrice, mountain, NIGHT_PRICE, turnBackStop, type Mountain, type MountainId, type Stop } from '../game/mountains';
import { carried, CONSUMABLES, fits, ITEMS, packCapacity, packWeight, pickItem, refillBottles, wornGear, type ItemId, type Pack, type Use } from '../game/items';
import { breath } from '../game/breath';
import { fade, shuffleThings } from '../game/shuffle';
import { topNeed, type NeedAct } from '../game/needs';
import { dimAlpha, SNOOZE_MIN, windDown, WIND_DOWN_MIN } from '../game/winddown';
import { placeEvents, trailEvent, type EventId, type Trail } from '../game/events';
import type { RunResult } from '../game/run';
import { save } from '../game/save';
import { blockAt, rollWeather, weatherHere, weatherSpeed, type DayWeather, type Sky } from '../game/weather';
import { bakeCard, button, card, coins, hasKeys, isPhone, isTouch, keyHint, meter, metres, text, title, VIEW_H, VIEW_W } from '../ui/widgets';
import { HutInterior, SEAT_Y, type Spot } from './HutInterior';
import { TrailLife } from './TrailLife';

const START_Y = 600;
/** Vertical px per metre climbed. */
const PX_PER_M = 0.9;

// Movement tuning (px, px/s, px/s²).
// A steady hiking pace: the full Fuji ascent takes about 7 in-game hours.
const WALK = 85;
const SPRINT = 135;
const JUMP_V = 540;
const GRAVITY = 1500;
const JUMP_COST = 8;
/** The camera's follow offset: it looks ahead of the hiker. */
const CAM_LEAD = -160;
const GROUND_CHUNK = 1000;
/** How far the ground is painted below its lowest point: past the bottom of any screen. */
const GROUND_DEPTH = 760;

const PEAK_Y = 560;
const PEAK_PARALLAX = 0.04;

const DAY_START_MIN = 6 * 60;
const clock = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
const isDark = (hour: number) => hour >= 18.5 || hour < 5;
/** A rest plays out in game time: its half hour takes 20 s, two slow breaths of the guide. */
const REST_MIN_PER_SEC = 1.5;
/** Seconds the hiker is shown asleep before morning. */
const NIGHT_SEC = 6;
/** Darkness of the sky from which words on it are written in chalk. */
const CHALK_GLOOM = 0.45;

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

export class ClimbScene extends Phaser.Scene {
  /** One forecast per day of the climb; day 1 is the one shown at base camp. */
  private days: DayWeather[] = [];
  /** Highest point since the last night's sleep, for "climb high, sleep low". */
  private dayMaxM = 0;
  private m!: Mountain;
  private def!: HikerDef;
  private rises: Rise[] = [];
  private ridges: Ridge[] = [];
  /** The stretches of trail painted so far, by where each starts: made as the camera nears them, dropped once far behind. */
  private groundChunks = new Map<number, Phaser.GameObjects.Image>();
  private clouds: Phaser.GameObjects.Image[] = [];
  private peakGfx!: Phaser.GameObjects.Image;
  private hikerGfx!: Phaser.GameObjects.Image;
  /** The breathing guide over a resting hiker, and real seconds of the rest so far. */
  private breathGfx!: Phaser.GameObjects.Graphics;
  private breathText!: Phaser.GameObjects.Text;
  private restSec = 0;
  /** Darkens the trail as the session winds down; menus stay above it. */
  private dim!: Phaser.GameObjects.Rectangle;
  private life!: TrailLife;
  /** The pill behind the need line. */
  private hud!: Phaser.GameObjects.Image;
  private rainGfx!: Phaser.GameObjects.Graphics;
  private night!: Phaser.GameObjects.Rectangle;
  private fog!: Phaser.GameObjects.Rectangle;
  private sun!: Phaser.GameObjects.Image;
  private clockText!: Phaser.GameObjects.Text;
  private altText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  /** Words that sit straight on the sky, each with its daytime colour. */
  private skyText: [Phaser.GameObjects.Text, number][] = [];
  /** The names over huts, camps and the summit: fog hides them like the rest of the trail. */
  private signs: Phaser.GameObjects.Text[] = [];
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
    Object.assign(this, { rises: [], ridges: [], groundChunks: new Map(), clouds: [], skyText: [], signs: [], drops: [], shown: new Set<string>() });
    Object.assign(this, { x: 120, vy: 0, grounded: true, facing: 1, phase: 0, move: 0, minutes: DAY_START_MIN, maxAltM: this.m.startM, dayMaxM: this.m.startM, paused: false, ended: false, backTo: undefined, resting: false, layers: false, lastStep: 0, touchSprint: false, jumpQueued: false, restSec: 0, room: undefined, bagUi: undefined, eventUi: undefined });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PAL.bg);
    this.buildRises();
    this.y = this.groundY(this.x);

    makeSky(this);
    this.sun = makeSun(this, this.scale.width - 180, 140);
    this.peakGfx = drawPeak(this, PEAKS[this.m.peak], 330);
    for (let i = 0; i < 4; i++) this.clouds.push(makeCloud(this, 140 + i * 330, 110 + (i % 2) * 70, 70 + (i % 3) * 30));
    // Routes that start on the glacier are ringed by snow-covered ranges; on moraine, the nearer one is rock.
    const snow = this.m.startM >= (this.m.snowM ?? Infinity);
    this.ridges.push(makeRidge(this, { y: 500, amp: 110, period: 1600, near: false, factor: 0.08, seed: 3, viewW: this.scale.width, shape: this.m.land.backdrop, snow }));
    // The savanna lies far below; nearer, Kilimanjaro's own foothills.
    const near = this.m.land.backdrop === 'savanna' ? 'foothills' : this.m.land.backdrop;
    this.ridges.push(makeRidge(this, { y: 520, amp: 130, period: 1100, near: true, factor: 0.2, seed: 8, viewW: this.scale.width, shape: near, snow: snow && this.m.land.rock !== 'moraine' }));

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
    this.hikerGfx = makeHiker(this).setDepth(10);
    this.breathGfx = this.add.graphics().setDepth(11);
    this.dim = this.add.rectangle(0, 0, this.scale.width, VIEW_H, PAL.night).setOrigin(0).setScrollFactor(0).setDepth(150).setAlpha(0);
    this.breathText = text(this, 0, 0, '', isPhone(this) ? 24 : 16, PAL.muted).setOrigin(0.5).setDepth(11);
    this.skyText.push([this.breathText, PAL.muted]);

    this.rainGfx = this.add.graphics().setScrollFactor(0).setDepth(80);
    for (let i = 0; i < 140; i++) this.drops.push({ x: Math.random() * this.scale.width, y: Math.random() * VIEW_H });
    this.night = this.add.rectangle(0, 0, this.scale.width, VIEW_H, PAL.night).setOrigin(0).setScrollFactor(0).setDepth(90).setAlpha(0);
    // Under the hiker: in a whiteout you still see yourself, not the trail ahead.
    this.fog = this.add.rectangle(0, 0, this.scale.width, VIEW_H, PAL.card).setOrigin(0).setScrollFactor(0).setDepth(9).setAlpha(0);
    this.buildHud();

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,LEFT,RIGHT,SPACE,SHIFT,R,L,Q,E,F,G,B,ESC,TAB') as Record<string, Phaser.Input.Keyboard.Key>;
    this.keys.S.on('down', () => this.toggleHut());
    this.keys.R.on('down', () => this.toggleSit());
    this.keys.L.on('down', () => this.toggleJacket());
    this.keys.B.on('down', () => this.toggleBag());
    // Queued from the key event: Phaser forgets a press that goes down and up within one slow frame.
    for (const key of ['W', 'UP', 'SPACE']) kb.on(`keydown-${key}`, (e: KeyboardEvent) => { if (!e.repeat && !this.paused && !this.room) this.jumpQueued = true; });
    // main.ts has already toggled the sound by the time Phaser reads the key: say which way it went.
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
    cam.startFollow(this.hikerGfx, true, 0.08, 0.08, CAM_LEAD, 150);
    cam.preRender();
    this.camStartY = cam.scrollY;
    this.showGround();
    this.toast(`${this.m.route}, ${metres(this.m.startM)}. ${{ sun: 'Clear skies.', rain: 'It is raining.', wind: 'It is windy.', fog: 'It is foggy.', storm: 'A storm is blowing.' }[this.days[0].blocks[0]]}`);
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
  private drawBreath(sec: number, x = this.x, feetY = this.y): void {
    // A hut's room is fixed to the screen, above the trail.
    for (const o of [this.breathGfx, this.breathText]) o.setScrollFactor(this.room ? 0 : 1).setDepth(this.room ? 96 : 11);
    const g = this.breathGfx.clear();
    this.breathText.setVisible(sec > 0);
    if (!sec) return;
    const { full, inhale } = breath(sec);
    const y = feetY - 118;
    // The room's walls are the colour the circle has outdoors.
    g.fillStyle(this.room ? PAL.ice : PAL.card, 0.6).fillCircle(x, y, 8 + 20 * full);
    g.lineStyle(1.5, PAL.navy, 0.7).strokeCircle(x, y, 8 + 20 * full);
    this.breathText.setText(inhale ? 'breathe in' : 'breathe out').setPosition(x, y + 40);
  }

  private toggleJacket(): void {
    // The bag stops time, but the jacket can still go on or off from it.
    if ((this.paused && !this.bagUi) || this.ended) return;
    if (!this.owns('downJacket')) return this.toast('No down jacket. Buy one at base camp.');
    this.layers = !this.layers;
    sound.sfx('rustle');
    this.toast(this.layers ? 'You put on your down jacket.' : 'You take off your down jacket.');
  }

  private owns(id: ItemId): boolean {
    return save.gear.includes(id);
  }

  private alt(x: number): number {
    return altAt(this.m, x);
  }

  private groundBottom(): number {
    return START_Y + (this.m.summitM - this.m.startM) * PX_PER_M + 900;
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
    return START_Y - (this.alt(x) - this.m.startM) * PX_PER_M + (fbm(x / 160, 0.5, 3, 3) - 0.5) * 22;
  }

  private groundY(x: number): number {
    let y = this.baseY(x);
    for (const r of this.rises) {
      const d = (x - r.x) / r.w;
      if (Math.abs(d) < 1) y -= r.h * (0.5 + 0.5 * Math.cos(Math.PI * d));
    }
    return y;
  }

  /** The trail's own paint at x: green below the trees, then heath, then bare rock, then snow. */
  private soil(x: number): number {
    const { treelineM, shrublineM, snowM, land } = this.m;
    const m = this.alt(x);
    const past = (line: number) => Phaser.Math.Clamp((m - line) / 250 + 0.5, 0, 1);
    const bare = land.rock === 'scoria' ? mix(PAL.rust, PAL.stone, 0.55) : mix(PAL.stone, PAL.straw, 0.35);
    const heath = mix(mix(PAL.leaf, PAL.straw, 0.25), mix(PAL.ochre, PAL.straw, 0.35), past(treelineM));
    return mix(mix(mix(heath, bare, past(shrublineM)), PAL.card, 0.22), mix(PAL.card, PAL.sky, 0.4), snowM === undefined ? 0 : past(snowM));
  }

  /** One stretch of trail: its plants, then the ground in front of them, then the pencil line of the path. */
  private paintGround(x0: number): Phaser.GameObjects.Image {
    // A few px over each end, so neighbours overlap instead of leaving a hairline between them.
    const from = x0 - 4;
    const to = Math.min(x0 + GROUND_CHUNK, this.m.worldW) + 4;
    const surface: Pt[] = [];
    for (let x = from; x <= to; x += 4) surface.push({ x, y: this.groundY(x) });
    const top = Math.min(...surface.map((p) => p.y));
    const bottom = Math.max(...surface.map((p) => p.y)) + GROUND_DEPTH;
    const box: Box = { x: from, y: top - 130, w: to - from, h: bottom - top + 130 };
    const under = (d: number): Pt[] => [...surface.map((p) => ({ x: p.x, y: p.y + d })), { x: to, y: bottom }, { x: from, y: bottom }];
    return paint(this, box, (b) => {
      this.life.paintFlora(b, from, to);
      const wash = b.ctx.createLinearGradient(from, 0, to, 0);
      for (let i = 0; i <= 8; i++) wash.addColorStop(i / 8, css(this.soil(from + ((to - from) * i) / 8)));
      b.fillStyle(wash).fillPoints(under(0));
      // The slope turns away from the light in soft steps.
      for (const [d, alpha] of [[26, 0.05], [70, 0.06], [140, 0.07]]) b.fillStyle(PAL.navy, alpha).fillPoints(under(d));
      const rnd = mulberry32(x0 + 5);
      const snowM = this.m.snowM ?? Infinity;
      b.within(under(0), () => {
        for (let i = 0; i < 70; i++) {
          const x = from + rnd() * (to - from - 118); // a streak ends before the edge, so none is cut off there
          const p = { x, y: this.groundY(x) + 8 + rnd() * rnd() * 240 };
          const len = 40 + rnd() * 70;
          b.streaks([p], len, this.groundY(x + len) - this.groundY(x), i % 3 ? PAL.card : PAL.navy, i % 3 ? 0.3 : 0.12);
        }
      });
      // Snow and glacier lie on top of the ground above the snowline.
      const snow = surface.filter((p) => this.alt(p.x) >= snowM);
      if (snow.length > 1) b.fillStyle(PAL.card, 1).fillPoints([...snow, ...snow.map((p) => ({ x: p.x, y: p.y + 15 + Math.sin(p.x / 8) * 3 })).reverse()]);
      b.lineStyle(2, PAL.deep, 0.9).strokePoints(surface);
    }).setDepth(5);
  }

  /**
   * A Fuji mountain hut: a long lodge across the trail, dug into the slope on a stone
   * footing, a row of windows, stones weighing the roof against the wind, and a curtained
   * door at each end: you go in one side and out the other.
   */
  private drawHut(g: Brush, st: Stop, y: number, rnd: () => number): void {
    if (this.m.id !== 'fuji') return this.drawAlpineHut(g, st, y);
    const x0 = st.x - HUT_HALF;
    const x1 = st.x + HUT_HALF;
    const top = y - HUT_H;
    g.fillStyle(mix(PAL.wood, PAL.straw, 0.4), 1).fillRect(x0, top, x1 - x0, HUT_H);
    g.lineStyle(1, PAL.wood, 0.9);
    for (let x = x0 + 16; x < x1; x += 16) g.lineBetween(x, top, x, y);
    for (let x = x0 + 64; x <= x1 - 92; x += 52) {
      g.fillStyle(PAL.sun, 1).fillRect(x, top + 30, 28, 26);
      g.lineStyle(1.8, PAL.deep, 1).strokeRect(x, top + 30, 28, 26).lineBetween(x + 14, top + 30, x + 14, top + 56);
    }
    g.lineStyle(1.5, PAL.deep, 1).strokeRect(x0, top, x1 - x0, HUT_H);
    // The stone footing, dug into the slope.
    for (let x = x0 - 6; x < x1 + 4; x += 21) g.fillStyle(mix(PAL.stone, PAL.card, rnd() * 0.35), 1).lineStyle(1.1, PAL.deep, 0.9).fillRoundedRect(x, y - 3, 20, 11, 4).strokeRoundedRect(x, y - 3, 20, 11, 4);
    // Under the eaves the wall is in shade.
    g.fillStyle(PAL.navy, 0.22).fillRect(x0, top, x1 - x0, 10);
    const roof = [{ x: x0 - 14, y: top }, { x: x1 + 14, y: top }, { x: x1 + 4, y: top - 18 }, { x: x0 - 4, y: top - 18 }];
    g.fillStyle(PAL.navy, 1).fillPoints(roof).strokePoints(roof, true);
    g.fillStyle(PAL.stone, 1).lineStyle(1, PAL.deep, 1);
    for (let x = x0 + 8; x < x1; x += 18 + rnd() * 12) {
      const r = 3.5 + rnd() * 2.5;
      g.fillEllipse(x, top - 20, r * 2.3, r * 1.7).strokeEllipse(x, top - 20, r * 2.3, r * 1.7);
    }
    for (const dx of this.hutDoors(st)) drawDoor(g, dx, y, 34, 92, true);
    g.lineStyle(3, PAL.wood, 1).lineBetween(x1 + 22, y - 12, x1 + 50, y - 12);
    g.lineStyle(2, PAL.wood, 1).lineBetween(x1 + 26, y - 12, x1 + 26, y).lineBetween(x1 + 46, y - 12, x1 + 46, y);
  }

  /** Only Fuji's long station huts stand across the trail; a refuge or camp sits beside it. */
  private across(st: Stop): boolean {
    return st.kind === 'hut' && this.m.id === 'fuji';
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
  private drawAlpineHut(g: Brush, st: Stop, y: number): void {
    // Two storeys well above a hiker's height, so the door is a real door.
    const x0 = st.x - 80;
    const x1 = st.x + 80;
    g.fillStyle(mix(PAL.stone, PAL.deep, 0.2), 1).fillRect(x0, y - 56, x1 - x0, 60);
    for (let row = 0; row < 6; row++) {
      for (let x = x0 + 4 + (row % 2) * 9; x < x1 - 8; x += 18) g.fillStyle(mix(PAL.stone, PAL.card, ((x * 7 + row * 5) % 5) * 0.1), 1).fillRoundedRect(x, y - 53 + row * 9, Math.min(15, x1 - 3 - x), 7, 2.5);
    }
    g.fillStyle(PAL.wood, 1).fillRect(x0, y - 112, x1 - x0, 56);
    g.lineStyle(1, PAL.deep, 0.6);
    for (let dy = 66; dy < 112; dy += 10) g.lineBetween(x0, y - dy, x1, y - dy);
    g.fillStyle(PAL.navy, 0.22).fillRect(x0, y - 112, x1 - x0, 9);
    g.lineStyle(1.5, PAL.deep, 1).strokeRect(x0, y - 112, x1 - x0, 112).lineBetween(x0, y - 56, x1, y - 56);
    for (const wx of [x0 + 18, st.x - 24]) {
      g.fillStyle(PAL.rust, 1).fillRect(wx - 7, y - 101, 7, 20).fillRect(wx + 18, y - 101, 7, 20);
      g.fillStyle(PAL.sun, 1).fillRect(wx, y - 101, 18, 20).lineStyle(1.3, PAL.deep, 1).strokeRect(wx, y - 101, 18, 20).lineBetween(wx + 9, y - 101, wx + 9, y - 81);
    }
    const roof: [number, number, number, number, number, number] = [x0 - 14, y - 110, x1 + 14, y - 110, st.x, y - 178];
    g.fillStyle(PAL.navy, 1).fillTriangle(...roof);
    g.lineStyle(1.6, PAL.deep, 1).strokeTriangle(...roof);
    drawDoor(g, st.x + DOOR_DX, y, 30, 84, false);
  }

  /** A crew camp: three tents, the nearest with an open door, and a flag. */
  private drawCamp(g: Brush, st: Stop, y: number): void {
    // A tent stands about two-thirds of a hiker's height.
    for (const [dx, color] of [[-80, PAL.ochre], [-18, PAL.green], [DOOR_DX, PAL.rust]] as const) {
      const x = st.x + dx;
      g.fillStyle(color, 1).fillTriangle(x - 32, y, x + 32, y, x, y - 48);
      g.fillStyle(PAL.navy, 0.2).fillTriangle(x + 10, y, x + 32, y, x, y - 48);
      g.lineStyle(1.6, PAL.deep, 1).strokeTriangle(x - 32, y, x + 32, y, x, y - 48);
      g.lineStyle(1, PAL.deep, 0.8).lineBetween(x - 32, y, x - 40, y + 3).lineBetween(x + 32, y, x + 40, y + 3);
    }
    g.fillStyle(PAL.deep, 1).fillTriangle(st.x + DOOR_DX - 12, y, st.x + DOOR_DX + 12, y, st.x + DOOR_DX, y - 28);
    this.drawFlag(g, st.x + 84, y, 48);
  }

  private drawFlag(g: Brush, x: number, y: number, h: number): void {
    const cloth = [{ x, y: y - h }, { x: x + 10, y: y - h + 2 }, { x: x + 20, y: y - h + 6 }, { x: x + 9, y: y - h + 10 }, { x, y: y - h + 13 }];
    g.lineStyle(2.2, PAL.wood, 1).lineBetween(x, y, x, y - h);
    g.fillStyle(PAL.rust, 1).fillPoints(cloth).lineStyle(1.1, PAL.deep, 1).strokePoints(cloth, true);
  }

  /** A landmark you pass: a stone cairn and a sign. */
  private drawCairn(g: Brush, st: Stop, y: number): void {
    g.lineStyle(1.3, PAL.deep, 1);
    for (const [dx, dy, r] of [[0, 6, 12], [-3, 17, 9], [2, 26, 7], [0, 33, 5]]) {
      g.fillStyle(mix(PAL.stone, PAL.card, dy / 90), 1).fillEllipse(st.x + dx, y - dy, r * 2.2, r * 1.4).strokeEllipse(st.x + dx, y - dy, r * 2.2, r * 1.4);
    }
    g.lineStyle(2.6, PAL.wood, 1).lineBetween(st.x + 31, y, st.x + 31, y - 30);
    g.fillStyle(PAL.straw, 1).fillRect(st.x + 18, y - 42, 28, 14).lineStyle(1.2, PAL.deep, 1).strokeRect(st.x + 18, y - 42, 28, 14).lineBetween(st.x + 23, y - 35, st.x + 41, y - 35);
  }

  private buildStops(): void {
    // Signs stand above the night's shade, so they can be read by it.
    const label = (x: number, y: number, s: string) => {
      const sign = text(this, x, y, s, 12, PAL.muted).setOrigin(0.5, 1).setDepth(91);
      this.signs.push(sign);
      this.skyText.push([sign, PAL.muted]);
    };
    const rnd = mulberry32(11);
    for (const st of this.m.stops) {
      const y = this.groundY(st.x);
      paint(this, { x: st.x - 175, y: y - 190, w: 390, h: 212 }, (b) => {
        if (st.kind === 'hut') this.drawHut(b, st, y, rnd);
        else if (st.kind === 'camp') this.drawCamp(b, st, y);
        else this.drawCairn(b, st, y);
      }).setDepth(6);
      label(st.x, y - (this.across(st) ? HUT_H + 34 : st.kind === 'hut' ? 186 : 80), `${st.name} · ${metres(st.m)}`); // above the hut's roof
    }
    const sx = this.m.summitX + 40;
    const sy = this.groundY(sx);
    paint(this, { x: sx - 6, y: sy - 56, w: 36, h: 60 }, (b) => this.drawFlag(b, sx, sy, 50)).setDepth(6);
    label(sx, sy - 84, `${this.m.summitName} · ${metres(this.m.summitM)}`); // above the tallest hiker's head
  }

  private buildHud(): void {
    const fixed = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(o: T): T => {
      o.setScrollFactor(0);
      o.setDepth(100);
      return o;
    };
    const touch = isTouch(this);
    const phone = isPhone(this);
    const name = fixed(title(this, 40, 24, `${this.m.name} · ${this.m.route}`, phone ? 25 : 19));
    this.clockText = fixed(text(this, 40, phone ? 60 : 56, '', phone ? 20 : 14, PAL.muted));
    this.altText = fixed(text(this, this.scale.width - 40, 26, '', phone ? 28 : 20, PAL.deep, '600').setOrigin(1, 0));
    const summit = fixed(text(this, this.scale.width - 40, 58, `Summit ${metres(this.m.summitM)}`, 13, PAL.muted).setOrigin(1, 0).setVisible(!phone));

    // No meters on the trail: a calm walk stays clear, and one line asks for care when it is needed.
    this.hud = fixed(this.add.image(0, 0, '__WHITE').setVisible(false));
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
    const hint = (t: Phaser.GameObjects.Text) => {
      this.hintText = fixed(t);
      this.tweens.add({ targets: t, alpha: 0, delay: 9000, duration: 1500 });
    };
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
    this.skyText.push([name, PAL.deep], [this.altText, PAL.deep], [this.toastText, PAL.deep], [this.clockText, PAL.muted], [summit, PAL.muted]);
    this.doorPrompt = text(this, 0, 0, '', phone ? 20 : 13, PAL.deep, '600').setOrigin(0.5, 1).setDepth(91).setVisible(false).setPadding(phone ? 24 : 10).setInteractive({ cursor: 'pointer' });
    this.skyText.push([this.doorPrompt, PAL.deep]);
    this.doorPrompt.on('pointerup', () => this.toggleHut());
  }

  /** Pencil can't be read on a dark sky: there the words are chalk. */
  private writeSky(chalk: boolean): void {
    for (const [t, ink] of this.skyText) {
      const color = css(chalk ? PAL.card : ink);
      if (t.style.color !== color) t.setColor(color);
    }
  }

  private missing(use: Use): number {
    return use === 'meds' ? this.body.ams : 100 - { eat: this.body.hunger, drink: this.body.thirst, heal: this.body.health }[use];
  }

  private drawHud(): void {
    const sky = this.sky();
    const names = [sky.hot ? 'Hot sun' : '', sky.rain ? 'Rain' : '', sky.snow ? 'Snow' : '', sky.wind ? 'Wind' : '', sky.fog ? 'Fog' : '', sky.whiteout ? 'Whiteout' : '', sky.cold ? 'Cold' : ''].filter(Boolean);
    this.clockText.setText(`Day ${Math.floor(this.minutes / 1440) + 1} · ${clock(this.minutes)} · ${names.length ? names.join(' · ') : 'Clear'}`);
    this.altText.setText(metres(this.alt(this.x)));

    const need = this.need();
    this.needText.setVisible(!!need);
    this.hud.setVisible(!!need);
    if (!need) return;
    const verb: Record<NeedAct, [string, string]> = { eat: ['Q', 'eat'], drink: ['E', 'drink'], heal: ['F', 'use first aid'], meds: ['G', 'take medicine'], jacketOn: ['L', 'put on your jacket'], jacketOff: ['L', 'take off your jacket'], sit: ['R', 'sit and rest'] };
    const how = need.act ? (hasKeys() ? `${verb[need.act][0]} · ${verb[need.act][1]}` : `tap to ${verb[need.act][1]}`) : need.advice;
    this.needText.setText(`${need.title} · ${how}`);
    const r = this.needText.getBounds();
    bakeCard(this, this.hud, Math.round(r.width), Math.round(r.height)).setPosition(r.x, r.y);
  }

  private need() {
    return topNeed(this.body, { has: (u) => !!pickItem(this.pack, u, this.missing(u)), ownsJacket: this.owns('downJacket'), wearing: this.layers, resting: this.resting });
  }

  private actOnNeed(): void {
    const act = this.need()?.act;
    if (act === 'jacketOn' || act === 'jacketOff') this.toggleJacket();
    else if (act === 'sit') this.toggleSit();
    else if (act) this.useItem(act);
  }

  /** Everything the hiker feels, for the bag. */
  private feeling(): string {
    const b = this.body;
    const all = [b.wet > 0.5 ? 'Wet' : '', b.hunger < 30 ? 'Hungry' : '', b.thirst < 30 ? 'Thirsty' : '', b.health < 30 ? 'Hurt' : '', severeAms(b.ams, this.alt(this.x)) ? 'HAPE / HACE' : b.ams >= SICK ? 'Altitude sick' : b.ams >= HEADACHE ? 'Headache' : '', b.warmth < HYPOTHERMIA ? 'Hypothermia' : b.warmth < SHIVER ? 'Shivering' : b.warmth > OVERHEAT ? 'Overheating' : '', b.blisters ? 'Blisters' : '', b.sprain ? 'Sprained ankle' : '', b.frostbite > 0 ? 'Frostbite' : '', b.stomachBug ? 'Stomach bug' : ''].filter(Boolean);
    return all.length ? all.join(' · ') : 'You feel fine.';
  }

  private toast(msg: string): void {
    // A key letter like "(E)" means nothing to a finger.
    this.toastText.setText(hasKeys() ? msg : msg.replace(/ \([A-Z]\)/g, '')).setAlpha(1);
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

  /** The five meters, out of sight until the bag is open, with ticks marking comfortable warmth. */
  private addMeters(c: Phaser.GameObjects.Container, x: number, y: number, gap: number, size: number, bar: { dx: number; dy: number; w: number; h: number }): void {
    const b = this.body;
    const rows: [string, number, boolean][] = [['Health', b.health, b.health < 30], ['Food', b.hunger, b.hunger < 30], ['Water', b.thirst, b.thirst < 30], ['Stamina', b.stamina, b.stamina < 15], ['Warmth', b.warmth, b.warmth < WARM_BAND[0] || b.warmth > WARM_BAND[1]]];
    rows.forEach(([label, v, low], i) => {
      c.add(text(this, x, y + i * gap, label, size, PAL.muted));
      c.add(meter(this, x + bar.dx, y + i * gap + bar.dy, bar.w, bar.h, v / 100, low ? PAL.rust : PAL.leaf));
    });
    const g = this.add.graphics().fillStyle(PAL.deep, 1);
    c.add(g);
    for (const t of WARM_BAND) g.fillRect(x + bar.dx + (bar.w * t) / 100 - bar.h / 10, y + 4 * gap + bar.dy - bar.h * 0.3, bar.h / 5, bar.h * 1.6);
  }

  private addUseButton(c: Phaser.GameObjects.Container, id: ItemId, x: number, y: number, w: number, h: number, size?: number): void {
    c.add(button(this, x, y, w, h, { eat: 'Eat', drink: 'Drink', heal: 'Use', meds: 'Take' }[ITEMS[id].use!], () => {
      this.consume(id);
      this.renderBag();
    }, { size }));
  }

  private addJacketButton(c: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, size?: number): void {
    c.add(button(this, x, y, w, h, this.layers ? 'Take off' : 'Put on', () => {
      this.toggleJacket();
      this.renderBag();
    }, { size }));
  }

  private addItemRow(c: Phaser.GameObjects.Container, id: ItemId, x: number, y: number, name: string, detail: string): void {
    c.add(itemIcon(this, id, x, y + 2));
    c.add(text(this, x + 44, y, name, 15, PAL.deep, '600'));
    c.add(text(this, x + 44, y + 20, detail, 12, PAL.muted));
  }

  private renderBag(): void {
    this.bagUi?.destroy();
    const c = this.panel();
    this.bagUi = c;
    if (isPhone(this)) return this.renderPhoneBag(c);
    const ids = carried(this.pack);
    const top = 56;
    const y0 = top + 240;
    // Gear bought at base camp gets its own column, so you can see it is with you.
    const gear = save.gear;
    const x0 = gear.length ? 140 : 360;
    const dx = x0 - 360;
    c.add(card(this, x0, top, gear.length ? 1000 : 560, Math.max(y0 - top + Math.max(ids.length, 1) * 42 + 64, 100 + gear.length * 42)));
    c.add(title(this, 392 + dx, top + 24, 'Bag', 21));
    this.addMeters(c, 392 + dx, top + 64, 24, 14, { dx: 88, dy: 4, w: 260, h: 10 });
    c.add(text(this, 392 + dx, top + 190, this.feeling(), 14, PAL.deep, '600').setWordWrapWidth(496));
    if (!ids.length) c.add(text(this, 392 + dx, y0 + 4, 'Nothing left. Huts sell food, water and first aid.', 14, PAL.muted));
    ids.forEach((id, i) => {
      const y = y0 + i * 42;
      this.addItemRow(c, id, 392 + dx, y, `${ITEMS[id].name} × ${this.pack[id]}`, ITEMS[id].desc);
      this.addUseButton(c, id, 790 + dx, y + 2, 96, 32);
    });
    if (gear.length) {
      const gx = x0 + 600;
      c.add(title(this, gx, top + 24, 'Gear', 21));
      c.add(text(this, gx, top + 52, 'Always with you. It works by itself.', 13, PAL.muted));
      gear.forEach((id, i) => {
        const y = top + 84 + i * 42;
        this.addItemRow(c, id, gx, y, ITEMS[id].name, ITEMS[id].desc);
        if (id === 'downJacket') this.addJacketButton(c, gx + 270, y + 2, 110, 32);
      });
    }
    c.add(button(this, 392 + dx, y0 + 8 + Math.max(ids.length, 1) * 42, 160, 38, `Close${keyHint('  (B)')}`, () => this.toggleBag()));
    c.setScrollFactor(0, 0, true);
  }

  /** The bag on a phone: one part at a time (food and water, how you feel, gear), in words a thumb can use. */
  private renderPhoneBag(c: Phaser.GameObjects.Container): void {
    const gear = save.gear;
    c.add(card(this, 160, 24, 960, 672));
    const tabs = [['items', 'Food & water'], ['feel', 'How you feel'], ['gear', 'Gear']] as const;
    tabs.slice(0, gear.length ? 3 : 2).forEach(([tab, name], i) =>
      c.add(button(this, 190 + i * 245, 44, 230, 64, name, () => {
        this.bagTab = tab;
        this.renderBag();
      }, { primary: this.bagTab === tab, size: 24 })));
    c.add(button(this, 930, 44, 160, 64, 'Close', () => this.toggleBag(), { size: 24 }));
    const icon = (id: ItemId, x: number, y: number) => c.add(itemIcon(this, id, x, y).setScale(1.5));
    if (this.bagTab === 'feel') {
      this.addMeters(c, 200, 150, 72, 28, { dx: 200, dy: 10, w: 640, h: 20 });
      c.add(text(this, 200, 530, this.feeling(), 30, PAL.deep, '600').setWordWrapWidth(880));
    } else if (this.bagTab === 'gear') {
      gear.forEach((id, i) => {
        const [x, y] = [200 + Math.floor(i / 5) * 460, 140 + (i % 5) * 104];
        icon(id, x, y);
        c.add(text(this, x + 70, y, ITEMS[id].name, 28, PAL.deep, '600'));
        if (id === 'downJacket') this.addJacketButton(c, x + 70, y + 40, 180, 56, 24);
        else c.add(text(this, x + 70, y + 40, ITEMS[id].desc, 20, PAL.muted).setWordWrapWidth(370));
      });
    } else {
      const ids = carried(this.pack);
      if (!ids.length) c.add(text(this, 200, 150, 'Nothing left. Huts sell food,\nwater and first aid.', 28, PAL.muted));
      ids.forEach((id, i) => {
        const y = 140 + i * 86;
        icon(id, 200, y);
        c.add(text(this, 270, y - 2, `${ITEMS[id].name} × ${this.pack[id]}`, 30, PAL.deep, '600'));
        c.add(text(this, 270, y + 38, ITEMS[id].desc, 22, PAL.muted));
        this.addUseButton(c, id, 930, y + 6, 160, 64, 26);
      });
    }
    c.setScrollFactor(0, 0, true);
  }

  private togglePause(): void {
    if (this.ended) return;
    if (this.bagUi) return this.toggleBag();
    if (this.hutUi || this.stay) return this.toggleHut();
    // In a hut, Esc goes out by the nearer door.
    if (this.room) return this.leaveRoom(this.room.ui.x > 640);
    if (this.eventUi) return; // an encounter needs an answer first
    this.paused = !this.paused;
    this.pauseUi?.destroy();
    this.pauseUi = undefined;
    if (!this.paused) return;
    const c = this.panel();
    c.add(card(this, 440, 170, 400, 380));
    c.add(title(this, 470, 196, 'Paused', 21));
    c.add(text(this, 470, 236, [wornGear(save.gear), '', keyHint('Food, water, first aid and how you feel are in your bag (B).\n\nA D / ← → walk · W / ↑ jump · Shift sprint · R sit · L jacket · M sound') || 'Food, water, first aid and how you feel are in your bag.'].join('\n'), 14, PAL.deep).setLineSpacing(4).setWordWrapWidth(340));
    c.add(button(this, 470, 486, 160, 40, `Resume${keyHint('  (Esc)')}`, () => this.togglePause(), { primary: true }));
    // Leave the climb for the title screen without reloading the page; the climb is not counted.
    c.add(button(this, 470, 436, 160, 40, 'Exit to title', () => this.scene.start('Title')));
    if (this.backTo === undefined) c.add(button(this, 650, 486, 160, 40, 'Turn back', () => this.turnBack()));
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
    const rgb = Phaser.Display.Color.IntegerToRGB(PAL.night);
    this.cameras.main.fadeOut(4000, rgb.r, rgb.g, rgb.b);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Goodnight'));
  }

  /** The way back is walked, so the safe-return pay is earned on foot. */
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
    return dim ? c.add(this.add.rectangle(-dx, 0, this.scale.width, VIEW_H, PAL.night, 0.3).setOrigin(0)) : c;
  }

  private openEvent(id: EventId): void {
    this.paused = true;
    this.resting = false;
    const now = (): Trail => ({ body: this.body, pack: this.pack, minutes: this.minutes, coins: save.coins, aheadPx: 0 });
    const ev = trailEvent(id, now(), { animal: this.m.animal, bottles: this.bottles, filter: this.owns('filter'), trait: this.def.trait, altitudeM: feltAltitude(this.alt(this.x), this.owns('oxygen')), fits: (item) => fits(this.pack, save.gear, this.def.trait, item) });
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
    const ui = new HutInterior(this, {
      def: this.def,
      twoDoors: this.across(door.st),
      fromRight: this.across(door.st) && door.x === this.hutDoors(door.st)[1],
      width: this.scale.width,
      onUse: () => this.toggleHut(true),
    });
    this.room = { st: door.st, ui };
    this.writeSky(false); // the room is lit
    this.hintText.setVisible(false); // it would lie across the beams
    // "There is a hut here" and other trail news don't belong inside.
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setAlpha(0);
  }

  /** What standing at each place in a hut offers, as its prompt says. */
  private spotPrompt(spot: Spot): string {
    const how = isTouch(this) ? 'Tap here' : spot === 'table' ? 'R' : 'S';
    if (spot === 'counter') return `${how} · Buy supplies`;
    if (spot === 'table') return `${how} · Sit down and rest · ${HUT_REST_MIN} min`;
    if (spot === 'beds') {
      return `${how} · Stay the night · ${coins(NIGHT_PRICE)}${!this.canSleep() ? ' (not after 05:00)' : save.coins < NIGHT_PRICE ? ' (not enough coins)' : ''}`;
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
      if (!this.canSleep() || save.coins < NIGHT_PRICE) return;
      save.coins -= NIGHT_PRICE;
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
    c.add(title(this, 392, 126, `${st.name} · ${metres(st.m)}`, 21));
    c.add(text(this, 392, 158, 'Your crew has the tents up and is cooking. Meals are included.', 13, PAL.muted));
    c.add(text(this, 392, 190, `Food ${Math.round(b.hunger)} · Water ${Math.round(b.thirst)} · Stamina ${Math.round(b.stamina)} · Health ${Math.round(b.health)}${b.wet > 0.5 ? ' · Wet' : ''} · Used to ${metres(b.ceilingM)}`, 14, PAL.deep));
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
    c.add(title(this, 392, 136, `${st.name} · hut shop`, 21));
    c.add(text(this, 392, 168, 'Everything here is carried up the mountain, so prices rise with altitude.', 13, PAL.muted));
    c.add(text(this, 888, 136, coins(save.coins), 16, PAL.deep, '600').setOrigin(1, 0));
    CONSUMABLES.forEach((id, i) => {
      const item = ITEMS[id];
      const price = hutPrice(item.price, this.m, st.m);
      const y = 206 + i * 42;
      this.addItemRow(c, id, 392, y, item.name, `${item.desc} · you carry ${this.pack[id] ?? 0}`);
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
      drawHiker(this.hikerGfx, this.def, { ...STANDING, sitting: true, asleep: night });
      this.hikerGfx.setPosition(doorX, this.groundY(doorX));
    }
    sound.sfx('rustle');
    this.tickStay(0);
  }

  /** Paints the trail in view, and lets go of what is far behind. The camera only catches up with the hiker as a frame is drawn, so where it is heading counts too. */
  private showGround(): void {
    const w = this.scale.width;
    const views = [this.cameras.main.scrollX, this.x - CAM_LEAD - w / 2].map((x) => [x - 200, x + w + 200]);
    const near = (x0: number, spare: number) => views.some(([left, right]) => x0 + GROUND_CHUNK > left - spare && x0 < right + spare);
    for (const [x0, img] of this.groundChunks) {
      if (near(x0, GROUND_CHUNK)) continue;
      img.destroy();
      this.groundChunks.delete(x0);
    }
    for (let x0 = 0; x0 < this.m.worldW; x0 += GROUND_CHUNK) {
      if (near(x0, 0) && !this.groundChunks.has(x0)) this.groundChunks.set(x0, this.paintGround(x0));
    }
  }

  private tickStay(dt: number): void {
    const s = this.stay!;
    if (s.night) {
      s.elapsed += dt;
      // A clock running to 06:00, so the night is seen to pass rather than seeming to end at once.
      const t = s.fromMin + (wakeAt(s.fromMin) - s.fromMin) * Math.min(1, s.elapsed / NIGHT_SEC);
      s.dream?.setAlpha(fade(s.elapsed, NIGHT_SEC));
      s.label.setText(`Asleep at ${s.st.name} · ${clock(t)}`);
      if (s.elapsed >= NIGHT_SEC) this.endStay();
      return;
    }
    s.elapsed = Math.min(s.elapsed + dt * REST_MIN_PER_SEC, HUT_REST_MIN);
    this.body = restInHut(s.from, this.def.trait, s.st.m, s.elapsed);
    this.minutes = s.fromMin + s.elapsed;
    const sec = s.elapsed / REST_MIN_PER_SEC;
    if (this.room) this.drawBreath(sec, this.room.ui.screenX(), SEAT_Y);
    else this.drawBreath(sec, this.hikerGfx.x, this.hikerGfx.y - 44); // clear of the camp's sign
    s.label.setText(`Resting · ${Math.floor(s.elapsed)} of ${HUT_REST_MIN} min`);
    this.drawHud();
    if (s.elapsed >= HUT_REST_MIN) this.endStay();
  }

  /** The rest or night is over, or the rest was stopped: back on your feet, in the hut or at the tent's menu. */
  private endStay(): void {
    const s = this.stay!;
    this.stay = undefined;
    s.ui.destroy();
    this.drawBreath(0);
    if (s.night) {
      const r = sleepAtStop(this.body, { trait: this.def.trait, sleepM: s.st.m, dayMaxM: this.dayMaxM, minutes: this.minutes, meals: true });
      this.body = r.body;
      this.minutes = r.minutes;
      this.dayMaxM = s.st.m;
      this.toast(`Dinner, a night's sleep and breakfast. Day ${Math.floor(this.minutes / 1440) + 1}, 06:00.`);
    } else this.toast(s.elapsed >= HUT_REST_MIN ? 'A good rest. Stamina restored and clothes dried.' : `You get up after ${Math.floor(s.elapsed)} min.`);
    this.drawHud();
    if (this.room) return this.room.ui.stand();
    drawHiker(this.hikerGfx, this.def, { ...STANDING, phase: this.phase });
    this.hikerGfx.setPosition(this.x, this.y);
    this.renderHut(s.st);
  }

  private end(how: 'summit' | 'turnedBack'): void {
    if (this.ended) return;
    this.ended = true;
    this.paused = false;
    this.pauseUi?.destroy();
    this.registry.remove('weather'); // the next climb is a new day

    save.pack = this.pack;

    const result: RunResult = {
      reachedM: Math.round(this.maxAltM),
      summited: how === 'summit',
      health: this.body.health,
      hours: (this.minutes - DAY_START_MIN) / 60,
    };
    this.toast({ summit: `${this.m.summitName}! ${metres(this.m.summitM)}. You made it.`, turnedBack: 'Back down safely.' }[how]);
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
    this.showGround(); // even while time stands still, the camera may be settling
    const dt = Math.min(deltaMs, 50) / 1000;
    if (this.stay) return this.tickStay(dt);
    if (this.room) return this.updateRoom(dt);
    if (this.paused || this.ended) return;
    const startAltM = this.alt(this.x);
    let b = this.body;
    const sky = this.sky();
    const { rain, snow } = sky;
    const hour = this.hourOfDay();
    const dark = isDark(hour);

    const pointerDir = this.pointerDir(this.x - this.cameras.main.scrollX);
    if (pointerDir) this.resting = false;
    const dir = this.keyDir() || pointerDir;
    if (dir) this.facing = dir;
    const sprinting = dir !== 0 && (this.keys.SHIFT.isDown || this.touchSprint) && b.stamina > 5 && !b.sprain;
    const heavy = packWeight(this.pack, save.gear) > packCapacity(this.def.trait, save.gear) * 0.7;

    // Horizontal: every condition that slows a real hiker slows this one.
    let speed = sprinting ? SPRINT : WALK;
    speed *= traitSpeed(this.def.trait);
    if (this.owns('boots')) speed *= 1.08;
    if (heavy) speed *= 0.85;
    if (b.stamina < 15) speed *= 0.8;
    if (b.health < 30) speed *= 0.8;
    speed *= amsSpeed(b.ams) * warmthSpeed(b.warmth) * feetSpeed(b);
    if (rain && !this.owns('boots')) speed *= 0.92; // slippery
    speed *= weatherSpeed(sky);
    if (dark && !this.owns('headlamp')) speed *= 0.75;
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
        const landed = land(b, gy - this.airTop, this.owns('boots'));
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
    this.body = tickBody(b, { dtSec: dt, gainM: Math.max(0, this.alt(this.x) - startAltM), activity, ...sky, jacket: this.owns('rainJacket'), night: dark, layers: this.layers, sheltered: false, boots: this.owns('boots'), altitudeM: feltAltitude(this.alt(this.x), this.owns('oxygen')), trait: this.def.trait });
    this.minutes += dt * GAME_MIN_PER_SEC;
    this.maxAltM = Math.max(this.maxAltM, this.alt(this.x));
    this.dayMaxM = Math.max(this.dayMaxM, this.alt(this.x));

    const arrive = { hut: ' There is a hut here.', camp: ' Your crew has made camp here.', landmark: '' };
    // A hut stops you at its door, well short of its middle, so its message reaches further. Once a climb is enough: repeats on the way down are noise.
    for (const st of this.m.stops) this.once(`st-${st.name}`, Math.abs(this.x - st.x) < (this.across(st) ? HUT_HALF + 40 : 100), `${st.name} · ${metres(st.m)}.${arrive[st.kind]}`, false);
    const door = this.doorHere();
    this.doorPrompt.setVisible(!!door);
    if (door) {
      this.doorPrompt.setText(`${isTouch(this) ? 'Tap here' : 'S'} · ${door.st.kind === 'camp' ? 'Go to your tent' : 'Enter the hut'}`);
      // The tap padding adds room below the text.
      this.doorPrompt.setPosition(door.x, this.groundY(door.x) - (this.across(door.st) ? HUT_H + 54 : door.st.kind === 'hut' ? 204 : 88));
    }
    this.once('rain', rain, this.owns('rainJacket') ? 'Soft rain. Your jacket keeps you dry.' : 'Soft rain. A jacket would keep you dry.');
    this.once('snow', snow, this.owns('rainJacket') ? 'Snow is falling. Your jacket keeps it off.' : 'Snow is falling, settling on your shoulders.');
    this.once('wind', sky.wind, 'The wind picks up. Take it slowly.');
    this.once('fog', sky.fog, 'Fog drifts in. The world goes quiet and soft.');
    this.once('whiteout', sky.whiteout, 'Everything turns white. A hut is a cosy place to wait it out.');
    this.once('night', dark, this.owns('headlamp') ? 'Night falls. Your headlamp lights the way.' : 'Night falls. The stars come out; go gently.');
    this.once('hungry', this.body.hunger < 30, 'Your stomach rumbles. Time for a snack (Q).');
    this.once('thirsty', this.body.thirst < 30, 'A sip of water would be nice (E).');
    this.once('hurt', this.body.health < 30, 'You feel worn. Sit for a while (R), or rest in a hut.');
    this.once('headache', this.body.ams >= HEADACHE, 'The air is thin up here. Slow steps help.');
    this.once('shiver', this.body.warmth < SHIVER, this.layers || !this.owns('downJacket') ? 'A little chilly. Keep moving, or warm up in a hut.' : 'A little chilly. Your down jacket (L) would be cosy.');
    this.once('hypothermia', this.body.warmth < HYPOTHERMIA, 'You are cold. A hut or your jacket will warm you up.');
    this.once('overheat', this.body.warmth > OVERHEAT, this.layers ? 'Warm work. Take the jacket off (L).' : 'Warm work. Slow down and have a drink.');
    this.once('blisters', this.body.blisters, 'Your feet are sore. A night\'s sleep or a first-aid kit (F) will help.');
    this.once('frostbite', this.body.frostbite > 0, 'Your fingers are numb. Time to warm up.');
    this.once('severe', severeAms(this.body.ams, this.alt(this.x)), 'Your body is asking for lower ground. Head down a little, or take medicine (G).');
    this.once('sick', this.body.ams >= SICK, 'You feel the height. Going lower, or a night in a hut, will ease it.');

    if (this.encounters.length && this.x >= this.encounters[0].x && this.grounded) this.openEvent(this.encounters.shift()!.id);
    if (this.x >= this.m.summitX) {
      sound.sfx('summit');
      this.end('summit');
    } else if (this.backTo !== undefined && this.x <= this.backTo) this.end('turnedBack');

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
    this.life.update(dt, cam, this.x, { daylight: !dark, rain, chalk: this.night.alpha > CHALK_GLOOM });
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
      this.rainGfx.lineStyle(1.5, PAL.navy, rain ? 0.4 : 0.25);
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
    for (const s of this.signs) s.setAlpha(1 - this.fog.alpha);
    // Darkness fades in from 17:30 and out again by 06:00.
    const darkness = Math.max(Phaser.Math.Clamp((hour - 17.5) / 1.5, 0, 1), Phaser.Math.Clamp((6 - hour) / 1.5, 0, 1));
    const gloom = darkness * (this.owns('headlamp') ? 0.3 : 0.68) + (rain || snow ? 0.05 : 0);
    this.night.setAlpha(gloom);
    this.writeSky(gloom > CHALK_GLOOM);
    this.sun.setAlpha(rain || snow || sky.fog || sky.whiteout ? 0 : 1 - darkness);
    this.drawHud();
  }
}
