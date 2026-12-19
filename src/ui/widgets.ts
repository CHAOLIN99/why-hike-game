import Phaser from 'phaser';
import { css, FONT, PAL } from '../art/palette';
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

export function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number, selected = false): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(PAL.card, 1);
  g.fillRoundedRect(x, y, w, h, 12);
  g.lineStyle(selected ? 2 : 1, selected ? PAL.deep : PAL.sky, 1);
  g.strokeRoundedRect(x, y, w, h, 12);
  return g;
}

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
  const g = scene.add.graphics();
  const draw = (hover: boolean) => {
    g.clear();
    g.fillStyle(primary ? PAL.deep : hover ? PAL.bg : PAL.card, 1);
    g.fillRoundedRect(0, 0, w, h, h / 2);
    g.lineStyle(1.5, primary ? PAL.deep : PAL.steel, 1);
    g.strokeRoundedRect(0, 0, w, h, h / 2);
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

/** A pill-shaped bar, value 0..1. */
export function meter(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, value: number, color: number): void {
  g.fillStyle(PAL.sky, 0.35);
  g.fillRoundedRect(x, y, w, h, h / 2);
  const v = Phaser.Math.Clamp(value, 0, 1);
  if (v > 0) {
    g.fillStyle(color, 1);
    g.fillRoundedRect(x, y, Math.max(h, w * v), h, h / 2);
  }
}
