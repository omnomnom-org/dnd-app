import { describe, expect, it } from 'vitest';
import { BIG_STEPS, CLOSE_STEPS, LOST_STEPS } from './party-facts.fixture';
import { Fact, Story, mergeStories, reached, readStory } from './party-story';

type Step = (typeof CLOSE_STEPS)[number];
const RUNS = [50, 150, 300];
const wins = (ladder: number[]) => ladder[0] + ladder[1] + ladder[2];
const read = (raw: unknown, i = 0) =>
  readStory(raw, RUNS[i], wins((raw as Step).ladder)) as Story | null;
const changed = (change: (story: Step) => void, i = 0) => {
  const story = structuredClone(CLOSE_STEPS[i]);
  change(story);
  return read(story, i)!;
};
const steps = (all: typeof CLOSE_STEPS) => all.map((step, i) => read(step, i)!);
const merged = (all: Story[]) => all.slice(1).reduce((a, b) => mergeStories(a, b)!, all[0]);
const factIn = (story: Story, kind: Fact['kind'], a: string, b: string) =>
  story.facts!.list.find((fact) => fact.kind === kind && fact.a === a && fact.b === b)?.n;
const eventIn = (story: Story, what: string, who: string, deed: string, round: number) =>
  story.course!.find(
    (row) => row.what === what && row.who === who && row.deed === deed && row.round === round,
  )?.fights;
/** A list with no room left: rows of a kind that the page does not know fill it. */
const fill = (story: Step) => {
  while (story.facts.length < 400) story.facts.push({ ...story.facts[0], kind: 'later' });
};
const without = (story: Step, kind: string, a: string, b: string) => {
  story.facts = story.facts.filter((f) => f.kind !== kind || f.a !== a || f.b !== b);
};

describe('the facts of the story', () => {
  it('reads every fact and row of nine real answers', () => {
    for (const all of [CLOSE_STEPS, BIG_STEPS, LOST_STEPS]) {
      all.forEach((raw, i) => {
        const story = read(raw, i)!;
        expect(story.facts!.list).toEqual(raw.facts);
        expect(story.facts!.full).toBe(false);
        expect(Object.keys(story.facts!.firstTurn)).toEqual(Object.keys(raw.nodes));
        expect(story.course!.length).toBe(raw.course.length);
      });
    }
  });

  it('reads an empty name where a row of the course has none', () => {
    const story = read(CLOSE_STEPS[0])!;
    expect(story.course!.some((row) => row.who === '' || row.deed === '')).toBe(true);
    expect(story.course!.every((row) => typeof row.who === 'string')).toBe(true);
  });

  it('leaves out a kind of fact that it does not know', () => {
    const story = changed((s) => s.facts.push({ kind: 'later', a: 'nobody', b: '', n: [] }));
    expect(story.facts!.list).toEqual(CLOSE_STEPS[0].facts);
  });

  // Each one breaks the facts and nothing else: the course and the ladder stay.
  it.each([
    ['none', (s) => delete (s as Partial<Step>).facts],
    ['a list that is none', (s) => (s.facts = {} as Step['facts'])],
    ['a row of five numbers', (s) => s.facts[0].n.pop()],
    ['a number that is not whole', (s) => (s.facts[0].n[0] = 0.5)],
    ['a row without a deed', (s) => (s.facts.find((f) => f.kind === 'open')!.b = '')],
    ['a node that is not here', (s) => (s.facts[0].a = 'hero-9')],
    [
      'a kind of monster that is not here',
      (s) => (s.facts.find((f) => f.kind === 'before')!.b = 'troll'),
    ],
    [
      'more fights than a row of the ladder has',
      (s) => (s.facts.find((f) => f.kind === 'before')!.n[1] = s.ladder[1] + 1),
    ],
    [
      'an opening in more fights than the node had a turn in',
      (s) => ((s.nodes['hero']['firstTurn'] as number[])[0] = 0),
    ],
    [
      'an effect in more fights than its opening',
      (s) => {
        const landed = s.facts.find((f) => f.kind === 'landed')!;
        const open = s.facts.find(
          (f) => f.kind === 'open' && f.a === landed.a && f.b === landed.b,
        )!;
        landed.n[0] = open.n[0] + 1;
      },
    ],
    [
      'an effect without its opening',
      (s) => {
        const landed = s.facts.find((f) => f.kind === 'landed')!;
        without(s, 'open', landed.a, landed.b);
      },
    ],
    ['the same fact twice', (s) => s.facts.push(s.facts[0])],
    [
      'a node without its turns',
      (s) => delete (s.nodes['wyvern'] as { firstTurn?: number[] }).firstTurn,
    ],
    [
      'more turns than a row of the ladder has',
      (s) => ((s.nodes['wyvern']['firstTurn'] as number[])[0] = s.ladder[0] + 1),
    ],
  ] as [string, (story: Step) => unknown][])('are none with %s', (_, change) => {
    const story = changed(change);
    expect('facts' in story).toBe(false);
    expect(story.course!.length).toBe(CLOSE_STEPS[0].course.length);
  });

  it('leaves out, of a full list, an effect whose opening had no room', () => {
    const landed = CLOSE_STEPS[0].facts.find((f) => f.kind === 'landed')!;
    const story = changed((s) => {
      without(s, 'open', landed.a, landed.b);
      fill(s);
    });
    expect(story.facts!.full).toBe(true);
    expect(factIn(story, 'landed', landed.a, landed.b)).toBeUndefined();
    expect(story.facts!.list.length).toBeGreaterThan(20);
  });
});

