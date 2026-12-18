/**
 * Cognitive shuffling: picturing a slow string of simple, unrelated things, about one every
 * 8 seconds, quiets the busy thinking that keeps people awake (Beaudoin's "serial diverse
 * imagining"). The things are calm, easy to picture and tied to nothing that worries.
 */
export const SHUFFLE_SEC = 8;
/** How many things the goodnight screen shows before leaving the player to carry on alone. */
export const SHUFFLE_COUNT = 12;
/** Seconds each thing takes to fade in, and again to fade out. */
const FADE_SEC = 1.5;

export const THINGS = [
  'a pine cone', 'a lantern', 'a cloud', 'a smooth pebble', 'a cup of tea', 'a feather',
  'a snowflake', 'a wooden bench', 'a folded map', 'a wool sock', 'a candle', 'a leaf',
  'a pair of boots', 'a mountain lake', 'a bowl of rice', 'a moth', 'a rope', 'a bell',
  'a patch of moss', 'a blanket', 'a star', 'an apple', 'a puddle', 'a fern',
] as const;

/** Every thing once, in a random order, so no two in a row are alike. */
export function shuffleThings(rnd: () => number): string[] {
  const out: string[] = [...THINGS];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How visible something shown for `len` seconds is, `sec` seconds in: a soft fade in and out. */
export const fade = (sec: number, len: number): number =>
  sec < 0 || sec > len ? 0 : Math.min(1, sec / FADE_SEC, (len - sec) / FADE_SEC);

/** The thing to picture `sec` seconds into the sequence, and how visible it is; none once the sequence is over. */
export function shuffleAt(order: readonly string[], sec: number): { thing?: string; alpha: number } {
  const i = Math.floor(sec / SHUFFLE_SEC);
  if (sec < 0 || i >= order.length) return { alpha: 0 };
  return { thing: order[i], alpha: fade(sec - i * SHUFFLE_SEC, SHUFFLE_SEC) };
}
