import { FUJI } from './fuji';
import type { Pack } from './items';

export interface RunResult {
  reachedM: number;
  summited: boolean;
  rescued: boolean;
  turnedBack: boolean;
  health: number;
  /** In-game hours spent climbing. */
  hours: number;
  /** Consumables lost during the rescue. */
  lost: Pack;
}

export interface Payout {
  lines: [string, number][];
  total: number;
}

export function payout(r: RunResult): Payout {
  const span = FUJI.summitM - FUJI.startM;
  const climbed = Math.max(0, r.reachedM - FUJI.startM);
  const lines: [string, number][] = [];
  lines.push([`Height climbed (${climbed.toLocaleString('en-US')} of ${span.toLocaleString('en-US')} m)`, Math.round((FUJI.baseCoins * climbed) / span)]);
  if (r.summited) lines.push(['Summit bonus', 80]);
  if (!r.rescued) {
    lines.push(['Safe return', 30]);
    lines.push([`Condition (health ${Math.round(r.health)})`, Math.round(r.health * 0.3)]);
  }
  let total = lines.reduce((s, [, v]) => s + v, 0);
  if (r.rescued) {
    const fee = -Math.floor(total / 2);
    lines.push(['Rescue: you keep half', fee]);
    total += fee;
  }
  return { lines, total };
}
