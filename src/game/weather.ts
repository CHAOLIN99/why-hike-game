import { mulberry32 } from '../art/noise';

export type Sky = 'sun' | 'rain';

/** The day is split into 2-hour blocks from 06:00 to 24:00. */
export const DAY_START_H = 6;
export const BLOCK_H = 2;
export const BLOCKS = 9;

export interface DayWeather {
  blocks: Sky[];
  /** Forecast chance of rain per block, 0..100. Right most of the time, not always. */
  forecast: number[];
}

export function rollWeather(seed = Date.now()): DayWeather {
  const rnd = mulberry32(seed | 0);
  const blocks: Sky[] = [];
  for (let i = 0; i < BLOCKS; i++) {
    // Fuji afternoons cloud up; rain tends to linger once it starts.
    let p = Math.min(0.5, 0.12 + 0.07 * i);
    if (blocks[i - 1] === 'rain') p += 0.25;
    blocks.push(rnd() < p ? 'rain' : 'sun');
  }
  const forecast = blocks.map((sky) => {
    const wrong = rnd() < 0.25;
    const rainy = (sky === 'rain') !== wrong;
    return Math.round(rainy ? 55 + rnd() * 30 : 5 + rnd() * 30);
  });
  return { blocks, forecast };
}

export function blockAt(minutes: number): number {
  return Math.max(0, Math.min(BLOCKS - 1, Math.floor((minutes / 60 - DAY_START_H) / BLOCK_H)));
}

export const blockLabel = (i: number): string => `${String(DAY_START_H + i * BLOCK_H).padStart(2, '0')}:00`;
