import Phaser from 'phaser';
import { mulberry32 } from './noise';
import { stamp } from './paint';
import { css, mix, PAL } from './palette';

/**
 * The world's famous peaks, in climbing order. Each silhouette is a simplified, hand-placed outline of how the mountain reads
 * from a distance (x and height both 0..1).
 */
export interface Peak {
  country: string;
  /** Width multiplier for the silhouette (broad massifs are wider). */
  aspect: number;
  /** Fraction of the silhouette height above which there is snow. */
  snow: number;
  outline: [number, number][];
}

export const PEAKS: Peak[] = [
  {
    // Mount Fuji
    country: 'Japan', aspect: 1.35, snow: 0.72,
    // Symmetric concave cone with a flat crater rim.
    outline: Array.from({ length: 41 }, (_, i): [number, number] => {
      const x = i / 40;
      const d = Math.abs(x - 0.5) * 2;
      return [x, d < 0.07 ? 1 : Math.pow(1 - (d - 0.07) / 0.93, 1.9)];
    }),
  },
  {
    // Kilimanjaro
    country: 'Tanzania', aspect: 1.55, snow: 0.86,
    // Broad flat-topped Kibo, with jagged Mawenzi on the right.
    outline: [[0, 0], [0.12, 0.25], [0.24, 0.62], [0.3, 0.86], [0.34, 0.97], [0.4, 1], [0.48, 0.99], [0.54, 0.95], [0.6, 0.82], [0.68, 0.66], [0.74, 0.6], [0.77, 0.7], [0.79, 0.65], [0.81, 0.76], [0.83, 0.67], [0.86, 0.6], [0.92, 0.35], [1, 0]],
  },
  {
    // Mont Blanc
    country: 'France / Italy', aspect: 1.25, snow: 0.45,
    // Rounded snow dome with a lower shoulder.
    outline: [[0, 0], [0.15, 0.3], [0.28, 0.58], [0.36, 0.78], [0.42, 0.93], [0.48, 0.99], [0.54, 1], [0.6, 0.96], [0.66, 0.86], [0.7, 0.88], [0.75, 0.74], [0.85, 0.45], [1, 0]],
  },
  {
    // Matterhorn
    country: 'Switzerland / Italy', aspect: 0.8, snow: 0.7,
    // The leaning horn.
    outline: [[0, 0], [0.2, 0.22], [0.34, 0.45], [0.4, 0.62], [0.45, 0.86], [0.5, 1], [0.53, 0.97], [0.56, 0.86], [0.6, 0.7], [0.66, 0.55], [0.75, 0.36], [0.88, 0.18], [1, 0]],
  },
  {
    // Aconcagua
    country: 'Argentina', aspect: 1.25, snow: 0.6,
    outline: [[0, 0], [0.15, 0.3], [0.3, 0.6], [0.4, 0.82], [0.46, 0.96], [0.5, 1], [0.55, 0.97], [0.6, 0.98], [0.66, 0.88], [0.76, 0.62], [0.88, 0.32], [1, 0]],
  },
  {
    // Denali
    country: 'USA', aspect: 1.45, snow: 0.3,
    // Huge massif with twin summits.
    outline: [[0, 0], [0.1, 0.25], [0.22, 0.55], [0.32, 0.78], [0.4, 0.92], [0.46, 1], [0.52, 0.96], [0.58, 0.97], [0.66, 0.86], [0.74, 0.72], [0.82, 0.52], [0.92, 0.25], [1, 0]],
  },
  {
    // K2
    country: 'Pakistan / China', aspect: 0.85, snow: 0.45,
    // Steep, nearly symmetric pyramid.
    outline: [[0, 0], [0.15, 0.18], [0.28, 0.38], [0.36, 0.58], [0.42, 0.78], [0.47, 0.94], [0.5, 1], [0.54, 0.94], [0.6, 0.76], [0.66, 0.58], [0.74, 0.4], [0.86, 0.2], [1, 0]],
  },
  {
    // Mount Everest
    country: 'Nepal / China', aspect: 0.95, snow: 0.5,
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

/** The peak as a soft wash with a snow cap, a shaded side and a pencil skyline. Origin at bottom-centre. */
export function drawPeak(scene: Phaser.Scene, p: Peak, height: number): Phaser.GameObjects.Image {
  const width = height * 1.9 * p.aspect;
  const small = height < 60;
  const box = { x: -width / 2 - 4, y: -height - 6, w: width + 8, h: height + 6 };
  return stamp(scene, `peak-${p.country}-${height}`, box, (b) => {
    const N = 160;
    // Sample and lightly smooth so corners read as soft, not jagged.
    const raw = Array.from({ length: N + 1 }, (_, i) => heightAt(p, i / N));
    const h = raw.map((v, i) => (i === 0 || i === N ? v : (raw[i - 1] + 2 * v + raw[i + 1]) / 4));
    const skyline = h.map((v, i) => ({ x: (i / N - 0.5) * width, y: -v * height }));
    const top = skyline.reduce((best, q) => (q.y < best.y ? q : best));
    const rnd = mulberry32(p.country.length * 7);
    b.within(skyline, () => {
      const rock = b.ctx.createLinearGradient(0, -height, 0, 0);
      rock.addColorStop(0, css(mix(PAL.stone, PAL.navy, 0.2)));
      rock.addColorStop(0.55, css(mix(PAL.stone, PAL.sky, 0.5)));
      // The foot of the mountain dissolves into cold air.
      rock.addColorStop(1, css(PAL.bg));
      b.fillStyle(rock).fillRect(box.x, box.y, box.w, box.h);

      // Snow, its lower edge running down the gullies in tongues.
      const base = -p.snow * height;
      const tongues: { x: number; y: number }[] = [];
      const stepW = Math.max(5, width / 60);
      for (let x = width / 2; x >= -width / 2; x -= stepW) tongues.push({ x, y: base + (tongues.length % 2 ? rnd() * height * 0.13 : -rnd() * height * 0.05) });
      b.fillStyle(PAL.card, 1).fillPoints([{ x: -width / 2, y: -height - 6 }, { x: width / 2, y: -height - 6 }, ...tongues]);

      // One side is turned from the light: from the summit, a jagged ridge comes down towards the viewer.
      const ridge = [top];
      for (let y = top.y; y < 0; y += height / 7) ridge.push({ x: top.x + (y - top.y) * 0.16 + (ridge.length % 2 ? 1 : -1) * width * 0.012, y: y + height / 7 });
      b.fillStyle(PAL.navy, 0.16).fillPoints([...ridge, { x: width / 2, y: 0 }, { x: width / 2, y: top.y }]);
      if (!small) {
        const from = (n: number, lo: number, hi: number) => Array.from({ length: n }, () => ({ x: top.x + (rnd() - 0.5) * width * 0.6, y: -height * (lo + rnd() * (hi - lo)) }));
        for (const s of from(16, 0.25, 0.8)) b.streaks([s], (s.x - top.x) * 0.3, height * 0.14, PAL.card, 0.35);
        for (const s of from(10, 0.4, 0.95)) b.streaks([s], (s.x - top.x) * 0.25, height * 0.1, PAL.ice, 0.4);
        b.lineStyle(1, PAL.deep, 0.35).strokePoints(ridge.slice(0, 5));
      }
    });
    b.lineStyle(small ? 1 : 1.5, PAL.deep, 0.75).strokePoints(skyline.slice(3, -3));
  }).setScrollFactor(0);
}
