import { mulberry32 } from '../art/noise';

export type Sky = 'sun' | 'rain' | 'wind' | 'fog' | 'storm';

/** The day is split into 2-hour blocks from 06:00 to 24:00. */
const DAY_START_H = 6;
const BLOCK_H = 2;
export const BLOCKS = 9;

export interface DayWeather {
  blocks: Sky[];
  /** Forecast chance of rain (or snow) per block, 0..100. Right most of the time, not always. */
  forecast: number[];
  /** Forecast wind, fog or storm per block, right three times in four. */
  outlook: Sky[];
}

const wet = (sky: Sky) => sky === 'rain' || sky === 'storm';

export function rollWeather(seed = Date.now()): DayWeather {
  const rnd = mulberry32(seed | 0);
  const blocks: Sky[] = [];
  for (let i = 0; i < BLOCKS; i++) {
    // Fuji afternoons cloud up; rain tends to linger once it starts.
    let p = Math.min(0.5, 0.12 + 0.07 * i);
    if (i > 0 && wet(blocks[i - 1])) p += 0.25;
    // A quarter of the wet blocks are storms; dry ones are sometimes windy or foggy.
    const dry = rnd();
    blocks.push(rnd() < p ? (rnd() < 0.25 ? 'storm' : 'rain') : dry < 0.15 ? 'wind' : dry < 0.25 ? 'fog' : 'sun');
  }
  const forecast = blocks.map((sky) => {
    const wrong = rnd() < 0.25;
    const rainy = wet(sky) !== wrong;
    return Math.round(rainy ? 55 + rnd() * 30 : 5 + rnd() * 30);
  });
  const outlook = blocks.map((sky, i): Sky => {
    const guess = rnd() < 0.25 ? (['sun', 'wind', 'fog', 'storm'] as const)[Math.floor(rnd() * 4)] : sky === 'rain' ? 'sun' : sky;
    // The two halves of the forecast agree: a storm is wind with rain, so it only shows where rain is likely.
    const wetLikely = forecast[i] >= 50;
    return guess === 'storm' && !wetLikely ? 'wind' : guess === 'wind' && wetLikely ? 'storm' : guess;
  });
  return { blocks, forecast, outlook };
}

export function blockAt(minutes: number): number {
  return Math.max(0, Math.min(BLOCKS - 1, Math.floor((minutes / 60 - DAY_START_H) / BLOCK_H)));
}

export const blockLabel = (i: number): string => `${String(DAY_START_H + i * BLOCK_H).padStart(2, '0')}:00`;

/** What a block's sky means where you stand: above the snow line rain falls as snow, and fog or a storm there is a whiteout. */
export interface Here {
  rain: boolean;
  snow: boolean;
  wind: boolean;
  fog: boolean;
  whiteout: boolean;
}

export function weatherHere(sky: Sky, altitudeM: number, snowLineM: number): Here {
  const high = altitudeM >= snowLineM;
  return { rain: wet(sky) && !high, snow: wet(sky) && high, wind: sky === 'wind' || sky === 'storm', fog: sky === 'fog' && !high, whiteout: high && (sky === 'fog' || sky === 'storm') };
}

/** Walking speed: a headwind 85%, fresh snow 85%, fog 90% (picking out the trail), a whiteout 60%. */
export function weatherSpeed(h: Here): number {
  if (h.whiteout) return 0.6;
  return (h.wind ? 0.85 : 1) * (h.snow ? 0.85 : 1) * (h.fog ? 0.9 : 1);
}
