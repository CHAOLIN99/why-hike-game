// A watercolour picture book in the snow: pale ice and paper, with a few deep, muted
// paints for the things that matter. Lines are pencil, never pure black.
export const PAL = {
  /** The paper sky behind everything. */
  bg: 0xe6f0f4,
  /** Pencil: outlines and main text. */
  deep: 0x26343c,
  /** Small text: 4.5:1 and better on bg and card. */
  muted: 0x46606d,
  /** Clean paper, for panels and snow. */
  card: 0xfafcfb,
  /** Washes of cold air, ice and rock. */
  sky: 0xbfd8e4,
  ice: 0x9dc0cf,
  stone: 0x8d9ea6,
  navy: 0x204b61,
  green: 0x3d6a42,
  leaf: 0x7f9a62,
  ochre: 0xa88a3c,
  straw: 0xdcc99c,
  wood: 0x7d5a42,
  rust: 0xb9572c,
  sun: 0xf6e2b0,
  night: 0x173240,
  /** One coat colour per hiker, chosen by the owner. */
  fur: [0xffeeb3, 0xb4d7cd, 0x8ea8c3, 0xf47321],
} as const;

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** Two paints mixed: t = 0 is all a, 1 is all b. */
export function mix(a: number, b: number, t: number): number {
  const part = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return part(16) | part(8) | part(0);
}

export const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
/** Titles only: a picture-book serif from the fonts devices already have. */
export const BOOK = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
