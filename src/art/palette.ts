// Sage forest palette. Roles: bg = sky/background, deep = ink (hiker, title),
// muted = secondary text, steel = ground edge + back limbs, sky = soft fills
// (ridges, ground layers, peaks), accent = flags, sun = the sun disc,
// packs = one backpack colour per hiker.
export const PAL = {
  bg: 0xebebd8,
  deep: 0x455230,
  /** Between steel and deep: small text in steel falls short of 4.5:1 contrast on bg. */
  muted: 0x56663b,
  steel: 0x637545,
  sky: 0x9ba685,
  /** A lighter tint of bg, for cards and panels. */
  card: 0xf5f5ec,
  accent: 0xebebd8,
  sun: 0x9ba685,
  sunAlpha: 0.45,
  packs: [0xebebd8, 0x9ba685, 0x637545, 0xebebd8],
} as const;

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

export const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
