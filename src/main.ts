import Phaser from 'phaser';
import { css, PAL } from './art/palette';
import { sound, toggleSound } from './audio/sound';
import { save } from './game/save';
import { BaseCampScene } from './scenes/BaseCampScene';
import { ClimbScene } from './scenes/ClimbScene';
import { ResultScene } from './scenes/ResultScene';
import { TitleScene } from './scenes/TitleScene';

const game = new Phaser.Game({
  type: Phaser.AUTO, // WebGL where there is one, else a plain canvas, so no visitor gets a blank page
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: css(PAL.bg),
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [TitleScene, BaseCampScene, ClimbScene, ResultScene],
  // A thumb walking while another taps Jump.
  input: { activePointers: 3 },
});

// Browsers allow audio only after a user gesture; M toggles all sound and is remembered.
sound.muted = save.muted;
const startSound = () => sound.start();
window.addEventListener('pointerdown', startSound, { once: true });
window.addEventListener('keydown', startSound, { once: true });
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'm' && !e.repeat) toggleSound();
});

// Dev-only handle for inspecting and stepping the game from the browser console.
if (import.meta.env.DEV) Object.assign(window, { __game: game, __sound: sound });
