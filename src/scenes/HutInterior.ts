import Phaser from 'phaser';
import { drawHiker, HIKERS, makeHiker, STANDING, type HikerDef } from '../art/hiker';
import { drawCounter, drawDoor, drawRoom, drawTable, type RoomPlan } from '../art/hut';
import { drawItemIcon } from '../art/icons';
import { paint } from '../art/paint';
import { PAL } from '../art/palette';
import { CONSUMABLES } from '../game/items';
import { isPhone, text, VIEW_H, VIEW_W } from '../ui/widgets';

export type Spot = 'leftDoor' | 'rightDoor' | 'counter' | 'table' | 'beds';

const FLOOR = 492;
const CEILING = 116;
const DOOR_W = 44;
const DOOR_H = 124;
/** How close to a door, the counter, the table or the beds the hiker has to stand to use it. */
const REACH = 40;
const WALK = 85;
/** Where a hiker sitting at the table has their feet, on screen. */
export const SEAT_Y = FLOOR - 24;
const LOWER_DECK = 40;
const UPPER_DECK = 150;

/** The counter's middle, with its shelves and the keeper; customers stand at its near end. */
const COUNTER_X = 360;
/** The table's centre: its near chair is where the hiker sits. */
const TABLE_X = 640;
/** Where each place to use stands; the hiker uses the nearest one within reach. The table's is its near chair. */
const SPOTS: Record<Spot, number> = { leftDoor: 90, counter: 222, table: TABLE_X - 84, beds: 990, rightDoor: 1190 };

/**
 * Inside a hut: a tall timber room the hiker walks through with A/D. Fuji's station
 * huts have a door at each end; an Alpine refuge has one. The counter, the table and
 * the bunks are used by standing at them and pressing S, or R at the table (or tapping the prompt).
 */
export class HutInterior {
  x: number;
  private readonly c: Phaser.GameObjects.Container;
  private readonly hiker: Phaser.GameObjects.Image;
  private readonly prompt: Phaser.GameObjects.Text;
  private readonly spots: Spot[];
  private facing: number;
  private phase = 0;
  private move = 0;
  private seated = false;

  constructor(
    scene: Phaser.Scene,
    private readonly o: { def: HikerDef; twoDoors: boolean; fromRight: boolean; width: number; onUse: () => void },
  ) {
    const dx = (o.width - VIEW_W) / 2;
    this.c = scene.add.container(dx, 0).setScrollFactor(0).setDepth(95);
    this.spots = o.twoDoors ? ['leftDoor', 'counter', 'table', 'beds', 'rightDoor'] : ['leftDoor', 'counter', 'table', 'beds'];
    const doors = o.twoDoors ? [SPOTS.leftDoor, SPOTS.rightDoor] : [SPOTS.leftDoor];
    const plan: RoomPlan = { left: -dx, right: o.width - dx, ceiling: CEILING, floor: FLOOR, doors, counter: COUNTER_X, beds: SPOTS.beds };

    this.c.add(paint(scene, { x: plan.left, y: 0, w: o.width, h: VIEW_H }, (b) => {
      drawRoom(b, plan);
      for (const d of doors) drawDoor(b, d, FLOOR, DOOR_W, DOOR_H, false);
      CONSUMABLES.forEach((id, i) => drawItemIcon(b, id, COUNTER_X - 108 + (i % 4) * 58, i < 4 ? FLOOR - 220 : FLOOR - 160));
    }));
    this.c.add(text(scene, COUNTER_X, FLOOR - 236, 'Shop', 14, PAL.deep, '600').setOrigin(0.5, 1));

    const person = (def: HikerDef, x: number, y: number, flip: number, pose: { sitting?: boolean; asleep?: boolean }) => {
      const g = makeHiker(scene);
      drawHiker(g, def, { ...STANDING, ...pose });
      this.c.add(g.setPosition(x, y).setScale(flip * def.scale, def.scale));
    };
    // The keeper goes in before the counter, so stands behind it, on a step: shown from the chest up, feet out of sight.
    person(HIKERS[3], COUNTER_X - 40, FLOOR - 16, -1, {});
    this.c.add(paint(scene, { x: COUNTER_X - 130, y: FLOOR - 80, w: TABLE_X - COUNTER_X + 240, h: 90 }, (b) => {
      drawCounter(b, COUNTER_X, FLOOR);
      drawTable(b, TABLE_X, FLOOR);
    }));
    person(HIKERS[2], TABLE_X + 84, SEAT_Y, -1, { sitting: true });
    person(HIKERS[1], SPOTS.beds + 50, FLOOR - UPPER_DECK, 1, { sitting: true, asleep: true });

    this.x = o.fromRight ? SPOTS.rightDoor : SPOTS.leftDoor;
    this.facing = o.fromRight ? -1 : 1;
    this.hiker = makeHiker(scene);
    this.c.add(this.hiker);
    // Its own scroll factor too: the container's doesn't reach a Text's click area.
    const phone = isPhone(scene);
    this.prompt = text(scene, 0, 0, '', phone ? 20 : 14, PAL.deep, '600').setOrigin(0.5, 1).setPadding(phone ? 24 : 10).setScrollFactor(0).setInteractive({ cursor: 'pointer' });
    this.prompt.on('pointerup', () => o.onUse());
    this.c.add(this.prompt);
    this.draw();
  }

  /** The hiker's x on screen, for walking towards a finger held left or right of them. */
  screenX(): number {
    return this.c.x + this.x;
  }

  /** The door, counter, table or bunks the hiker stands at, if any. */
  spot(): Spot | undefined {
    if (this.seated) return undefined;
    return this.spots.find((s) => Math.abs(this.x - SPOTS[s]) < REACH);
  }

  update(dt: number, dir: number): void {
    if (this.seated) return;
    if (dir) this.facing = dir;
    const end = this.o.twoDoors ? SPOTS.rightDoor : SPOTS.beds + 160;
    const nx = Phaser.Math.Clamp(this.x + dir * WALK * dt, SPOTS.leftDoor, end);
    this.move += ((nx !== this.x ? 1 : 0) - this.move) * Math.min(1, dt * 10);
    this.phase += Math.abs(nx - this.x) / 13;
    this.x = nx;
    this.draw();
  }

  setPrompt(s: string | undefined): void {
    this.prompt.setVisible(!!s);
    // At a door the prompt clears the door frame rather than sitting over it.
    if (s) this.prompt.setText(s).setPosition(this.x, FLOOR - (this.spot()?.endsWith('Door') ? DOOR_H + 4 : 96));
  }

  /** Sits down on the chair at the table, or lies asleep on the lower bunk. */
  sit(asleep: boolean): void {
    this.seated = true;
    this.setPrompt(undefined);
    if (!asleep) this.x = SPOTS.table;
    const [x, y] = asleep ? [SPOTS.beds - 50, FLOOR - LOWER_DECK] : [this.x, SEAT_Y];
    drawHiker(this.hiker, this.o.def, { ...STANDING, sitting: true, asleep });
    this.hiker.setPosition(x, y).setScale(this.o.def.scale, this.o.def.scale);
  }

  stand(): void {
    this.seated = false;
    this.draw();
  }

  destroy(): void {
    this.c.destroy();
  }

  private draw(): void {
    drawHiker(this.hiker, this.o.def, { ...STANDING, phase: this.phase, move: this.move });
    this.hiker.setPosition(this.x, FLOOR).setScale(this.facing * this.o.def.scale, this.o.def.scale);
  }
}
