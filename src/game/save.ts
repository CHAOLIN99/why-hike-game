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

/**
 * The game's state, shared by all scenes. It lives only in memory: nothing is stored
 * on the player's device, so every visit starts fresh with 150 coins.
 */
export const save: Save = { coins: 150, pack: { water: 1, riceBall: 1 }, gear: [], hiker: 0, summits: [], bestM: {}, runs: 0, muted: false, mountain: 'fuji' };
