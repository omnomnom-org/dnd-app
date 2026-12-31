import { afterEach, describe, expect, it, vi } from 'vitest';
import { highestThree, rollDie, rollScores } from './dice';

describe('dice', () => {
  /** The browser's source gives these bytes, one for each call. */
  const bytes = (...values: number[]) => {
    let next = 0;
    return vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      (array as Uint8Array)[0] = values[next++ % values.length];
      return array;
    });
  };

  afterEach(() => vi.restoreAllMocks());

  it('gives every face as often as every other', () => {
    bytes(...Array.from({ length: 252 }, (_, i) => i));
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 252; i++) counts[rollDie() - 1]++;
    expect(counts).toEqual([42, 42, 42, 42, 42, 42]);
  });

  it('throws away the bytes that would favour the low faces', () => {
    const source = bytes(252, 253, 255, 251);
    expect(rollDie()).toBe(6);
    expect(source).toHaveBeenCalledTimes(4);
  });

  it('rolls four dice for each of six numbers', () => {
    bytes(0, 1, 2, 3, 4, 5);
    const dice = rollScores();
    expect(dice).toHaveLength(6);
    expect(dice.slice(0, 2)).toEqual([
      [1, 2, 3, 4],
      [5, 6, 1, 2],
    ]);
  });

  it('adds the highest three and names the one left out', () => {
    expect(highestThree([1, 6, 3, 5])).toEqual({ kept: [6, 5, 3], left: 1, total: 14 });
    expect(highestThree([4, 4, 4, 4])).toEqual({ kept: [4, 4, 4], left: 4, total: 12 });
  });
});
