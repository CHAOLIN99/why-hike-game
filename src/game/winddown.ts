/**
 * A session winds down by itself: over 15 real minutes of climbing the screen dims and the
 * music slows, then the game says goodnight. Sleep guidance asks for a short, calm routine
 * and screens off before bed, so the game should end rather than keep you playing.
 */
export const WIND_DOWN_MIN = 15;
/** "A few more minutes" asks again after this long. */
export const SNOOZE_MIN = 5;

/** How far into the wind-down, 0..1, after `sec` real seconds on the trail. */
export const windDown = (sec: number): number => Math.min(1, sec / (WIND_DOWN_MIN * 60));

/** How dark the screen is at `k`: barely at first, most of it near the end. */
export const dimAlpha = (k: number): number => 0.3 * k * k;