describe('the course of the story', () => {
  it.each([
    ['none', (s) => delete (s as Partial<Step>).course],
    ['a node that is not here', (s) => (s.course[0].who = 'hero-9')],
    ['a name that is no text', (s) => (s.course[0].who = 3 as unknown as string)],
    ['an empty deed', (s) => (s.course[0].deed = '')],
    ['a row that says nothing', (s) => (s.course[0].what = '')],
    ['a row before the first round', (s) => (s.course[0].round = 0)],
    ['a row of no count', (s) => (s.course[0].fights = -1)],
    ['more fights than there are', (s) => (s.course[0].fights = 51)],
    [
      'more fights than got that far',
      (s) => Object.assign(s.course[0], { round: 7, fights: reachedOf(s, 7) + 1 }),
    ],
    ['a list that is none', (s) => (s.course = {} as Step['course'])],
  ] as [string, (story: Step) => unknown][])('is none with %s', (_, change) => {
    const story = changed(change);
    expect('course' in story).toBe(false);
    expect(story.facts!.list).toEqual(CLOSE_STEPS[0].facts);
  });

  it('counts the fights that got to a round', () => {
    // Of 50 fights of the first step: 1 over in round 2, 4 in round 3.
    const { endedIn } = read(CLOSE_STEPS[0])!;
    expect([1, 2, 3, 4, 11].map((round) => reached(endedIn, 50, round))).toEqual([
      50, 50, 49, 45, 0,
    ]);
  });
});

const reachedOf = (story: Step, round: number) =>
  reached(story.endedIn as unknown as Story['endedIn'], 50, round);

describe('facts and course of two steps', () => {
  // One that no other fact hangs on.
  const beforeFact = CLOSE_STEPS[0].facts.find((f) => f.kind === 'before') as Fact;

  it('adds a fact by its kind and both its names, row by row of the ladder', () => {
    const story = merged(steps(CLOSE_STEPS));
    const raw = CLOSE_STEPS.map((step) =>
      step.facts.find((f) => f.kind === 'before' && f.a === 'hero')!,
    );
    const sum = [0, 1, 2, 3, 4, 5].map((i) => raw[0].n[i] + raw[1].n[i] + raw[2].n[i]);
    expect(factIn(story, 'before', 'hero', raw[0].b)).toEqual(sum);
    expect(story.facts!.firstTurn['hero']).toEqual([175, 68, 30, 0, 227, 0]);
    expect(story.facts!.full).toBe(false);
  });

  it('takes a fact that one answer lacks as 0 there', () => {
    const [first, second] = [beforeFact, CLOSE_STEPS[1].facts];
    const { kind, a, b } = first as Fact;
    const one = changed(() => {});
    const two = changed((s) => without(s, kind, a, b), 1);
    expect(second.some((f) => f.kind === kind && f.a === a && f.b === b)).toBe(true);
    expect(factIn(mergeStories(one, two)!, kind, a, b)).toEqual(first.n);
    expect(factIn(mergeStories(two, one)!, kind, a, b)).toEqual(first.n);
  });

  it('does not know a fact that a full list lacks', () => {
    const { kind, a, b } = beforeFact;
    const one = changed(() => {});
    const two = changed((s) => {
      without(s, kind, a, b);
      fill(s);
    }, 1);
    for (const both of [mergeStories(one, two)!, mergeStories(two, one)!]) {
      expect(factIn(both, kind, a, b)).toBeUndefined();
      expect(both.facts!.full).toBe(true);
    }
    // And it stays unknown with a third step that has it.
    const three = mergeStories(
      mergeStories(one, two),
      changed(() => {}, 2),
    )!;
    expect(factIn(three, kind, a, b)).toBeUndefined();
  });

  it('keeps only the rows of the course that every step has', () => {
    const all = steps(CLOSE_STEPS);
    const story = merged(all);
    const key = (row: { what: string; who: string | null; deed: string | null; round: number }) =>
      [row.what, row.who ?? '', row.deed ?? '', row.round].join('|');
    const [a, b, c] = CLOSE_STEPS.map((step) => new Set(step.course.map(key)));
    const shared = [...a].filter((row) => b.has(row) && c.has(row));
    expect(story.course!.map(key)).toEqual(shared);
    expect(shared.length).toBeLessThan(a.size);
    // 50 + 150 + 300 fights, as the three answers count the first Wyvern brought down in round 5.
    const row = ['oneBroughtDown', 'lastBroughtDown', 'wentDown'].find((what) =>
      all.every((step) => step.course!.some((r) => r.what === what && r.round === 5)),
    )!;
    const { who, deed } = all[0].course!.find((r) => r.what === row && r.round === 5)!;
    expect(eventIn(story, row, who, deed, 5)).toBe(
      all.reduce((sum, step) => sum + eventIn(step, row, who, deed, 5)!, 0),
    );
  });

  it('has each part only where both steps have it', () => {
    const one = changed(() => {});
    const noFacts = changed((s) => delete (s as Partial<Step>).facts, 1);
    const noCourse = changed((s) => delete (s as Partial<Step>).course, 1);
    expect(Object.keys(mergeStories(one, noFacts)!)).not.toContain('facts');
    expect(mergeStories(noFacts, one)!.course).toBeDefined();
    expect(Object.keys(mergeStories(one, noCourse)!)).not.toContain('course');
    expect(mergeStories(noCourse, one)!.facts).toBeDefined();
  });
});
