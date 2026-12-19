import Phaser from 'phaser';
import { PAL } from '../art/palette';
import { drawPeak, PEAKS } from '../art/peaks';
import { makeCloud } from '../art/scenery';
import { mountain, MOUNTAINS } from '../game/mountains';
import { save } from '../game/save';
import { button, centre, coins, keyHint, text, VIEW_H } from '../ui/widgets';

/** The first screen a visitor sees: the name, what the game is, and one way in. */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    centre(this);
    this.cameras.main.setBackgroundColor(PAL.bg);
    const clouds = [makeCloud(this, 180, 150, 120), makeCloud(this, 900, 110, 90)];
    this.tweens.add({ targets: clouds, x: '+=60', duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    drawPeak(this, PEAKS[mountain(save.mountain).peak], 270).setPosition(640, VIEW_H).setScrollFactor(1); // centred with the rest

    text(this, 640, 200, 'Why Hike?', 56, PAL.deep, '600').setOrigin(0.5);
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
}
