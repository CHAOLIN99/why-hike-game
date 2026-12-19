import type { Trait } from './body';

export type ItemId = 'riceBall' | 'energyBar' | 'water' | 'sportsDrink' | 'firstAid' | 'meds' | 'rainJacket' | 'boots' | 'headlamp' | 'filter' | 'downJacket' | 'crampons' | 'oxygen' | 'trekkingPack' | 'expeditionPack';

export type Use = 'eat' | 'drink' | 'heal' | 'meds';

export interface Effect {
  hunger?: number;
  thirst?: number;
  stamina?: number;
  health?: number;
  /** Altitude sickness eased, 0..1. */
  ams?: number;
}

export interface Item {
  name: string;
  /** A shorter name for the list of worn gear. */
  short?: string;
  price: number;
  /** kg */
  weight: number;
  kind: 'consumable' | 'gear';
  /** Which key uses it during a climb: Q eats, E drinks, F heals, G takes altitude medicine. */
  use?: Use;
  desc: string;
  effect?: Effect;
  /** Message shown when used. */
  verb?: string;
  /** A backpack's capacity in kg. */
  holdsKg?: number;
  /** An upgrade: buying it hands this one back. */
  replaces?: ItemId;
}

export const ITEMS: Record<ItemId, Item> = {
  riceBall: { name: 'Rice ball', price: 15, weight: 0.2, kind: 'consumable', use: 'eat', desc: 'Food +35', effect: { hunger: 35 }, verb: 'Ate a rice ball' },
  energyBar: { name: 'Energy bar', price: 10, weight: 0.1, kind: 'consumable', use: 'eat', desc: 'Food +15 · Stamina +10', effect: { hunger: 15, stamina: 10 }, verb: 'Ate an energy bar' },
  water: { name: 'Water, 1 L', price: 12, weight: 1.0, kind: 'consumable', use: 'drink', desc: 'Water +45', effect: { thirst: 45 }, verb: 'Drank some water' },
  sportsDrink: { name: 'Sports drink', price: 18, weight: 0.6, kind: 'consumable', use: 'drink', desc: 'Water +30 · Stamina +20', effect: { thirst: 30, stamina: 20 }, verb: 'Drank a sports drink' },
  firstAid: { name: 'First-aid kit', price: 30, weight: 0.3, kind: 'consumable', use: 'heal', desc: 'Health +40', effect: { health: 40 }, verb: 'Used a first-aid kit' },
  // Dexamethasone eases the symptoms for a while but does not acclimatize you: only going down cures.
  meds: { name: 'Altitude medicine', price: 50, weight: 0.05, kind: 'consumable', use: 'meds', desc: 'Altitude sickness eased, not cured', effect: { ams: 0.4 }, verb: 'Took altitude medicine' },
  rainJacket: { name: 'Rain jacket', price: 60, weight: 0.4, kind: 'gear', desc: 'Stay dry in the rain' },
  boots: { name: 'Better boots', short: 'Boots', price: 80, weight: 0, kind: 'gear', desc: 'Faster, sure-footed, half fall damage' },
  headlamp: { name: 'Headlamp', price: 40, weight: 0.1, kind: 'gear', desc: 'See the trail after dark' },
  filter: { name: 'Water filter', short: 'Filter', price: 45, weight: 0.3, kind: 'gear', desc: 'Makes stream water safe to drink' },
  downJacket: { name: 'Down jacket', price: 90, weight: 0.8, kind: 'gear', desc: 'L puts it on: warm on cold heights' },
  oxygen: { name: 'Oxygen system', short: 'Oxygen', price: 400, weight: 3.0, kind: 'gear', desc: 'Breathe easier above 7,000 m' },
  trekkingPack: { name: 'Trekking pack', price: 70, weight: 1.5, kind: 'gear', desc: 'Carries 15 kg instead of 8', holdsKg: 15 },
  expeditionPack: { name: 'Expedition pack', price: 160, weight: 2.5, kind: 'gear', desc: 'Carries 25 kg instead of 15', holdsKg: 25, replaces: 'trekkingPack' },
  crampons: { name: 'Crampons & ice axe', short: 'Crampons', price: 150, weight: 1.4, kind: 'gear', desc: 'For glaciers, from Mont Blanc on' },
};

