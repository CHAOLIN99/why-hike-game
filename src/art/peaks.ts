import Phaser from 'phaser';
import { PAL } from './palette';

/**
 * The world's famous peaks, in climbing order. Elevations and routes are real;
 * each silhouette is a simplified, hand-placed outline of how the mountain reads
 * from a distance (x and height both 0..1).
 */
export interface Peak {
  name: string;
  country: string;
  route: string;
  /** Where the climb starts and the summit, in metres. */
  startM: number;
  summitM: number;
  /** Width multiplier for the silhouette (broad massifs are wider). */
  aspect: number;
  /** Fraction of the silhouette height above which there is snow. */
  snow: number;
  outline: [number, number][];
}

export const PEAKS: Peak[] = [
  {
    name: 'Mount Fuji', country: 'Japan', route: 'Yoshida Trail', startM: 2305, summitM: 3776, aspect: 1.35, snow: 0.72,
    // Symmetric concave cone with a flat crater rim.
    outline: Array.from({ length: 41 }, (_, i): [number, number] => {
      const x = i / 40;
      const d = Math.abs(x - 0.5) * 2;
      return [x, d < 0.07 ? 1 : Math.pow(1 - (d - 0.07) / 0.93, 1.9)];
    }),
  },
  {
    name: 'Kilimanjaro', country: 'Tanzania', route: 'Machame Route', startM: 1640, summitM: 5895, aspect: 1.55, snow: 0.86,
    // Broad flat-topped Kibo, with jagged Mawenzi on the right.
    outline: [[0, 0], [0.12, 0.25], [0.24, 0.62], [0.3, 0.86], [0.34, 0.97], [0.4, 1], [0.48, 0.99], [0.54, 0.95], [0.6, 0.82], [0.68, 0.66], [0.74, 0.6], [0.77, 0.7], [0.79, 0.65], [0.81, 0.76], [0.83, 0.67], [0.86, 0.6], [0.92, 0.35], [1, 0]],
  },
  {
    name: 'Mont Blanc', country: 'France / Italy', route: 'Goûter Route', startM: 2372, summitM: 4806, aspect: 1.25, snow: 0.45,
    // Rounded snow dome with a lower shoulder.
    outline: [[0, 0], [0.15, 0.3], [0.28, 0.58], [0.36, 0.78], [0.42, 0.93], [0.48, 0.99], [0.54, 1], [0.6, 0.96], [0.66, 0.86], [0.7, 0.88], [0.75, 0.74], [0.85, 0.45], [1, 0]],
  },
  {
    name: 'Matterhorn', country: 'Switzerland / Italy', route: 'Hörnli Ridge', startM: 3260, summitM: 4478, aspect: 0.8, snow: 0.7,
    // The leaning horn.
    outline: [[0, 0], [0.2, 0.22], [0.34, 0.45], [0.4, 0.62], [0.45, 0.86], [0.5, 1], [0.53, 0.97], [0.56, 0.86], [0.6, 0.7], [0.66, 0.55], [0.75, 0.36], [0.88, 0.18], [1, 0]],
  },
  {
    name: 'Aconcagua', country: 'Argentina', route: 'Normal Route', startM: 4300, summitM: 6961, aspect: 1.25, snow: 0.6,
    outline: [[0, 0], [0.15, 0.3], [0.3, 0.6], [0.4, 0.82], [0.46, 0.96], [0.5, 1], [0.55, 0.97], [0.6, 0.98], [0.66, 0.88], [0.76, 0.62], [0.88, 0.32], [1, 0]],
  },
  {
    name: 'Denali', country: 'USA', route: 'West Buttress', startM: 2200, summitM: 6190, aspect: 1.45, snow: 0.3,
    // Huge massif with twin summits.
    outline: [[0, 0], [0.1, 0.25], [0.22, 0.55], [0.32, 0.78], [0.4, 0.92], [0.46, 1], [0.52, 0.96], [0.58, 0.97], [0.66, 0.86], [0.74, 0.72], [0.82, 0.52], [0.92, 0.25], [1, 0]],
  },
  {
    name: 'K2', country: 'Pakistan / China', route: 'Abruzzi Spur', startM: 5150, summitM: 8611, aspect: 0.85, snow: 0.45,
    // Steep, nearly symmetric pyramid.
    outline: [[0, 0], [0.15, 0.18], [0.28, 0.38], [0.36, 0.58], [0.42, 0.78], [0.47, 0.94], [0.5, 1], [0.54, 0.94], [0.6, 0.76], [0.66, 0.58], [0.74, 0.4], [0.86, 0.2], [1, 0]],
  },
  {
    name: 'Mount Everest', country: 'Nepal / China', route: 'Southeast Ridge', startM: 5364, summitM: 8849, aspect: 0.95, snow: 0.5,
    // Summit pyramid, with the Lhotse ridge to the right.
    outline: [[0, 0], [0.1, 0.22], [0.22, 0.42], [0.3, 0.6], [0.36, 0.78], [0.4, 0.92], [0.43, 1], [0.47, 0.9], [0.52, 0.76], [0.58, 0.72], [0.64, 0.8], [0.68, 0.88], [0.72, 0.78], [0.8, 0.55], [0.9, 0.3], [1, 0]],
  },
];

