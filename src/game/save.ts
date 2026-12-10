import type { ItemId, Pack } from './items';
import type { MountainId } from './mountains';

export interface Save {
  coins: number;
  /** Consumables you own; everything you own goes in the pack. */
  pack: Pack;
  /** Permanent gear you own (always worn). */
  gear: ItemId[];
  hiker: number;
  summits: string[];
  /** Best altitude reached per peak name, in metres. */
  bestM: Record<string, number>;
  runs: number;
  muted: boolean;
  mountain: MountainId;
}

const KEY = 'why-hike/save/v1';

const fresh = (): Save => ({ coins: 100, pack: { water: 1, riceBall: 1 }, gear: [], hiker: 0, summits: [], bestM: {}, runs: 0, muted: false, mountain: 'fuji' });

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...(JSON.parse(raw) as Partial<Save>) };
  } catch {
    // Corrupt or unavailable storage: start fresh.
  }
  return fresh();
}

/** The single save, shared by all scenes. Call persist() after changing it. */
export const save: Save = load();

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage full or blocked: progress just won't survive a reload.
  }
}
