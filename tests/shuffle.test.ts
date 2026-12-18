import { describe, expect, it } from 'vitest';
import { fade, SHUFFLE_COUNT, SHUFFLE_SEC, shuffleAt, shuffleThings, THINGS } from '../src/game/shuffle';
import { mulberry32 } from '../src/art/noise';

describe('cognitive shuffle', () => {
  it('shows every thing once, in an order that changes with the seed', () => {
    const a = shuffleThings(mulberry32(1));
    expect([...a].sort()).toEqual([...THINGS].sort());
    expect(shuffleThings(mulberry32(2))).not.toEqual(a);
    expect(THINGS.length).toBeGreaterThanOrEqual(SHUFFLE_COUNT);
  });

  it('moves on every 8 seconds, then ends', () => {
    const order = ['a', 'b', 'c'];
    expect(SHUFFLE_SEC).toBe(8);
    expect(shuffleAt(order, 4).thing).toBe('a');
    expect(shuffleAt(order, 8.5).thing).toBe('b');
    expect(shuffleAt(order, 23).thing).toBe('c');
    expect(shuffleAt(order, 24)).toEqual({ alpha: 0 });
  });

  it('fades each thing in and out softly, fully shown in between', () => {
    expect(fade(0, 8)).toBe(0);
    expect(fade(0.75, 8)).toBe(0.5);
    expect(fade(4, 8)).toBe(1);
    expect(fade(8, 8)).toBe(0);
    expect(fade(9, 8)).toBe(0);
    expect(shuffleAt(['a', 'b'], 8).alpha).toBe(0);
  });
});
