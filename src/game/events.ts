import { mulberry32 } from '../art/noise';
import { land, type Body } from './body';
import { refillBottles, type ItemId, type Pack } from './items';
import { altAt, type Mountain } from './mountains';

export type EventId = 'trade' | 'injured' | 'rockfall' | 'shortcut' | 'lostItem' | 'thief' | 'stream';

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

/**
 * Where events happen on this climb: about one every 3,000 px of trail, never near a stop
 * or the summit, in a shuffled order without repeats until all have come up. A stream
 * only crosses the lower trail on some routes, and only matters if you carry water bottles.
 */
export function placeEvents(m: Mountain, seed: number, bottles: number): { x: number; id: EventId }[] {
  const rnd = mulberry32(seed);
  const all: EventId[] = ['trade', 'injured', 'rockfall', 'shortcut', 'lostItem', 'thief', 'stream'];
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

export function trailEvent(id: EventId, t: Trail, c: { thief: string; bottles: number; filter: boolean }): TrailEvent {
  const snack = food(t.pack);
  const on = (msg: string): Choice => ({ label: msg, enabled: true, pick: (tr) => ({ trail: tr, msg: '' }) });
  switch (id) {
    case 'trade':
      return {
        text: 'A hiker coming down has spare water but has run out of food. Trade a snack for a litre?',
        choices: [
          { label: snack ? `Trade: ${snack === 'riceBall' ? 'rice ball' : 'energy bar'} for 1 L water` : 'You have no snack to trade', enabled: !!snack, pick: (tr) => ({ trail: { ...tr, pack: take(take(tr.pack, snack!), 'water', 1) }, msg: 'A fair trade. You both walk on happier.' }) },
          on('No thanks'),
        ],
      };
    case 'injured':
      return {
        text: 'A hiker sits by the trail with a badly twisted knee.',
        choices: [
          { label: `Patch them up · first-aid kit, 1 hour · +${HELP_COINS} coins`, enabled: (t.pack.firstAid ?? 0) > 0, pick: (tr) => ({ trail: { ...tr, pack: take(tr.pack, 'firstAid'), minutes: tr.minutes + 60, coins: tr.coins + HELP_COINS }, msg: `You strap the knee and help them to their feet. Their thanks: ${HELP_COINS} coins.` }) },
          on('Promise to send help from the next hut'),
        ],
      };
    case 'rockfall':
      return {
        text: 'Stones are clattering down the gully the trail crosses.',
        choices: [
          { label: 'Run across · stamina −25', enabled: true, pick: (tr, roll) => (roll < 1 / 3 ? { trail: { ...tr, body: { ...tr.body, stamina: Math.max(0, tr.body.stamina - 25), health: Math.max(0, tr.body.health - 25) } }, msg: 'A stone hits you as you run. Health −25.' } : { trail: { ...tr, body: { ...tr.body, stamina: Math.max(0, tr.body.stamina - 25) } }, msg: 'You make it across, heart pounding.' }) },
          { label: 'Wait for it to stop · 30 min', enabled: true, pick: (tr) => ({ trail: { ...tr, minutes: tr.minutes + 30 }, msg: 'The gully goes quiet. You cross safely.' }) },
        ],
      };
    case 'shortcut':
      return {
        text: 'A steep scramble cuts off a long bend of the trail.',
        choices: [
          { label: 'Take the scramble · stamina −30', enabled: true, pick: (tr, roll) => ({ trail: { ...tr, aheadPx: SHORTCUT_PX, body: roll < 0.25 ? land({ ...tr.body, stamina: Math.max(0, tr.body.stamina - 30) }, 230, false) : { ...tr.body, stamina: Math.max(0, tr.body.stamina - 30) } }, msg: roll < 0.25 ? 'You slip on the loose rock and land hard.' : 'Hands and feet, and you are past the bend.' }) },
          on('Stay on the trail'),
        ],
      };
    case 'lostItem':
      return {
        text: 'Someone has dropped an energy bar by the trail, still wrapped.',
        choices: [{ label: 'Pick it up', enabled: true, pick: (tr) => ({ trail: { ...tr, pack: take(tr.pack, 'energyBar', 1) }, msg: 'Finders keepers. An energy bar.' }) }, on('Leave it for its owner')],
      };
    case 'thief':
      return {
        text: `${/^[aeiou]/i.test(c.thief) ? 'An' : 'A'} ${c.thief} is eyeing your pack.`,
        choices: [
          { label: 'Ignore it', enabled: true, pick: (tr, roll) => (snack && roll < 0.5 ? { trail: { ...tr, pack: take(tr.pack, snack) }, msg: `The ${c.thief} makes off with your ${snack === 'riceBall' ? 'rice ball' : 'energy bar'}!` } : { trail: tr, msg: `The ${c.thief} loses interest.` }) },
          { label: 'Shoo it away · stamina −10', enabled: true, pick: (tr) => ({ trail: { ...tr, body: { ...tr.body, stamina: Math.max(0, tr.body.stamina - 10) } }, msg: `You flap your arms. The ${c.thief} hops off, offended.` }) },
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
