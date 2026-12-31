import { describe, expect, it } from 'vitest';
import { readAnswer } from './party-result';
import { mergeResults } from './party-steps';
import { Story, mergeStories, readStory } from './party-story';
import { CLOSE_150, CLOSE_300, CLOSE_50 } from './party-story.fixture';

const read = (raw: unknown, runs = 50) => readStory(raw, runs);
/** A copy of the first step's story, changed. */
const changed = (change: (story: typeof CLOSE_50) => void) => {
  const story = structuredClone(CLOSE_50);
  change(story);
  return read(story);
};

const answer = (runs: number, story?: unknown) =>
  readAnswer({ runs, winRate: { point: 0.6 }, members: [{ side: 'party' }], story })!;

describe('readStory', () => {
  it('reads the story of a real answer', () => {
    expect(read(CLOSE_50)).toEqual(CLOSE_50);
  });

  it('leaves out what it does not read', () => {
    const more = { ...structuredClone(CLOSE_50), next: true };
    Object.assign(more.nodes['hero'], { hpLost: 12, firstTurn: [1] });
    expect(read(more)).toEqual(CLOSE_50);
  });

  it('is none where the answer has none', () => {
    expect(read(undefined)).toBeNull();
    expect(read({})).toBeNull();
    expect(answer(50).story).toBeNull();
    expect(answer(50, CLOSE_50).story).toEqual(CLOSE_50);
  });

  it.each([
    ['a ladder that does not add up to the fights', (s) => (s.ladder[0] += 1)],
    ['a ladder of five steps', (s) => (s.ladder = [30, 0, 0, 0, 20])],
    ['a count that is not a number', (s) => (s.ladder[3] = '0' as unknown as number)],
    ['a negative count', (s) => (s.nodes['wyvern']['dead'] = -1)],
    [
      'a negative rung that still adds up',
      (s) => (s.ladder = [s.ladder[0] + 1, s.ladder[1], s.ladder[2], -1, s.ladder[4], 0]),
    ],
    ['a missing count of a node', (s) => delete s.nodes['hero']['came']],
    ['no rounds', (s) => delete (s.rounds as Partial<Story['rounds']>).sum],
    ['no shortest fight', (s) => delete (s.rounds as Partial<Story['rounds']>).min],
    ['no longest fight', (s) => delete (s.rounds as Partial<Story['rounds']>).max],
    ['a missing ending', (s) => delete (s.endedIn as Partial<Story['endedIn']>).lost],
    ['an ending that is no count', (s) => (s.endedIn.won['6'] = null as unknown as number)],
  ] as [string, (story: typeof CLOSE_50) => unknown][])('is none with %s', (_, change) => {
    expect(changed(change)).toBeNull();
  });
});

describe('mergeStories', () => {
  const [first, second, third] = [read(CLOSE_50)!, read(CLOSE_150, 150)!, read(CLOSE_300, 300)!];
  const whole = mergeStories(mergeStories(first, second), third)!;

  it('adds field by field', () => {
    expect(whole.ladder).toEqual([175, 68, 30, 0, 227, 0]);
    expect(whole.rounds).toEqual({
      sum: CLOSE_50.rounds.sum + CLOSE_150.rounds.sum + CLOSE_300.rounds.sum,
      min: Math.min(CLOSE_50.rounds.min, CLOSE_150.rounds.min, CLOSE_300.rounds.min),
      max: Math.max(CLOSE_50.rounds.max, CLOSE_150.rounds.max, CLOSE_300.rounds.max),
    });
    const wyverns = [CLOSE_50, CLOSE_150, CLOSE_300].map((story) => story.nodes['wyvern']);
    for (const field of ['came', 'acted', 'lost', 'dead', 'fallen', 'broughtDown']) {
      const sum = wyverns.reduce((total, node) => total + node[field], 0);
      expect(whole.nodes['wyvern'][field as 'came']).toBe(sum);
    }
  });

  it('takes the shortest and the longest of either', () => {
    const [a, b] = [structuredClone(first), structuredClone(second)];
    a.rounds = { sum: 10, min: 1, max: 3 };
    b.rounds = { sum: 20, min: 2, max: 50 };
    expect(mergeStories(a, b)!.rounds).toEqual({ sum: 30, min: 1, max: 50 });
    expect(mergeStories(b, a)!.rounds).toEqual({ sum: 30, min: 1, max: 50 });
  });

  it('adds the endings round by round', () => {
    const [a, b] = [structuredClone(first), structuredClone(second)];
    a.endedIn = { won: { '3': 1 }, lost: { '4': 2 }, undecided: {} };
    b.endedIn = { won: { '3': 5, '9': 1 }, lost: {}, undecided: { '50': 2 } };
    expect(mergeStories(a, b)!.endedIn).toEqual({
      won: { '3': 6, '9': 1 },
      lost: { '4': 2 },
      undecided: { '50': 2 },
    });
  });

  it('gives the same in either order', () => {
    expect(mergeStories(third, mergeStories(second, first))).toEqual(whole);
  });

  it('keeps a node that only one of the two has', () => {
    const lone = structuredClone(second);
    lone.nodes = { ogre: second.nodes['wyvern'] };
    const merged = mergeStories(first, lone)!;
    expect(merged.nodes['ogre']).toEqual(second.nodes['wyvern']);
    expect(merged.nodes['hero']).toEqual(first.nodes['hero']);
  });

  it('is none when one of the two came without', () => {
    expect(mergeStories(first, null)).toBeNull();
    expect(mergeStories(null, first)).toBeNull();
  });

  it('does not change what it adds up', () => {
    mergeStories(first, second);
    expect(first).toEqual(CLOSE_50);
  });

  it('goes with the results of the steps', () => {
    const merged = mergeResults(answer(50, CLOSE_50), answer(150, CLOSE_150));
    expect(merged.story).toEqual(mergeStories(first, second));
    expect(mergeResults(answer(50, CLOSE_50), answer(150)).story).toBeNull();
    expect(mergeResults(answer(50), answer(150, CLOSE_150)).story).toBeNull();
  });
});
