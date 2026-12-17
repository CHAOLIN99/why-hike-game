import type { Mountain } from './mountains';

export interface RunResult {
  reachedM: number;
  summited: boolean;
  turnedBack: boolean;
  health: number;
  /** In-game hours spent climbing. */
  hours: number;
}

export interface Payout {
  lines: [string, number][];
  total: number;
}

export function payout(r: RunResult, m: Mountain): Payout {
  const span = m.summitM - m.startM;
  const climbed = Math.max(0, r.reachedM - m.startM);
  const share = climbed / span;
  const lines: [string, number][] = [];
  lines.push([`Height climbed (${climbed.toLocaleString('en-US')} of ${span.toLocaleString('en-US')} m)`, Math.round(m.baseCoins * share)]);
  // The summit is only half the climb: its bonus is paid on getting back down.
  if (r.summited) lines.push(['Summit bonus', m.summitBonus]);
  // Return bonuses scale with the share climbed, so turning back at the trailhead earns nothing.
  lines.push(['Safe return', Math.round(30 * share)]);
  lines.push([`Condition (health ${Math.round(r.health)})`, Math.round(r.health * 0.3 * share)]);
  return { lines, total: lines.reduce((s, [, v]) => s + v, 0) };
}
