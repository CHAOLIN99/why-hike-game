import Phaser from 'phaser';
import type { ItemId } from '../game/items';
import { stamp, type Brush } from './paint';
import { shape } from './nature';
import { PAL } from './palette';

/** An item's picture as an image, its top-left at (x, y). */
export const itemIcon = (scene: Phaser.Scene, id: ItemId, x: number, y: number): Phaser.GameObjects.Image =>
  stamp(scene, `icon-${id}`, { x: -2, y: -2, w: 36, h: 36 }, (b) => drawItemIcon(b, id, 0, 0), 3).setPosition(x, y);

/**
 * Small painted item icons, drawn in a 32×32 box with (x, y) at its top-left. Drawn in code
 * rather than emoji so they match the palette and look the same on every device.
 */
export function drawItemIcon(g: Brush, id: ItemId, x: number, y: number): void {
  const ink = PAL.deep;
  g.lineStyle(1.2, ink, 1);
  switch (id) {
    case 'riceBall': // onigiri with a nori wrap
      g.fillStyle(PAL.card, 1);
      g.fillTriangle(x + 16, y + 4, x + 3, y + 27, x + 29, y + 27);
      g.strokeTriangle(x + 16, y + 4, x + 3, y + 27, x + 29, y + 27);
      g.fillStyle(ink, 1);
      g.fillRect(x + 11, y + 18, 10, 9);
      break;
    case 'energyBar': // wrapped bar with crimped ends
      g.fillStyle(PAL.ochre, 1);
      g.fillRoundedRect(x + 4, y + 11, 24, 10, 2);
      g.strokeRoundedRect(x + 4, y + 11, 24, 10, 2);
      g.fillStyle(PAL.rust, 1);
      g.fillTriangle(x + 4, y + 11, x + 4, y + 21, x + 1, y + 16);
      g.fillTriangle(x + 28, y + 11, x + 28, y + 21, x + 31, y + 16);
      g.fillStyle(PAL.card, 1);
      g.fillRect(x + 11, y + 14, 10, 4);
      break;
    case 'water': // clear bottle with a cap and label
      g.fillStyle(PAL.ice, 0.8);
      g.fillRoundedRect(x + 10, y + 7, 12, 22, 4);
      g.strokeRoundedRect(x + 10, y + 7, 12, 22, 4);
      g.fillStyle(PAL.navy, 1);
      g.fillRect(x + 12, y + 3, 8, 4);
      g.fillStyle(PAL.card, 1);
      g.fillRect(x + 10, y + 15, 12, 6);
      break;
    case 'sportsDrink': // can
      g.fillStyle(PAL.rust, 1);
      g.fillRoundedRect(x + 9, y + 5, 14, 23, 3);
      g.strokeRoundedRect(x + 9, y + 5, 14, 23, 3);
      g.fillStyle(PAL.card, 1);
      g.fillRect(x + 9, y + 13, 14, 5);
      g.lineBetween(x + 12, y + 5, x + 20, y + 5);
      break;
    case 'firstAid': // box with a cross
      g.fillStyle(PAL.card, 1);
      g.fillRoundedRect(x + 4, y + 8, 24, 19, 4);
      g.strokeRoundedRect(x + 4, y + 8, 24, 19, 4);
      g.strokeRoundedRect(x + 12, y + 4, 8, 5, 2);
      g.fillStyle(PAL.rust, 1);
      g.fillRect(x + 14, y + 11, 4, 13);
      g.fillRect(x + 9.5, y + 15.5, 13, 4);
      break;
    case 'trekkingPack': // a backpack with a lid and a front pocket; the expedition one is taller
    case 'expeditionPack': {
      const top = id === 'expeditionPack' ? 2 : 8;
      g.fillStyle(PAL.green, 1);
      g.fillRoundedRect(x + 8, y + top, 16, 29 - top, 5);
      g.strokeRoundedRect(x + 8, y + top, 16, 29 - top, 5);
      g.fillStyle(PAL.navy, 1);
      g.fillRoundedRect(x + 8, y + top, 16, 6, 3);
      g.fillStyle(PAL.leaf, 1);
      g.fillRoundedRect(x + 11, y + 19, 10, 7, 2);
      g.strokeRoundedRect(x + 11, y + 19, 10, 7, 2);
      break;
    }
    case 'meds': // a blister pack of pills
      g.fillStyle(PAL.card, 1);
      g.fillRoundedRect(x + 5, y + 6, 22, 22, 3);
      g.strokeRoundedRect(x + 5, y + 6, 22, 22, 3);
      g.fillStyle(PAL.ochre, 1);
      for (const [dx, dy] of [[11, 12], [21, 12], [11, 22], [21, 22]]) g.fillCircle(x + dx, y + dy, 3);
      break;
    case 'rainJacket': // jacket with hood and zip
      g.fillStyle(PAL.ochre, 1);
      shape(g, [{ x: x + 10, y: y + 6 }, { x: x + 22, y: y + 6 }, { x: x + 30, y: y + 14 }, { x: x + 26, y: y + 18 }, { x: x + 24, y: y + 15 }, { x: x + 24, y: y + 29 }, { x: x + 8, y: y + 29 }, { x: x + 8, y: y + 15 }, { x: x + 6, y: y + 18 }, { x: x + 2, y: y + 14 }]);
      g.lineBetween(x + 16, y + 8, x + 16, y + 29);
      break;
    case 'boots': // hiking boot
      g.fillStyle(PAL.wood, 1);
      shape(g, [{ x: x + 8, y: y + 4 }, { x: x + 18, y: y + 4 }, { x: x + 19, y: y + 17 }, { x: x + 29, y: y + 21 }, { x: x + 29, y: y + 26 }, { x: x + 6, y: y + 26 }]);
      g.fillStyle(ink, 1);
      g.fillRect(x + 6, y + 25, 23, 4);
      break;
    case 'headlamp': // strap, lamp and a beam
      g.strokeEllipse(x + 12, y + 16, 18, 14);
      g.fillStyle(PAL.sun, 1);
      g.fillCircle(x + 21, y + 16, 5);
      g.strokeCircle(x + 21, y + 16, 5);
      g.lineStyle(1.4, PAL.ochre, 1);
      g.lineBetween(x + 27, y + 12, x + 31, y + 9);
      g.lineBetween(x + 27, y + 16, x + 32, y + 16);
      g.lineBetween(x + 27, y + 20, x + 31, y + 23);
      break;
    case 'crampons': // ice axe over a crampon's row of spikes
      g.fillStyle(PAL.stone, 1);
      g.fillRect(x + 3, y + 22, 26, 3);
      for (let i = 0; i < 5; i++) g.fillTriangle(x + 4 + i * 6, y + 25, x + 8 + i * 6, y + 25, x + 6 + i * 6, y + 30);
      g.lineStyle(2.2, ink, 1);
      g.lineBetween(x + 10, y + 19, x + 22, y + 4);
      g.fillStyle(ink, 1);
      g.fillTriangle(x + 15, y + 2, x + 29, y + 6, x + 22, y + 6);
      g.fillRect(x + 17, y + 3, 3, 6);
      break;
    case 'filter': // squeeze pouch with a filter cartridge and drops
      g.fillStyle(PAL.ice, 1);
      g.fillRoundedRect(x + 5, y + 14, 14, 16, 4);
      g.strokeRoundedRect(x + 5, y + 14, 14, 16, 4);
      g.fillStyle(PAL.card, 1);
      g.fillRect(x + 8, y + 3, 8, 11);
      g.strokeRect(x + 8, y + 3, 8, 11);
      g.lineBetween(x + 8, y + 7, x + 16, y + 7);
      g.fillStyle(PAL.navy, 1);
      g.fillCircle(x + 24, y + 18, 2.2);
      g.fillCircle(x + 27, y + 25, 2.2);
      break;
    case 'downJacket': // puffy jacket: body and sleeves in stitched baffles
      g.fillStyle(PAL.navy, 1);
      g.fillRoundedRect(x + 9, y + 4, 14, 25, 4);
      g.strokeRoundedRect(x + 9, y + 4, 14, 25, 4);
      g.fillRoundedRect(x + 2, y + 7, 7, 19, 3);
      g.strokeRoundedRect(x + 2, y + 7, 7, 19, 3);
      g.fillRoundedRect(x + 23, y + 7, 7, 19, 3);
      g.strokeRoundedRect(x + 23, y + 7, 7, 19, 3);
      g.lineStyle(1, PAL.ice, 1);
      for (const dy of [11, 17, 23]) g.lineBetween(x + 2, y + dy, x + 30, y + dy);
      g.lineBetween(x + 16, y + 4, x + 16, y + 29);
      break;
    case 'oxygen': // bottle with a valve, a hose and a mask
      g.fillStyle(PAL.green, 1);
      g.fillRoundedRect(x + 4, y + 8, 11, 21, 4);
      g.strokeRoundedRect(x + 4, y + 8, 11, 21, 4);
      g.fillStyle(ink, 1);
      g.fillRect(x + 7, y + 3, 5, 5);
      g.lineStyle(1.6, ink, 1);
      g.strokePoints([{ x: x + 12, y: y + 5 }, { x: x + 20, y: y + 5 }, { x: x + 22, y: y + 14 }]);
      g.fillStyle(PAL.card, 1);
      g.fillEllipse(x + 24, y + 19, 12, 10);
      g.strokeEllipse(x + 24, y + 19, 12, 10);
      break;
  }
}