/** Bag and shop order. */
export const CONSUMABLES: ItemId[] = ['riceBall', 'energyBar', 'water', 'sportsDrink', 'firstAid', 'meds'];
const SHOP_ORDER: ItemId[] = [...CONSUMABLES, 'rainJacket', 'boots', 'trekkingPack', 'expeditionPack', 'headlamp', 'filter', 'downJacket', 'crampons', 'oxygen'];

/** What the base-camp shop sells: what you do not have yet, and only the next backpack up. */
export const shopItems = (gear: ItemId[]): ItemId[] =>
  SHOP_ORDER.filter((id) => {
    const base = ITEMS[id].replaces;
    if (gear.includes(id)) return false;
    if (base) return gear.includes(base);
    return !SHOP_ORDER.some((u) => ITEMS[u].replaces === id && gear.includes(u));
  });

/** Gear after buying `id`: an upgrade replaces what it upgrades. */
export const wear = (gear: ItemId[], id: ItemId): ItemId[] => [...gear.filter((g) => g !== ITEMS[id].replaces), id];

/**
 * Backpack capacity in kg: the day pack's 8, or the biggest pack you own; the warm hiker
 * carries 20% more. Above 70% of it the hiker slows down.
 */
export function packCapacity(trait: Trait, gear: ItemId[]): number {
  const kg = Math.max(8, ...gear.map((id) => ITEMS[id].holdsKg ?? 0));
  return Math.round(kg * (trait === 'warm' ? 1.2 : 1) * 10) / 10;
}

export type Pack = Partial<Record<ItemId, number>>;

export const carried = (pack: Pack): ItemId[] => CONSUMABLES.filter((id) => (pack[id] ?? 0) > 0);

export const wornGear = (gear: ItemId[]): string => (gear.length ? `Wearing: ${gear.map((id) => ITEMS[id].short ?? ITEMS[id].name).join(', ')}` : 'No extra gear.');

const STAT: Record<Use, keyof Effect> = { eat: 'hunger', drink: 'thirst', heal: 'health', meds: 'ams' };

/**
 * The item a key press uses: the biggest one that fits in what is missing, so little
 * goes to waste, or the smallest one if even that overflows.
 */
export function pickItem(pack: Pack, use: Use, missing: number): ItemId | undefined {
  const owned = CONSUMABLES.filter((id) => ITEMS[id].use === use && (pack[id] ?? 0) > 0);
  const gain = (id: ItemId) => ITEMS[id].effect?.[STAT[use]] ?? 0;
  owned.sort((a, b) => gain(b) - gain(a));
  return owned.find((id) => gain(id) <= missing) ?? owned[owned.length - 1];
}

/** At a crew camp the crew fetches, treats or melts water: your bottles go back to full. */
export function refillBottles(pack: Pack, bottles: number): Pack {
  return { ...pack, water: Math.max(pack.water ?? 0, bottles) };
}

/** Whether one more `id` still fits in the pack (a bigger backpack makes its own room). */
export function fits(pack: Pack, gear: ItemId[], trait: Trait, id: ItemId): boolean {
  const gearAfter = ITEMS[id].kind === 'gear' ? wear(gear, id) : gear;
  const packAfter = ITEMS[id].kind === 'gear' ? pack : { ...pack, [id]: (pack[id] ?? 0) + 1 };
  return packWeight(packAfter, gearAfter) <= packCapacity(trait, gearAfter);
}

export function packWeight(pack: Pack, gear: ItemId[]): number {
  let kg = 0;
  for (const id of CONSUMABLES) kg += (pack[id] ?? 0) * ITEMS[id].weight;
  for (const id of gear) kg += ITEMS[id].weight;
  return Math.round(kg * 10) / 10;
}
