import Phaser from 'phaser';
import { RES } from './art/paint';
import { css, FONT, PAL } from './art/palette';
import { sound, toggleSound } from './audio/sound';
import { save } from './game/save';
import { BaseCampScene } from './scenes/BaseCampScene';
import { ClimbScene } from './scenes/ClimbScene';
import { GoodnightScene } from './scenes/GoodnightScene';
import { ResultScene } from './scenes/ResultScene';
import { TitleScene } from './scenes/TitleScene';
import { VIEW_H, VIEW_W } from './ui/widgets';

// The game is 720 px tall and as wide as the screen's shape, never narrower than 16:9, so a
// phone held sideways, or the short, wide frame of an app's viewer, is filled edge to edge.
const fitWidth = () => Math.max(VIEW_W, Math.round((VIEW_H * innerWidth) / innerHeight));

const game = new Phaser.Game({
  type: Phaser.AUTO, // WebGL where there is one, else a plain canvas, so no visitor gets a blank page
  parent: 'game',
  width: fitWidth(),
  height: VIEW_H,
  backgroundColor: css(PAL.bg),
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [TitleScene, BaseCampScene, ClimbScene, ResultScene, GoodnightScene],
  // A thumb walking while another taps Jump.
  input: { activePointers: 3 },
});

// Phaser draws one canvas pixel per game pixel, which a high-density screen then stretches soft.
// Give the canvas RES times the pixels and scale what Phaser asks of WebGL to match; every
// camera here fills the screen, so the scissor is always the whole canvas.
game.events.once('ready', () => {
  const { renderer, canvas } = game;
  if (RES === 1 || !(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const { gl } = renderer;
  const viewport = gl.viewport.bind(gl);
  const scissor = gl.scissor.bind(gl);
  gl.viewport = (x, y, w, h) => viewport(x * RES, y * RES, w * RES, h * RES);
  gl.scissor = () => scissor(0, 0, canvas.width, canvas.height);
  const sharpen = () => {
    canvas.width = game.scale.width * RES;
    canvas.height = game.scale.height * RES;
    renderer.resize(game.scale.width, game.scale.height);
  };
  game.scale.on('resize', sharpen);
  sharpen();
});

// Held upright, a phone would show the game as a thin strip: ask for it sideways instead.
const rotate = document.createElement('div');
rotate.id = 'rotate';
rotate.textContent = 'Turn your phone sideways to play';
const style = document.createElement('style');
style.textContent = `#rotate{display:none;position:fixed;inset:0;z-index:1;align-items:center;justify-content:center;padding:32px;text-align:center;background:${css(PAL.bg)};color:${css(PAL.deep)};font:600 22px ${FONT}}
@media (orientation: portrait) and (pointer: coarse) and (max-width: 600px){#rotate{display:flex}}`;
document.head.append(style);
document.body.append(rotate);

// Turning the phone, or a browser bar hiding, changes the shape. A climb keeps its width
// until it ends, because its screen is built once; menus are rebuilt to fit.
window.addEventListener('resize', () => {
  const w = fitWidth();
  const active = game.scene.getScenes(true);
  if (w === game.scale.width || active.some((s) => s.scene.key === 'Climb')) return;
  game.scale.setGameSize(w, VIEW_H);
  for (const s of active) s.scene.restart();
});

// Browsers allow audio only after a user gesture.
const startSound = () => sound.start();
window.addEventListener('pointerdown', startSound, { once: true });
window.addEventListener('keydown', startSound, { once: true });
// Captured, so it runs before Phaser's own key handling, which shows the new sound state.
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key.toLowerCase() === 'm' && !e.repeat) toggleSound();
  },
  { capture: true },
);
// Hidden behind another tab or window, the game falls silent instead of playing on unseen.
document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden));

// Dev-only handle for inspecting and stepping the game from the browser console.
if (import.meta.env.DEV) Object.assign(window, { __game: game, __sound: sound, __save: save });
