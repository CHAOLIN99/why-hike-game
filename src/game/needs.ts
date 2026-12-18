import { HEADACHE, HYPOTHERMIA, OVERHEAT, SHIVER, SICK, type Body } from './body';
import type { Use } from './items';

export type NeedAct = Use | 'jacketOn' | 'jacketOff' | 'sit';

/** What the hiker needs most right now, and what would help (none if nothing in reach would). */
export interface Need {
  title: string;
  act?: NeedAct;
  /** Said when nothing carried can help. */
  advice?: string;
}

/** Below this the meter needs attention, the same point where the hiker starts to feel it. */
const LOW = 30;
const TIRED = 15;

/**
 * The trail shows no meters: one quiet line appears only when something needs care, so a
 * calm walk stays uncluttered. The worst need comes first; the full meters are in the bag.
 */
export function topNeed(b: Body, c: { has: (u: Use) => boolean; ownsJacket: boolean; wearing: boolean; resting: boolean }): Need | undefined {
  const item = (title: string, use: Use, advice: string): Need => (c.has(use) ? { title, act: use } : { title, advice });
  if (b.health < LOW) return item('Hurt', 'heal', 'rest, or sleep at a hut or camp');
  if (b.warmth < SHIVER) return c.ownsJacket && !c.wearing ? { title: b.warmth < HYPOTHERMIA ? 'Very cold' : 'Cold', act: 'jacketOn' } : { title: 'Cold', advice: 'keep moving, or warm up inside' };
  if (b.ams >= HEADACHE) return item(b.ams >= SICK ? 'Altitude sick' : 'Headache', 'meds', 'walk lower, or sleep at a hut or camp');
  if (b.thirst < LOW) return item('Thirsty', 'drink', 'huts and camps have water');
  if (b.hunger < LOW) return item('Hungry', 'eat', 'huts sell food');
  if (b.warmth > OVERHEAT && c.wearing) return { title: 'Too warm', act: 'jacketOff' };
  if (b.stamina < TIRED && !c.resting) return { title: 'Tired', act: 'sit' };
  return undefined;
}
