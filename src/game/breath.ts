/**
 * The breathing guide shown while resting: 4 s in, 6 s out, so 6 breaths a minute,
 * the slow pace that calms the heart (resonance breathing). Real seconds, not game time.
 */
const IN_S = 4;
const OUT_S = 6;

/** How full the lungs are (0..1) at `sec` seconds into the rest, and whether to breathe in. */
export function breath(sec: number): { full: number; inhale: boolean } {
  const t = sec % (IN_S + OUT_S);
  // Eased so the circle slows at the top and bottom, like a real breath.
  const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
  return t < IN_S ? { full: ease(t / IN_S), inhale: true } : { full: 1 - ease((t - IN_S) / OUT_S), inhale: false };
}
