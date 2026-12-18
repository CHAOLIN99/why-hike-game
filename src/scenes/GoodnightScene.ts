import Phaser from 'phaser';
import { css, PAL } from '../art/palette';
import { sound } from '../audio/sound';
import { save } from '../game/save';
import { SHUFFLE_COUNT, SHUFFLE_SEC, shuffleAt, shuffleThings } from '../game/shuffle';
import { SNOOZE_MIN } from '../game/winddown';
import { centre, text } from '../ui/widgets';

/** The end of a session: a dark, quiet screen that asks for nothing, so the player can put it down. */
export class GoodnightScene extends Phaser.Scene {
  /** Simple things to picture, one at a time, to quiet the mind before sleep (cognitive shuffling). */
  private order: string[] = [];
  private sec = 0;
  private thing!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;

  constructor() {
    super('Goodnight');
  }

  create(): void {
    centre(this);
    // The page around the game goes dark too, or a window of another shape keeps bright bars.
    document.body.style.background = css(PAL.deep);
    const rgb = Phaser.Display.Color.IntegerToRGB(PAL.deep);
    this.cameras.main.setBackgroundColor(PAL.deep).fadeIn(3000, rgb.r, rgb.g, rgb.b);
    this.add.circle(640, 240, 44, PAL.sky, 0.45);
    text(this, 640, 340, 'Sleep well.', 34, PAL.bg, '600').setOrigin(0.5);
    text(this, 640, 392, 'Picture each thing as it comes, slowly, then let it go.', 18, PAL.bg).setOrigin(0.5);
    this.order = shuffleThings(Math.random).slice(0, SHUFFLE_COUNT);
    // Starts once the screen has faded in.
    this.sec = -4;
    this.thing = text(this, 640, 490, '', 32, PAL.sky, '600').setOrigin(0.5).setAlpha(0);
    this.hint = text(this, 640, 560, '', 18, PAL.bg).setOrigin(0.5).setAlpha(0);
    text(this, 640, 650, 'Tap or press a key to wake the game', 13, PAL.bg).setOrigin(0.5).setAlpha(0.6);
    // Waiting a moment keeps the tap or key that said goodnight from waking it straight away.
    this.time.delayedCall(1500, () => {
      const wake = () => {
        this.registry.set('goodnightAt', (this.registry.get('sessionSec') ?? 0) + SNOOZE_MIN * 60);
        document.body.style.background = '';
        sound.start();
        sound.setMuted(save.muted);
        this.scene.start('Title');
      };
      this.input.once('pointerup', wake);
      this.input.keyboard!.once('keydown', wake);
    });
  }

  update(_time: number, deltaMs: number): void {
    this.sec += deltaMs / 1000;
    const s = shuffleAt(this.order, this.sec);
    this.thing.setText(s.thing ?? '').setAlpha(s.alpha);
    // After the last one the screen hands over: keep going with eyes closed, the way the method is meant to be done.
    if (this.sec > this.order.length * SHUFFLE_SEC && !this.hint.text) {
      this.hint.setText('Close your eyes and keep picturing small, simple things.');
      this.tweens.add({ targets: this.hint, alpha: 0.85, duration: 3000 });
    }
  }
}
