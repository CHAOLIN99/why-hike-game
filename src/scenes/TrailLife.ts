import Phaser from 'phaser';
import { drawHiker, type Hat, type HikerDef } from '../art/hiker';
import { drawBird, drawIce, drawPlant, drawRock, drawTree } from '../art/nature';
import { mulberry32 } from '../art/noise';
import { PAL } from '../art/palette';
import type { Land } from '../game/mountains';
import { text } from '../ui/widgets';

const CHUNK = 1000;
const HATS: Hat[] = ['beanie', 'cap', 'band', 'none'];

/** What the trail life needs to know about a mountain. */
export interface TrailWorld {
  worldW: number;
  groundY(x: number): number;
  altAt(x: number): number;
  /** Buildings across the trail, entered by one door and left by the other. */
  huts: { left: number; right: number }[];
  /** Refuges and camps beside the trail, where other hikers sit down to rest. */
  camps: number[];
  /** Places kept clear of trees: x and half-width. */
  clear: { x: number; r: number }[];
  /** Trees stop at the treeline; low shrubs go a little higher. */
  treelineM: number;
  shrublineM: number;
  /** Snow and glacier lie above this height. */
  snowM: number;
  land: Land;
  /** What passing hikers say, to someone climbing and to someone descending. */
  greetings: { up: string[]; down: string[] };
}

interface Npc {
  def: HikerDef;
  gfx: Phaser.GameObjects.Graphics;
  bubble: Phaser.GameObjects.Text;
  x: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  restLeft: number;
  /** Seconds left inside a hut; while inside the hiker is hidden. */
  insideLeft: number;
  /** Where they come out: the hut's other door. */
  exitX: number;
  talkCooldown: number;
  bubbleLeft: number;
}

interface Bird {
  x: number;
  y: number;
  vx: number;
  phase: number;
}

/** Other hikers, trees, shrubs and birds along a trail. */
export class TrailLife {
  private chunks: { g: Phaser.GameObjects.Graphics; x0: number; x1: number }[] = [];
  private npcs: Npc[] = [];
  private birds: Bird[] = [];
  private birdGfx: Phaser.GameObjects.Graphics;

  constructor(
    private scene: Phaser.Scene,
    private world: TrailWorld,
  ) {
    this.buildFlora();
    for (let i = 0; i < 14; i++) this.npcs.push(this.makeNpc(this.outsideHuts(300 + Math.random() * (world.worldW - 600))));
    this.birdGfx = scene.add.graphics().setScrollFactor(0).setDepth(3);
  }

  private nearClearing(x: number): boolean {
    return this.world.clear.some((c) => Math.abs(c.x - x) < c.r);
  }

  /** Moves a point that falls inside a hut to just outside its nearer door. */
  private outsideHuts(x: number): number {
    for (const h of this.world.huts) if (x > h.left && x < h.right) return x - h.left < h.right - x ? h.left - 10 : h.right + 10;
    return x;
  }

  private buildFlora(): void {
    const { world } = this;
    const rnd = mulberry32(21);
    for (let x0 = 0; x0 < world.worldW; x0 += CHUNK) {
      const g = this.scene.add.graphics().setDepth(4);
      for (let x = x0; x < x0 + CHUNK; x += 18 + rnd() * 30) {
        const alt = world.altAt(x);
        if (this.nearClearing(x)) continue;
        // Trees thin out and shrink towards the treeline, like the larches above Fuji's 5th Station.
        const below = Phaser.Math.Clamp((world.treelineM - alt) / 200, 0, 1);
        const ground = world.groundY(x);
        const y = ground + 6 + rnd() * 6;
        const { land } = world;
        if (rnd() < below * 0.55) {
          const h = (40 + rnd() * 50) * (0.45 + 0.55 * below);
          drawTree(g, land.tree, x, y, h, (rnd() - 0.5) * 6 + (below < 0.5 ? 3 : 0));
        } else if (alt >= world.snowM) {
          // Rock still breaks through the snow here and there.
          if (land.ice && rnd() < 0.1) drawIce(g, land.ice, x, ground + 2, 14 + rnd() * 26);
          else if (rnd() < 0.05) drawRock(g, land.rock, x, ground + 4, 8 + rnd() * 10);
        } else if (alt < world.shrublineM) {
          if (rnd() < 0.18) drawPlant(g, land.plant, x, y - 4, 14 + rnd() * 12);
        } else if (rnd() < 0.2) {
          drawRock(g, land.rock, x, ground + 4, 6 + rnd() * 10);
        }
      }
      this.chunks.push({ g, x0, x1: x0 + CHUNK });
    }
  }

