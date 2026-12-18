import { describe, expect, it } from 'vitest';
import { dimAlpha, windDown, WIND_DOWN_MIN } from '../src/game/winddown';

describe('wind-down', () => {
  it('runs from 0 to 1 over 15 real minutes, then stays there', () => {
    expect(WIND_DOWN_MIN).toBe(15);
    expect(windDown(0)).toBe(0);
    expect(windDown(450)).toBe(0.5);
    expect(windDown(900)).toBe(1);
    expect(windDown(5000)).toBe(1);
  });

  it('dims gently: hardly at first, never so dark the trail is lost', () => {
    expect(dimAlpha(0)).toBe(0);
    expect(dimAlpha(0.5)).toBeLessThan(0.1);
    expect(dimAlpha(1)).toBe(0.3);
  });
});
