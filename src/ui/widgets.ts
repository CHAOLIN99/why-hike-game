import Phaser from 'phaser';
import { bake, paint, show } from '../art/paint';
import { BOOK, css, FONT, mix, PAL } from '../art/palette';
import { sound } from '../audio/sound';
import type { Mountain } from '../game/mountains';

export const hasKeys = (): boolean => !matchMedia('(pointer: coarse)').matches;
// Keyboard letters on labels mean nothing to someone playing with their fingers.
export const keyHint = (s: string): string => (hasKeys() ? s : '');

export const isTouch = (scene: Phaser.Scene): boolean => scene.sys.game.device.input.touch;
/** On a phone the whole game is drawn at about half size: text and controls grow to stay readable. */
export const isPhone = (scene: Phaser.Scene): boolean => isTouch(scene) && Math.min(screen.width, screen.height) < 500;

/** Screens are laid out for this width; on a wider screen (main.ts) menus sit in the middle. */
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const centre = (scene: Phaser.Scene): void => void scene.cameras.main.setScroll((VIEW_W - scene.scale.width) / 2, 0);

/** "1 coin", "267 coins". */
export const coins = (n: number): string => `${n} ${n === 1 ? 'coin' : 'coins'}`;

/** "3,776 m". */
export const metres = (m: number): string => `${Math.round(m).toLocaleString('en-US')} m`;

export function text(scene: Phaser.Scene, x: number, y: number, s: string, size: number, color: number, weight = '400'): Phaser.GameObjects.Text {
  return scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color: css(color), fontStyle: weight, resolution: 2 });
}

/** A title, in the picture-book face. */
export const title = (scene: Phaser.Scene, x: number, y: number, s: string, size: number, color: number = PAL.deep): Phaser.GameObjects.Text =>
  text(scene, x, y, s, size, color, '600').setFontFamily(BOOK);

/** Shows an image as a sheet of paper with a pencilled edge, w × h. */
export function bakeCard(scene: Phaser.Scene, img: Phaser.GameObjects.Image, w: number, h: number, selected = false): Phaser.GameObjects.Image {
  const key = `card-${w}-${h}-${selected}`;
  const box = { x: -4, y: -4, w: w + 8, h: h + 10 };
  const r = Math.min(h / 2, 14);
  bake(scene, key, box, (b) => {
    b.grain = 0.3; // words sit on it
    b.fillStyle(PAL.navy, 0.1).fillRoundedRect(1, 4, w, h, r);
    b.fillStyle(PAL.card, 1).fillRoundedRect(0, 0, w, h, r);
    b.lineStyle(selected ? 2.4 : 1.1, selected ? PAL.green : PAL.navy, selected ? 1 : 0.6).strokeRoundedRect(0, 0, w, h, r);
  });
  return show(img, key, box);
}

export const card = (scene: Phaser.Scene, x: number, y: number, w: number, h: number, selected = false): Phaser.GameObjects.Image =>
  bakeCard(scene, scene.add.image(x, y, '__WHITE'), w, h, selected);

/** A rounded button. Disabled buttons are drawn faded and ignore clicks. */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  opts: { primary?: boolean; enabled?: boolean; size?: number } = {},
): Phaser.GameObjects.Container {
  const { primary = false, enabled = true, size = 14 } = opts;
  const box = { x: -3, y: -3, w: w + 6, h: h + 6 };
  const g = scene.add.image(0, 0, '__WHITE');
  const draw = (hover: boolean) => {
    const key = `button-${w}-${h}-${primary}-${hover}`;
    bake(scene, key, box, (b) => {
      b.grain = 0.6;
      b.fillStyle(primary ? mix(PAL.green, PAL.deep, hover ? 0.3 : 0.12) : hover ? PAL.sky : PAL.card, 1).fillRoundedRect(0, 0, w, h, h / 2);
      b.lineStyle(1.4, PAL.deep, 0.9).strokeRoundedRect(0, 0, w, h, h / 2);
    });
    show(g, key, box);
  };
  draw(false);
  const t = text(scene, w / 2, h / 2, label, size, primary ? PAL.card : PAL.deep, '600').setOrigin(0.5);
  const c = scene.add.container(x, y, [g, t]).setSize(w, h).setAlpha(enabled ? 1 : 0.4);
  if (enabled) {
    // A container's tap area is measured from its centre, so shift it by half to cover what is drawn.
    c.setInteractive(new Phaser.Geom.Rectangle(w / 2, h / 2, w, h), Phaser.Geom.Rectangle.Contains);
    c.input!.cursor = 'pointer';
    c.on('pointerover', () => draw(true));
    c.on('pointerout', () => draw(false));
    c.on('pointerup', () => {
      sound.sfx('click');
      onClick();
    });
  }
  return c;
}

/** Opens the real mountain's own official page in a new tab, only when the player taps it. */
export const realMountain = (scene: Phaser.Scene, m: Mountain, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container =>
  button(scene, x, y, w, h, `Visit the real ${m.name} ↗`, () => window.open(m.link.url, '_blank', 'noopener'));

/** A brushed bar, value 0..1. */
export function meter(scene: Phaser.Scene, x: number, y: number, w: number, h: number, value: number, color: number): Phaser.GameObjects.Image {
  return paint(scene, { x: -2, y: -2, w: w + 4, h: h + 4 }, (b) => {
    b.fillStyle(PAL.sky, 0.6).fillRoundedRect(0, 0, w, h, h / 2);
    const v = Phaser.Math.Clamp(value, 0, 1);
    if (v > 0) b.fillStyle(color, 1).fillRoundedRect(0, 0, Math.max(h, w * v), h, h / 2);
    b.lineStyle(1, PAL.deep, 0.7).strokeRoundedRect(0, 0, w, h, h / 2);
  }).setPosition(x, y);
}
