import Phaser from 'phaser';
import { BaseCampScene } from './scenes/BaseCampScene';
import { ClimbScene } from './scenes/ClimbScene';
import { ResultScene } from './scenes/ResultScene';

const game = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#ebebd8',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BaseCampScene, ClimbScene, ResultScene],
});

// Dev-only handle for inspecting and stepping the game from the browser console.
if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
