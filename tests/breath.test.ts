import { describe, expect, it } from 'vitest';
import { breath } from '../src/game/breath';

describe('breathing guide', () => {
  it('breathes in for 4 s and out for 6 s: six breaths a minute', () => {
    expect(breath(0)).toEqual({ full: 0, inhale: true });
    expect(breath(2).inhale).toBe(true);
    expect(breath(4)).toEqual({ full: 1, inhale: false });
    expect(breath(9.9).inhale).toBe(false);
    expect(breath(10)).toEqual(breath(0));
    expect(breath(60)).toEqual(breath(0));
  });

  it('fills while breathing in and empties while breathing out', () => {
    expect(breath(1).full).toBeLessThan(breath(3).full);
    expect(breath(6).full).toBeGreaterThan(breath(8).full);
  });
});
