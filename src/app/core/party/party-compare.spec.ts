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
const facts = (list: Fact[], better = 100, worse = 100): Facts => ({
  list,
  full: false,
  firstTurn: Object.fromEntries(list.map((f) => [f.a, [better, 0, 0, 0, worse, 0]])),
});
const ladder = (better = 100, worse = 100) => [better, 0, 0, 0, worse, 0];
const kept = (list: Fact[], better = 100, worse = 100) =>
  contrasts(facts(list, better, worse), ladder(better, worse), 3).map(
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
    const one = [fact('open', 'hero', 'Javelin', 29, 0)];
    expect(kept(one, 29, 100)).toEqual([]);
    expect(kept(one, 30, 100)).toEqual(['open hero Javelin']);
    expect(kept([fact('open', 'hero', 'Javelin', 100, 0)], 100, 29)).toEqual([]);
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

  it('counts an opening of the fights the creature could act in, and what it did of those', () => {
    const counted: Facts = {
      list: [fact('open', 'hero', 'Javelin', 40, 40), fact('landed', 'hero', 'Javelin', 40, 10)],
      full: false,
      firstTurn: { hero: [50, 0, 0, 0, 80, 0] },
    };
    const found = contrasts(counted, ladder(), 3);
    expect(found.map((c) => [c.fact.kind, c.better, c.worse])).toEqual([
      ['landed', { n: 40, of: 40 }, { n: 10, of: 40 }],
      ['open', { n: 40, of: 50 }, { n: 40, of: 80 }],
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

  it('shows at most four creatures and two openings of each', () => {
    const list = [1, 2, 3, 4, 5].flatMap((hero) => [
      fact('open', `hero-${hero}`, 'Fireball', 60 + hero, 20),
      fact('open', `hero-${hero}`, 'Sleep', 35, 5),
      fact('open', `hero-${hero}`, 'Dash', 30, 5),
    ]);
    const { openings } = compare(facts(list), ladder())!;
    expect(openings.map((c) => c.node)).toEqual(['hero-5', 'hero-4', 'hero-3', 'hero-2']);
    expect(openings[0].list.map((o) => o.deed)).toEqual(['Fireball', 'Sleep']);
  });

  const openingsOf = (list: Fact[], better = 100, worse = 100) =>
    compare(facts(list, better, worse), ladder(better, worse))!.openings.flatMap((c) =>
      c.list.map((o) => `${c.node} ${o.deed}${o.open ? '' : ' (outcome only)'}`),
    );

  it('tells one of two openings that are each other’s complement, the more common', () => {
    const pair = (better: number, worse: number) => [
      fact('open', 'hero', 'Bolt', 70, 30),
      fact('open', 'hero', 'Flame', better, worse),
    ];
    expect(openingsOf(pair(30, 70))).toEqual(['hero Bolt']);
    // One fight in twenty with neither is still the same thing said twice.
    expect(openingsOf(pair(25, 65))).toEqual(['hero Bolt']);
    expect(openingsOf(pair(24, 64))).toHaveLength(2);
    // Both groups must be filled so.
    expect(openingsOf(pair(30, 50))).toHaveLength(2);
    // Of two as common as each other the choice is by name, so that it does not move.
    const even = [fact('open', 'hero', 'Flame', 30, 70), fact('open', 'hero', 'Bolt', 70, 30)];
    expect(openingsOf(even)).toEqual(['hero Bolt']);
  });

  it('does not say again as an opening what is said of who acted first', () => {
    const before = fact('before', 'hero', 'ogre', 80, 30);
    expect(openingsOf([before, fact('open', 'hero', 'Bolt', 80, 30)])).toEqual([]);
    expect(openingsOf([before, fact('open', 'hero', 'Bolt', 20, 70)])).toEqual([]);
    expect(openingsOf([before, fact('open', 'hero', 'Bolt', 79, 30)])).toEqual(['hero Bolt']);
    // What the opening did is another thing, and stays.
    const landed = fact('landed', 'hero', 'Bolt', 60, 5);
    expect(openingsOf([before, fact('open', 'hero', 'Bolt', 80, 30), landed])).toEqual([
      'hero Bolt (outcome only)',
    ]);
  });

  it('puts what an opening did under it, the one of the two that differs more', () => {
    const list = [
      fact('open', 'hero', 'Sleep', 80, 40),
      fact('landed', 'hero', 'Sleep', 60, 20),
      fact('caught2', 'hero', 'Sleep', 70, 5),
    ];
    const [{ list: openings }] = compare(facts(list), ladder())!.openings;
    expect(openings).toHaveLength(1);
    expect(openings[0].open!.fact.kind).toBe('open');
    expect(openings[0].outcome!.fact.kind).toBe('caught2');
  });

  // Ten numbers of each sample, added up from the three raw answers outside the page.
  it('finds in the close fight what its numbers say', () => {
    const story = sample(CLOSE_STEPS);
    const found = compare(story.facts!, story.ladder)!;
    const line = (c: (typeof found.first.better)[number]) => [c.better.n, c.worse.n];
    expect([found.cut, found.better, found.worse]).toEqual([3, 273, 227]);
    expect(found.first.better.map((c) => c.fact.a)).toEqual(['hero', 'hero-3', 'hero-4']);
    expect(line(found.first.better[0])).toEqual([212, 68]);
    const opening = (node: string) => found.openings.find((c) => c.node === node)!.list[0];
    expect(line(opening('young-black-dragon').open!)).toEqual([213, 72]);
    expect(line(opening('hero').open!)).toEqual([74, 165]);
    expect(line(opening('hero-3').open!)).toEqual([240, 128]);
  });

  it('finds in the big fight what its numbers say', () => {
    const story = sample(BIG_STEPS);
    const found = compare(story.facts!, story.ladder)!;
    expect([found.cut, found.better, found.worse]).toEqual([1, 387, 113]);
    const first = found.first.better.map((c) => [c.fact.a, c.better.n, c.worse.n]);
    expect(first).toContainEqual(['hero-2', 187, 19]);
    expect(first).toContainEqual(['hero-4', 173, 20]);
    const opened = found.openings
      .flatMap((c) => c.list)
      .flatMap((o) => (o.open ? [[o.deed, o.open.better.n, o.open.worse.n]] : []));
    expect(opened).toContainEqual(['Hypnotic Pattern', 234, 21]);
    expect(opened).toContainEqual(['Vicious Mockery', 113, 70]);
  });

  it('compares nothing where the fight is lost 471 times in 500', () => {
    const story = sample(LOST_STEPS);
    expect(compare(story.facts!, story.ladder)).toBeNull();
  });
});
