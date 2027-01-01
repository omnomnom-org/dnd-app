import { describe, expect, it } from 'vitest';
import { compare, contrasts, cutOf, fisher, holm } from './party-compare';
import { BIG_STEPS, CLOSE_STEPS, LOST_STEPS } from './party-facts.fixture';
import { Fact, Facts, Story, mergeStories, readStory } from './party-story';

const sample = (steps: typeof CLOSE_STEPS) =>
  steps
    .map((step, i) => {
      const wins = step.ladder[0] + step.ladder[1] + step.ladder[2];
      return readStory(step, [50, 150, 300][i], wins) as Story;
    })
    .reduce((a, b) => mergeStories(a, b)!);

/** A fact by how often it was so in the fights of the first row and of the fifth. */
const fact = (kind: Fact['kind'], a: string, b: string, better: number, worse: number): Fact => ({
  kind,
  a,
  b,
  n: [better, 0, 0, 0, worse, 0],
});
const facts = (list: Fact[]): Facts => ({ list, full: false });
const ladder = (better = 100, worse = 100) => [better, 0, 0, 0, worse, 0];
const kept = (list: Fact[], better = 100, worse = 100) =>
  contrasts(facts(list), ladder(better, worse), 3).map(
    (c) => `${c.fact.kind} ${c.fact.a} ${c.fact.b}`,
  );

describe('the test that chance alone is judged by', () => {
  it.each([
    [[3, 1, 1, 3], 0.4857142857],
    [[1, 9, 11, 3], 0.0027594562],
    [[3, 27, 5, 25], 0.706469199],
    [[50, 50, 35, 65], 0.044932],
  ])('gives the known value for %j', ([a, b, c, d], p) => {
    expect(fisher(a, b, c, d)).toBeCloseTo(p, 8);
  });

  it('passes 212 of 273 against 68 of 227, and not 3 of 30 against 5 of 30', () => {
    expect(fisher(212, 61, 68, 159)).toBeLessThan(1e-20);
    expect(fisher(3, 27, 5, 25)).toBeGreaterThan(0.05);
  });

  it('makes each test pay for all that were made, by Holm', () => {
    const left = (...p: number[]) => holm(p.map((value) => ({ p: value }))).map((t) => t.p);
    expect(left(0.04, 0.01, 0.02)).toEqual([0.01, 0.02, 0.04]);
    // 0.03 does not pass 0.05 / 2, so what comes after it does not pass either.
    expect(left(0.04, 0.01, 0.03)).toEqual([0.01]);
    expect(left(0.03, 0.04)).toEqual([]);
    expect(left()).toEqual([]);
  });
});

describe('the cut of the ladder', () => {
  it.each([
    [[0, 0, 0, 0, 471, 29], null],
    [[175, 68, 30, 0, 227, 0], 3],
    [[387, 39, 48, 0, 26, 0], 1],
    // Won and not won, although a cut elsewhere would give two groups more alike.
    [[200, 50, 220, 0, 30, 0], 3],
    [[200, 50, 221, 0, 29, 0], 2],
    // The smaller group is largest between somebody killed and undecided or below.
    [[300, 150, 30, 0, 20, 0], 1],
    [[10, 10, 9, 10, 30, 431], 5],
    [[30, 0, 0, 0, 0, 0], null],
    [[0, 0, 0, 0, 0, 0], null],
  ])('cuts %j at %s', (list, cut) => {
    expect(cutOf(list)).toBe(cut);
  });
});

