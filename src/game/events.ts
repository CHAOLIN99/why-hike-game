import { mulberry32 } from '../art/noise';
import { stopFor, type Body, type Trait } from './body';
import { ITEMS, refillBottles, type ItemId, type Pack } from './items';
import { altAt, type Mountain } from './mountains';

export type EventId = 'trade' | 'injured' | 'view' | 'shortcut' | 'lostItem' | 'wildlife' | 'stream';

/** What an event can change. */
export interface Trail {
  body: Body;
  pack: Pack;
  minutes: number;
  coins: number;
  /** Trail px skipped ahead (the shortcut). */
  aheadPx: number;
}

interface Choice {
  label: string;
  enabled: boolean;
  /** `roll` is a random number in [0, 1) that decides risky outcomes. */
  pick: (t: Trail, roll: number) => { trail: Trail; msg: string };
}

export interface TrailEvent {
  text: string;
  /** The last choice is always the cautious one: it never costs supplies or health. */
  choices: Choice[];
}

/** Coins for helping an injured hiker down to the next hut. */
export const HELP_COINS = 60;
export const SHORTCUT_PX = 400;
const EVERY_PX = 3000;
/** Events keep clear of stops, so a shortcut never skips one, and of the summit. */
const CLEAR_PX = 500;

const food = (p: Pack): ItemId | undefined => (['energyBar', 'riceBall'] as const).find((id) => (p[id] ?? 0) > 0);
const take = (p: Pack, id: ItemId, n = -1): Pack => ({ ...p, [id]: (p[id] ?? 0) + n });
const tire = (b: Body, n: number): Body => ({ ...b, stamina: Math.max(0, b.stamina - n) });
const rest = (b: Body, n: number): Body => ({ ...b, stamina: Math.min(100, b.stamina + n) });

/**
 * Where events happen on this climb: about one every 3,000 px of trail, never near a stop
 * or the summit, in a shuffled order without repeats until all have come up. A stream
 * only crosses the lower trail on some routes, and only matters if you carry water bottles.
 */
export function placeEvents(m: Mountain, seed: number, bottles: number): { x: number; id: EventId }[] {
  const rnd = mulberry32(seed);
  const all: EventId[] = ['trade', 'injured', 'view', 'shortcut', 'lostItem', 'wildlife', 'stream'];
  let bag: EventId[] = [];
  const out: { x: number; id: EventId }[] = [];
  for (let x0 = 2500; x0 < m.summitX; x0 += EVERY_PX) {
    const x = Math.round(x0 + (rnd() - 0.5) * 1000);
    if (x > m.summitX - CLEAR_PX - SHORTCUT_PX || m.stops.some((st) => Math.abs(st.x - x) < CLEAR_PX + SHORTCUT_PX)) continue;
    if (!bag.length) bag = [...all].sort(() => rnd() - 0.5);
    const streamOk = bottles > 0 && altAt(m, x) < (m.streamBelowM ?? 0);
    const i = bag.findIndex((id) => id !== 'stream' || streamOk);
    if (i < 0) continue;
    out.push({ x, id: bag.splice(i, 1)[0] });
  }
  return out;
}

/** `fits` says whether one more of an item fits in the pack; `trait` and `altitudeM` set how fast time stopped drains you. */
interface Context {
  animal: string;
  bottles: number;
  filter: boolean;
  trait: Trait;
  altitudeM: number;
  fits: (id: ItemId) => boolean;
}

export function trailEvent(id: EventId, t: Trail, c: Context): TrailEvent {
  const snack = food(t.pack);
  const wait = (tr: Trail, min: number, stamina = 0): Trail => ({ ...tr, minutes: tr.minutes + min, body: rest(stopFor(tr.body, min, c.trait, c.altitudeM), stamina) });
  const on = (msg: string): Choice => ({ label: msg, enabled: true, pick: (tr) => ({ trail: tr, msg: '' }) });
  switch (id) {
    case 'trade':
      return {
        text: 'A hiker coming down has spare water but has run out of food. Trade a snack for a litre?',
        choices: [
          { label: !snack ? 'You have no snack to trade' : c.fits('water') ? `Trade: ${ITEMS[snack].name.toLowerCase()} for 1 L water` : 'No room in your pack for a litre', enabled: !!snack && c.fits('water'), pick: (tr) => ({ trail: { ...tr, pack: take(take(tr.pack, snack!), 'water', 1) }, msg: 'A fair trade. You both walk on happier.' }) },
          on('No thanks'),
        ],
      };
    case 'injured':
      return {
        text: 'A hiker sits by the trail with a badly twisted knee.',
        choices: [
          { label: `Patch them up · first-aid kit, 1 hour · +${HELP_COINS} coins`, enabled: (t.pack.firstAid ?? 0) > 0, pick: (tr) => ({ trail: { ...wait(tr, 60), pack: take(tr.pack, 'firstAid'), coins: tr.coins + HELP_COINS }, msg: `You strap the knee and help them to their feet. Their thanks: ${HELP_COINS} coins.` }) },
          on('Promise to send help from the next hut'),
        ],
      };
    case 'view':
      return {
        text: 'The cloud parts, and the valley opens up far below you.',
        choices: [
          { label: 'Stop and take it in · 15 min · stamina +25', enabled: true, pick: (tr) => ({ trail: wait(tr, 15, 25), msg: 'You breathe slowly and let the view settle.' }) },
          on('Keep walking'),
        ],
      };
    case 'shortcut':
      return {
        text: 'A steep scramble cuts off a long bend of the trail.',
        choices: [
          { label: 'Take the scramble · stamina −30', enabled: true, pick: (tr) => ({ trail: { ...tr, aheadPx: SHORTCUT_PX, body: tire(tr.body, 30) }, msg: 'Hands and feet, and you are past the bend.' }) },
          on('Stay on the trail'),
        ],
      };
    case 'lostItem':
      return {
        text: 'Someone has dropped an energy bar by the trail, still wrapped.',
        choices: [{ label: c.fits('energyBar') ? 'Pick it up' : 'No room in your pack', enabled: c.fits('energyBar'), pick: (tr) => ({ trail: { ...tr, pack: take(tr.pack, 'energyBar', 1) }, msg: 'Finders keepers. An energy bar.' }) }, on('Leave it for its owner')],
      };
    case 'wildlife':
      return {
        text: `${/^[aeiou]/i.test(c.animal) ? 'An' : 'A'} ${c.animal} watches you from a rock nearby.`,
        choices: [
          { label: 'Sit still and watch it · 10 min · stamina +15', enabled: true, pick: (tr) => ({ trail: wait(tr, 10, 15), msg: `The ${c.animal} hops a little closer, then away. A quiet moment.` }) },
          on('Walk on quietly'),
        ],
      };
    case 'stream':
      return {
        text: c.filter ? 'A clear stream crosses the trail. Your filter makes it safe to drink.' : 'A clear stream crosses the trail. It looks clean, but the water is untreated.',
        choices: [
          {
            label: `Fill your bottles · ${c.bottles} L${c.filter ? ' through the filter' : ', untreated'}`,
            enabled: (t.pack.water ?? 0) < c.bottles,
            pick: (tr, roll) => {
              const sick = !c.filter && roll < 0.5;
              return { trail: { ...tr, pack: refillBottles(tr.pack, c.bottles), body: { ...tr.body, stomachBug: tr.body.stomachBug || sick } }, msg: sick ? 'Your stomach starts to churn. A first-aid kit has medicine for it.' : 'Cold, fresh water.' };
            },
          },
          on('Walk on'),
        ],
      };
  }
}