/** Height (0..1) of a peak's outline at x (0..1), linearly interpolated. */
function heightAt(p: Peak, x: number): number {
  const o = p.outline;
  for (let i = 0; i < o.length - 1; i++) {
    if (x <= o[i + 1][0]) {
      const t = (x - o[i][0]) / (o[i + 1][0] - o[i][0] || 1);
      return o[i][1] + (o[i + 1][1] - o[i][1]) * t;
    }
  }
  return 0;
}

/** Light tint of the background, used for snow so it stays inside the theme. */
function snowColour(): number {
  const r = (PAL.bg >> 16) & 255;
  const g = (PAL.bg >> 8) & 255;
  const b = PAL.bg & 255;
  const t = (v: number) => Math.round(v + (255 - v) * 0.6);
  return (t(r) << 16) | (t(g) << 8) | t(b);
}

/** Draws the peak as a flat translucent silhouette with a simple snow cap. Origin at bottom-centre. */
export function drawPeak(scene: Phaser.Scene, p: Peak, height: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setScrollFactor(0);
  const width = height * 1.9 * p.aspect;
  const N = 160;
  // Sample and lightly smooth so corners read as soft, not jagged.
  const raw = Array.from({ length: N + 1 }, (_, i) => heightAt(p, i / N));
  const h = raw.map((v, i) => (i === 0 || i === N ? v : (raw[i - 1] + 2 * v + raw[i + 1]) / 4));
  const pt = (i: number, v: number) => ({ x: (i / N - 0.5) * width, y: -v * height });

  g.fillStyle(PAL.sky, 0.55);
  g.fillPoints([...h.map((v, i) => pt(i, v)), { x: width / 2, y: 0 }, { x: -width / 2, y: 0 }], true);

  // Snow: each run of the outline above the snow line, closed with a gently wavy lower edge.
  g.fillStyle(snowColour(), 1);
  let run: { x: number; y: number }[] = [];
  const flush = () => {
    if (run.length > 2) {
      const left = run[0].x;
      const right = run[run.length - 1].x;
      const base = -p.snow * height;
      const edge: { x: number; y: number }[] = [];
      const steps = Math.max(2, Math.round((right - left) / 14));
      for (let s = steps; s >= 0; s--) {
        const x = left + ((right - left) * s) / steps;
        edge.push({ x, y: base + (s % 2 ? 6 : -2) });
      }
      g.fillPoints([...run, ...edge], true);
    }
    run = [];
  };
  for (let i = 0; i <= N; i++) {
    if (h[i] > p.snow) run.push(pt(i, h[i]));
    else flush();
  }
  flush();
  return g;
}