describe('which facts set the two groups apart', () => {
  it('asks for 30 fights of each group in which the thing could happen', () => {
    const first = [fact('before', 'hero', 'wyvern', 29, 0)];
    expect(kept(first, 29, 100)).toEqual([]);
    expect(kept(first, 30, 100)).toEqual(['before hero wyvern']);
    expect(kept([fact('before', 'hero', 'wyvern', 100, 0)], 100, 29)).toEqual([]);
    // For what an opening did, only the fights with that opening count.
    const hit = (better: number) => [
      fact('open', 'hero', 'Javelin', better, 100),
      fact('landed', 'hero', 'Javelin', better, 0),
    ];
    expect(kept(hit(29))).toEqual([]);
    expect(kept(hit(30))).toEqual(['landed hero Javelin']);
  });

  it('asks for 15 points, counted in whole fights', () => {
    const apart = (worse: number) =>
      kept([fact('before', 'hero', 'wyvern', 500, worse)], 1000, 1000);
    expect(apart(350)).toEqual(['before hero wyvern']);
    expect(apart(351)).toEqual([]);
  });

  it('asks that chance alone seldom gives it, among all that were looked at', () => {
    const slight = fact('before', 'hero', 'wyvern', 50, 35);
    expect(kept([slight])).toEqual(['before hero wyvern']);
    // One more fact looked at, which is not shown itself, and the first no longer passes.
    expect(kept([slight, fact('before', 'hero-2', 'wyvern', 50, 50)])).toEqual([]);
  });

  it('does not compare which opening was chosen, since nobody chooses it by chance', () => {
    // Far apart: taken in nine of ten of the better fights and one of ten of the worse.
    const chosen = fact('open', 'hero', 'Javelin', 90, 10);
    expect(kept([chosen])).toEqual([]);
    expect(compare(facts([chosen]), ladder())).toMatchObject({
      first: { better: [], worse: [] },
      worked: [],
    });
    for (const steps of [CLOSE_STEPS, BIG_STEPS]) {
      const story = sample(steps);
      expect(story.facts!.list.some((f) => f.kind === 'open')).toBe(true);
      const found = contrasts(story.facts!, story.ladder, cutOf(story.ladder)!);
      expect(found.map((c) => c.fact.kind)).not.toContain('open');
    }
  });

  it('makes no opening that was chosen pay in Holm, since none is tested', () => {
    const slight = fact('before', 'hero', 'wyvern', 50, 35);
    expect(kept([slight, fact('open', 'hero-2', 'Javelin', 50, 50)])).toEqual([
      'before hero wyvern',
    ]);
  });

  it('counts what an opening did as a share of the fights with that opening', () => {
    const list = [
      fact('open', 'hero', 'Javelin', 50, 80),
      fact('landed', 'hero', 'Javelin', 40, 10),
    ];
    expect(contrasts(facts(list), ladder(), 3).map((c) => [c.better, c.worse])).toEqual([
      [
        { n: 40, of: 50 },
        { n: 10, of: 80 },
      ],
    ]);
  });

  it('shows at most three on each side, one for each hero, the furthest apart first', () => {
    const list = [
      fact('before', 'hero', 'ogre', 88, 30),
      fact('before', 'hero', 'worg', 90, 30),
      fact('before', 'hero-2', 'worg', 80, 30),
      fact('before', 'hero-3', 'worg', 85, 30),
      fact('before', 'hero-4', 'worg', 75, 30),
      fact('before', 'hero-5', 'worg', 30, 80),
    ];
    const { first } = compare(facts(list), ladder())!;
    expect(first.better.map((c) => `${c.fact.a} ${c.fact.b}`)).toEqual([
      'hero worg',
      'hero-3 worg',
      'hero-2 worg',
    ]);
    expect(first.worse.map((c) => c.fact.a)).toEqual(['hero-5']);
  });

  /** An opening taken in every fight, and in how many of each group it worked. */
  const opening = (node: string, deed: string, better: number, worse: number) => [
    fact('open', node, deed, 100, 100),
    fact('landed', node, deed, better, worse),
  ];

  it('shows at most four creatures and two openings of each, the furthest apart first', () => {
    const list = [1, 2, 3, 4, 5].flatMap((hero) => [
      ...opening(`hero-${hero}`, 'Dash', 30, 5),
      ...opening(`hero-${hero}`, 'Fireball', 60 + hero, 20),
      ...opening(`hero-${hero}`, 'Sleep', 35, 5),
    ]);
    const { worked } = compare(facts(list), ladder())!;
    expect(worked.map((c) => c.node)).toEqual(['hero-5', 'hero-4', 'hero-3', 'hero-2']);
    expect(worked[0].list.map((c) => c.fact.b)).toEqual(['Fireball', 'Sleep']);
  });

  it('tells of one opening only the outcome that differs more', () => {
    const list = [
      fact('open', 'hero', 'Sleep', 80, 40),
      fact('landed', 'hero', 'Sleep', 60, 20),
      fact('caught2', 'hero', 'Sleep', 70, 5),
    ];
    for (const inOrder of [list, [...list].reverse()]) {
      const [{ list: told }] = compare(facts(inOrder), ladder())!.worked;
      expect(told.map((c) => c.fact.kind)).toEqual(['caught2']);
    }
  });

  const told = (list: Fact[]) =>
    compare(facts(list), ladder())!.worked.map((c) => [
      c.node,
      c.list.map((contrast) => `${contrast.fact.kind} ${contrast.fact.b}`),
    ]);

  it('shows a hero’s opening only where it worked more often in the better fights', () => {
    const list = [
      // Further apart than the two after them, and they take none of the two places.
      ...opening('hero', 'Fireball', 5, 95),
      ...opening('hero', 'Web', 10, 90),
      ...opening('hero', 'Sleep', 60, 20),
      ...opening('hero', 'Dash', 50, 20),
    ];
    expect(told(list)).toEqual([['hero', ['landed Sleep', 'landed Dash']]]);
    expect(told(opening('hero-2', 'Fireball', 51, 99))).toEqual([]);
    expect(compare(facts(opening('hero-2', 'Fireball', 51, 99)), ladder())!.backwards).toBe(true);
    expect(compare(facts(opening('hero-2', 'Fireball', 99, 51)), ladder())!.backwards).toBe(false);
  });

  it('shows a monster’s opening only where it worked more often in the worse fights', () => {
    const list = [...opening('wyvern', 'Roar', 51, 21), ...opening('troll', 'Rend', 21, 52)];
    expect(told(list)).toEqual([['troll', ['landed Rend']]]);
    expect(compare(facts(list), ladder())!.backwards).toBe(true);
  });

  it.each([
    ['hero', [60, 20], [5, 70]],
    ['wyvern', [20, 60], [70, 5]],
  ])(
    'lets what took hold stand in where what caught two runs against its side: %s',
    (node, [better, worse], [twoBetter, twoWorse]) => {
      const list = [
        ...opening(node, 'Sleep', better, worse),
        fact('caught2', node, 'Sleep', twoBetter, twoWorse),
      ];
      expect(told(list)).toEqual([[node, ['landed Sleep']]]);
    },
  );

  // Ten numbers of each sample, added up from the three raw answers outside the page.
  it('finds in the close fight what its numbers say', () => {
    const story = sample(CLOSE_STEPS);
    const found = compare(story.facts!, story.ladder)!;
    const line = (c: (typeof found.first.better)[number]) => [c.better.n, c.worse.n];
    expect([found.cut, found.better, found.worse]).toEqual([3, 273, 227]);
    expect(found.first.better.map((c) => c.fact.a)).toEqual(['hero', 'hero-3', 'hero-4']);
    expect(line(found.first.better[0])).toEqual([212, 68]);
    // Two or more caught: 115 of the 240 won fights with that opening, 30 of the 128 lost ones.
    expect(found.worked.map((c) => c.node)).toEqual(['hero-3']);
    const [pattern] = found.worked[0].list;
    expect([pattern.fact.kind, pattern.fact.b]).toEqual(['caught2', 'Hypnotic Pattern']);
    expect([pattern.better, pattern.worse]).toEqual([
      { n: 115, of: 240 },
      { n: 30, of: 128 },
    ]);
  });

  it('finds in the big fight what its numbers say', () => {
    const story = sample(BIG_STEPS);
    const found = compare(story.facts!, story.ladder)!;
    expect([found.cut, found.better, found.worse]).toEqual([1, 387, 113]);
    const first = found.first.better.map((c) => [c.fact.a, c.better.n, c.worse.n]);
    expect(first).toContainEqual(['hero-2', 187, 19]);
    expect(first).toContainEqual(['hero-4', 173, 20]);
    // Of the openings far apart by who chose them, none had 30 lost fights to count in.
    expect(found.worked).toEqual([]);
  });

  it('compares nothing where the fight is lost 471 times in 500', () => {
    const story = sample(LOST_STEPS);
    expect(compare(story.facts!, story.ladder)).toBeNull();
  });
});