  private makeNpc(x: number): Npc {
    const def: HikerDef = {
      name: 'hiker',
      trait: 'warm',
      perk: '',
      drawback: '',
      pack: Math.floor(Math.random() * 4) as HikerDef['pack'],
      hat: HATS[Math.floor(Math.random() * HATS.length)],
      scale: 0.9 + Math.random() * 0.16,
    };
    return {
      def,
      gfx: this.scene.add.graphics().setDepth(9).setAlpha(0.8),
      bubble: text(this.scene, 0, 0, '', 12, PAL.deep, '600').setOrigin(0.5, 1).setDepth(11).setVisible(false),
      x,
      dir: Math.random() < 0.7 ? 1 : -1,
      speed: 55 + Math.random() * 40,
      phase: Math.random() * 6,
      restLeft: 0,
      insideLeft: 0,
      exitX: 0,
      talkCooldown: 0,
      bubbleLeft: 0,
    };
  }

  update(dt: number, cam: Phaser.Cameras.Scene2D.Camera, playerX: number, sky: { daylight: boolean; rain: boolean }): void {
    const left = cam.scrollX - 100;
    const right = cam.scrollX + this.scene.scale.width + 100;
    for (const c of this.chunks) c.g.setVisible(c.x1 > cam.scrollX - 120 && c.x0 < cam.scrollX + this.scene.scale.width + 120);
    for (const n of this.npcs) this.updateNpc(n, dt, left, right, playerX);
    this.updateBirds(dt, sky.daylight && !sky.rain && this.world.altAt(playerX) < 3200);
  }

  private updateNpc(n: Npc, dt: number, left: number, right: number, playerX: number): void {
    const { world } = this;
    if (n.insideLeft > 0) {
      n.insideLeft -= dt;
      if (n.insideLeft <= 0) n.x = n.exitX; // out through the far door
    } else if (n.restLeft > 0) n.restLeft -= dt;
    else {
      const rise = (world.groundY(n.x) - world.groundY(n.x + n.dir * 4)) / 4;
      const step = n.dir * n.speed * (1 - Phaser.Math.Clamp(rise, 0, 1) * 0.6) * dt;
      // At a hut's near door, hikers go in: half pass straight through, half stop inside a while.
      const hut = world.huts.find((h) => (n.dir === 1 ? n.x <= h.left && n.x + step > h.left : n.x >= h.right && n.x + step < h.right));
      if (hut) {
        n.x = n.dir === 1 ? hut.left : hut.right;
        n.exitX = n.dir === 1 ? hut.right + 4 : hut.left - 4;
        n.insideLeft = Math.random() < 0.5 ? 8 + Math.random() * 12 : 1.5 + Math.random() * 1.5;
      } else {
        // Hikers often sit down for a rest by a camp.
        if (world.camps.some((c) => (n.x - c) * (n.x + step - c) <= 0) && Math.random() < 0.5) n.restLeft = 8 + Math.random() * 12;
        n.x += step;
        n.phase += Math.abs(step) / 13;
      }
    }
    // Off either end of the trail: come back somewhere out of the player's sight.
    if (n.x < 50 || n.x > world.worldW - 50) {
      const fresh = this.makeNpc(0);
      n.gfx.destroy();
      n.bubble.destroy();
      Object.assign(n, fresh, { x: this.outsideHuts(Phaser.Math.Clamp(playerX + (Math.random() < 0.5 ? -1 : 1) * (900 + Math.random() * 3000), 100, world.worldW - 100)) });
    }

    const onScreen = n.x > left && n.x < right && n.insideLeft <= 0;
    n.gfx.setVisible(onScreen);
    n.talkCooldown -= dt;
    n.bubbleLeft -= dt;
    if (onScreen) {
      const resting = n.restLeft > 0;
      drawHiker(n.gfx, n.def, { phase: n.phase, move: resting ? 0 : 1, airborne: false, vy: 0, sitting: resting });
      const y = world.groundY(n.x);
      n.gfx.setPosition(n.x, y).setScale(n.dir * n.def.scale, n.def.scale);
      if (Math.abs(n.x - playerX) < 70 && n.talkCooldown <= 0) {
        const lines = n.dir === 1 ? world.greetings.up : world.greetings.down;
        n.bubble.setText(lines[Math.floor(Math.random() * lines.length)]);
        n.bubbleLeft = 2.2;
        n.talkCooldown = 25;
      }
      n.bubble.setPosition(n.x, y - 72);
    }
    n.bubble.setVisible(onScreen && n.bubbleLeft > 0);
  }

  private updateBirds(dt: number, canSpawn: boolean): void {
    if (canSpawn && this.birds.length === 0 && Math.random() < dt * 0.05) {
      const y = 130 + Math.random() * 130;
      const vx = -(70 + Math.random() * 40);
      const count = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) this.birds.push({ x: this.scene.scale.width + 20 + i * 22, y: y + (i % 2) * 12 - i * 3, vx, phase: Math.random() * 6 });
    }
    const g = this.birdGfx;
    g.clear();
    for (const b of this.birds) {
      b.x += b.vx * dt;
      b.phase += dt * 9;
      drawBird(g, b.x, b.y + Math.sin(b.phase * 0.15) * 4, Math.sin(b.phase));
    }
    this.birds = this.birds.filter((b) => b.x > -40);
  }
}
