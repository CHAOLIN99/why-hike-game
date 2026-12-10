import type { Trait } from './body';

export type ItemId = 'riceBall' | 'energyBar' | 'water' | 'sportsDrink' | 'firstAid' | 'rainJacket' | 'boots' | 'headlamp';

export interface Effect {
  hunger?: number;
  thirst?: number;
  stamina?: number;
  health?: number;
}

export interface Item {
  id: ItemId;
  name: string;
  /** Short label for the hotbar. */
  short: string;
  price: number;
  /** kg */
  weight: number;
  kind: 'consumable' | 'gear';
  desc: string;
  effect?: Effect;
  /** Message shown when used. */
  verb?: string;
}

export const ITEMS: Record<ItemId, Item> = {
  riceBall: { id: 'riceBall', name: 'Rice ball', short: 'Rice ball', price: 15, weight: 0.2, kind: 'consumable', desc: 'Food +35', effect: { hunger: 35 }, verb: 'Ate a rice ball' },
  energyBar: { id: 'energyBar', name: 'Energy bar', short: 'Bar', price: 10, weight: 0.1, kind: 'consumable', desc: 'Food +15 · Stamina +10', effect: { hunger: 15, stamina: 10 }, verb: 'Ate an energy bar' },
  water: { id: 'water', name: 'Water, 1 L', short: 'Water', price: 12, weight: 1.0, kind: 'consumable', desc: 'Water +45', effect: { thirst: 45 }, verb: 'Drank some water' },
  sportsDrink: { id: 'sportsDrink', name: 'Sports drink', short: 'Drink', price: 18, weight: 0.6, kind: 'consumable', desc: 'Water +30 · Stamina +20', effect: { thirst: 30, stamina: 20 }, verb: 'Drank a sports drink' },
  firstAid: { id: 'firstAid', name: 'First-aid kit', short: 'First aid', price: 30, weight: 0.3, kind: 'consumable', desc: 'Health +40', effect: { health: 40 }, verb: 'Used a first-aid kit' },
  rainJacket: { id: 'rainJacket', name: 'Rain jacket', short: 'Jacket', price: 60, weight: 0.4, kind: 'gear', desc: 'Stay dry in the rain' },
  boots: { id: 'boots', name: 'Better boots', short: 'Boots', price: 80, weight: 0, kind: 'gear', desc: 'Faster, sure-footed, half fall damage' },
  headlamp: { id: 'headlamp', name: 'Headlamp', short: 'Headlamp', price: 40, weight: 0.1, kind: 'gear', desc: 'See the trail after dark' },
};

/** Hotbar order: food first, then drinks, then medical. */
export const CONSUMABLES: ItemId[] = ['riceBall', 'energyBar', 'water', 'sportsDrink', 'firstAid'];
export const GEAR: ItemId[] = ['rainJacket', 'boots', 'headlamp'];
export const SHOP_ORDER: ItemId[] = [...CONSUMABLES, ...GEAR];

/** Day pack capacity in kg; the warm hiker carries 20% more. Above 70% of it the hiker slows down. */
export const packCapacity = (trait: Trait): number => (trait === 'warm' ? 9.6 : 8);

export type Pack = Partial<Record<ItemId, number>>;

export function packWeight(pack: Pack, gear: ItemId[]): number {
  let kg = 0;
  for (const id of CONSUMABLES) kg += (pack[id] ?? 0) * ITEMS[id].weight;
  for (const id of gear) kg += ITEMS[id].weight;
  return Math.round(kg * 10) / 10;
}
