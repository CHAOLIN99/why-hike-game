import Phaser from 'phaser';
import { drawHiker, HIKERS, makeHiker, STANDING } from '../art/hiker';
import { drawTree } from '../art/nature';
import { paint } from '../art/paint';
import { mix, PAL } from '../art/palette';
import { drawPeak, PEAKS } from '../art/peaks';
import { makeCloud, makeSky } from '../art/scenery';
import { mountain, MOUNTAINS } from '../game/mountains';
import { save } from '../game/save';
import { button, centre, coins, keyHint, text, title, VIEW_H, VIEW_W } from '../ui/widgets';

/** The first screen a visitor sees: the name, what the game is, and one way in. */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    centre(this);
    this.cameras.main.setBackgroundColor(PAL.bg);
    makeSky(this);
    const clouds = [makeCloud(this, 180, 150, 120), makeCloud(this, 900, 110, 90)];
    this.tweens.add({ targets: clouds, x: '+=60', duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    drawPeak(this, PEAKS[mountain(save.mountain).peak], 270).setPosition(640, VIEW_H - 40).setScrollFactor(1); // centred with the rest
    this.drawMeadow();
    const { scale } = HIKERS[save.hiker];
    const hiker = makeHiker(this).setPosition(330, 622).setScale(scale * 1.7);
    drawHiker(hiker, HIKERS[save.hiker], { ...STANDING, sitting: true });

    title(this, 640, 196, 'Why Hike?', 68).setOrigin(0.5);
    text(this, 640, 262, "Climb the world's famous peaks. Keep fed, watered, warm and breathing.", 17, PAL.muted).setOrigin(0.5);
    if (save.runs) {
      const line = `${save.summits.length} of ${MOUNTAINS.length} summits · ${coins(save.coins)}`;
      text(this, 640, 292, line, 15, PAL.muted).setOrigin(0.5);
    }
    const label = `${save.runs ? 'Back to base camp' : 'Start'}${keyHint('  (Enter)')}`;
    button(this, 490, 330, 300, 48, label, () => {
      // A phone's browser bars take a third of a sideways screen; full screen needs a tap, so it rides on Start.
      const { os, input } = this.sys.game.device;
      if (!os.desktop && input.touch && this.scale.fullscreen.available) this.scale.startFullscreen();
      this.scene.start('BaseCamp');
    }, { primary: true });
    this.input.keyboard!.once('keyup-ENTER', () => this.scene.start('BaseCamp'));
  }

  /** The near slope the hiker rests on, as wide as the screen, with a few trees at its edges. */
  private drawMeadow(): void {
    const dx = (this.scale.width - VIEW_W) / 2;
    const rise = (x: number) => 640 - Math.sin((x + 120) / 330) * 22 - Math.cos(x / 170) * 5;
    const edge = Array.from({ length: Math.ceil(this.scale.width / 8) + 2 }, (_, i) => ({ x: -dx + i * 8, y: rise(-dx + i * 8) }));
    paint(this, { x: -dx, y: 440, w: this.scale.width, h: VIEW_H - 440 }, (b) => {
      for (const [x, h] of [[60, 150], [128, 110], [190, 84], [1060, 92], [1128, 130], [1206, 168]]) drawTree(b, 'spruce', x, rise(x) + 8, h, 0);
      b.fillStyle(mix(PAL.leaf, PAL.straw, 0.3), 1).fillPoints([...edge, { x: this.scale.width, y: VIEW_H }, { x: -dx, y: VIEW_H }]);
      b.streaks(edge.filter((_, i) => i % 5 === 2).map((p, i) => ({ x: p.x, y: p.y + 14 + ((i * 37) % 60) })), 60, 2, PAL.card, 0.3);
      b.lineStyle(1.8, PAL.deep, 0.85).strokePoints(edge);
    });
  }
}
