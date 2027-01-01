import { describe, expect, it } from 'vitest';
import { readAnswer } from './party-result';
import { mergeResults } from './party-steps';
import { BIG_500, CLOSE_500, CLOSE_STEPS } from './party-flows.fixture';
import { Flows, Story, StoryNode, mergeStories, readStory } from './party-story';
import { CLOSE_150, CLOSE_300, CLOSE_50 } from './party-story.fixture';

const read = (raw: unknown, runs = 50, wins = 30) => readStory(raw, runs, wins);
/** A copy of the first step's story, changed. */
const changed = (change: (story: typeof CLOSE_50) => void) => {
  const story = structuredClone(CLOSE_50);
  change(story);
  return read(story);
};

const answer = (runs: number, story?: unknown, wins = 30) =>
  readAnswer({ runs, winRate: { point: wins / runs }, members: [{ side: 'party' }], story })!;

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

  it('takes a hero who went down in every fight', () => {
    expect(changed((s) => (s.nodes['hero']['wentDownFights'] = 50))).not.toBeNull();
  });

  // Each case breaks one thing only: the sums and the wins around it stay right.
  it.each([
    ['a ladder that does not add up to the fights', (s) => (s.ladder[4] += 1)],
    [
      'a ladder whose won rows are not the wins',
      (s) => (s.ladder = [s.ladder[0], s.ladder[1], s.ladder[2] - 1, 0, s.ladder[4] + 1, 0]),
    ],
    ['the wins of an answer that are not the ladder’s', (s) => (s.ladder = [29, 0, 0, 0, 21, 0])],
    [
      'fights that are not whole',
      (s) => (s.ladder = [s.ladder[0] + 0.5, s.ladder[1] - 0.5, 5, 0, 20, 0]),
    ],
    ['a sum of rounds that is not whole', (s) => (s.rounds.sum += 0.5)],
    ['a count of a node that is not whole', (s) => (s.nodes['hero']['helped'] += 0.5)],
    ['turns that are not the sum of their kinds', (s) => (s.nodes['wyvern']['came'] += 1)],
    [
      'a hero down in more fights than were fought',
      (s) => (s.nodes['hero']['wentDownFights'] = 51),
    ],
    ['a ladder of five steps', (s) => (s.ladder = [30, 0, 0, 0, 20])],
    ['a count that is not a number', (s) => (s.ladder[3] = '0' as unknown as number)],
    ['a negative count', (s) => (s.nodes['wyvern']['helped'] = -1)],
    [
      'a negative rung that still adds up',
      (s) => (s.ladder = [s.ladder[0], s.ladder[1], s.ladder[2], -1, s.ladder[4] + 1, 0]),
    ],
    ['a missing count of a node', (s) => delete s.nodes['hero']['helped']],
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
  const first = read(CLOSE_50)!;
  const second = read(CLOSE_150, 150, 79)!;
  const third = read(CLOSE_300, 300, 164)!;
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

  it.each([
    ['one more', (nodes) => (nodes['ogre'] = nodes['wyvern'])],
    ['one fewer', (nodes) => delete nodes['wyvern']],
    [
      'another in the place of one',
      (nodes) => {
        nodes['ogre'] = nodes['wyvern'];
        delete nodes['wyvern'];
      },
    ],
  ] as [string, (nodes: Story['nodes']) => unknown][])(
    'is none when one of the two counts %s',
    (_, change) => {
      const other = structuredClone(second);
      change(other.nodes);
      expect(mergeStories(first, other)).toBeNull();
      expect(mergeStories(other, first)).toBeNull();
    },
  );

  it('is none when one of the two came without', () => {
    expect(mergeStories(first, null)).toBeNull();
    expect(mergeStories(null, first)).toBeNull();
  });

  it('does not change what it adds up', () => {
    mergeStories(first, second);
    expect(first).toEqual(CLOSE_50);
  });

  it('goes with the results of the steps', () => {
    const merged = mergeResults(answer(50, CLOSE_50), answer(150, CLOSE_150, 79));
    expect(merged.story).toEqual(mergeStories(first, second));
    expect(mergeResults(answer(50, CLOSE_50), answer(150)).story).toBeNull();
    expect(mergeResults(answer(50), answer(150, CLOSE_150, 79)).story).toBeNull();
  });
});

/** The story as the simulator sends it with who did what to whom. */
type Sent = Omit<Story, 'flows' | 'nodes'> &
  Pick<Flows, 'links' | 'deeds'> & {
    nodes: Record<string, StoryNode & { hpLost: number }>;
    hp: Flows['hp'] & { hpMax: Flows['hpMax'] };
  };

const sent = (change: (story: Sent) => void = () => undefined) => {
  const story = structuredClone(CLOSE_500) as unknown as Sent;
  change(story);
  return story;
};
const readClose = (story: Sent) => read(story, 500, 273)!;
const noDeed = { uses: 1, damage: 0 };
const noLink = { damage: 0, toZero: 0, kills: 0, healing: 0, raised: 0, turnsTaken: 0 };

describe('readStory, who did what to whom', () => {
  it.each([
    ['a close fight', CLOSE_500, 273],
    ['a big one', BIG_500, 474],
  ])('reads all of %s', (_, raw, wins) => {
    const flows = read(raw, 500, wins)!.flows!;
    expect(flows.links).toEqual(raw.links);
    expect(flows.deeds).toEqual(raw.deeds);
    const { hpMax, ...groups } = raw.hp as Sent['hp'];
    expect(flows.hp).toEqual(groups);
    expect(flows.hpMax).toEqual(hpMax);
    expect(flows.hpLost['hero']).toBe((raw.nodes as Sent['nodes'])['hero'].hpLost);
  });

  it('leaves out what it does not read', () => {
    const story = sent((s) => {
      Object.assign(s.links[0], { buffs: 3 });
      // The simulator says of each deed whether it is a big one; nothing here shows that.
      Object.assign(s.deeds[0], { big: true });
      Object.assign(s.hp.won, { up: [1] });
    });
    expect(readClose(story).flows).toEqual(readClose(sent()).flows);
  });

  it('takes fights that came to no end, and both rows of the lost ones', () => {
    const story = sent((s) => {
      s.ladder = [175, 68, 30, 1, 200, 26];
      s.hp.lost = { fights: 226, party: [1], monsters: [1] };
      s.hp.undecided = { fights: 1, party: [152], monsters: [254] };
    });
    expect(readClose(story).flows!.hp.undecided.fights).toBe(1);
  });

  // Each case breaks one thing only. The rest of the story still stands.
  it.each([
    ['no links', (s) => delete (s as Partial<Sent>).links],
    ['no deeds', (s) => delete (s as Partial<Sent>).deeds],
    ['no Hit Points round by round', (s) => delete (s as Partial<Sent>).hp],
    ['no most Hit Points', (s) => delete (s.hp as Partial<Sent['hp']>).hpMax],
    [
      'a side with no Hit Points at all',
      (s) => {
        s.hp.hpMax.party = 0;
        for (const group of [s.hp.won, s.hp.lost, s.hp.undecided]) {
          group.party = group.party.map(() => 0);
        }
      },
    ],
    [
      'a node without the Hit Points it lost',
      (s) => delete (s.nodes['hero'] as { hpLost?: number }).hpLost,
    ],
    ['a link without a count', (s) => delete (s.links[0] as Partial<Sent['links'][number]>).kills],
    ['a link count that is not whole', (s) => (s.links[0].kills += 0.5)],
    ['a link from somebody unknown', (s) => s.links.push({ ...noLink, from: 'ogre', to: 'hero' })],
    ['a link to somebody unknown', (s) => s.links.push({ ...noLink, from: 'hero', to: 'ogre' })],
    ['a deed by somebody unknown', (s) => s.deeds.push({ ...noDeed, by: 'ogre', name: 'Club' })],
    ['a deed without a name', (s) => s.deeds.push({ ...noDeed, by: 'hero', name: '' })],
    ['damage into a node that is not what it lost', (s) => (s.nodes['hero'].hpLost += 1)],
    ['deeds that are not the damage of their links', (s) => (s.deeds[0].damage += 1)],
    [
      'more turns taken than were lost',
      (s) => (s.links[0].turnsTaken = s.nodes[s.links[0].to].lost + 1),
    ],
    ['rounds of other fights than the ladder', (s) => (s.hp.won.fights += 1)],
    ['fights with no rounds', (s) => (s.hp.won = { fights: 273, party: [], monsters: [] })],
    ['sides of different lengths', (s) => s.hp.won.party.pop()],
    ['more Hit Points left than there were', (s) => (s.hp.lost.monsters[0] += 1)],
    ['Hit Points that are not whole', (s) => (s.hp.won.party[1] -= 0.5)],
    [
      'more than twelve rounds',
      (s) => {
        const round = () => Array.from({ length: 14 }, () => 0);
        s.hp.won = { fights: 273, party: round(), monsters: round() };
      },
    ],
  ] as [string, (story: Sent) => unknown][])('has no flows with %s', (_, change) => {
    const story = readClose(sent(change));
    expect(story).not.toBeNull();
    expect(story).not.toHaveProperty('flows');
  });
});

describe('mergeStories, who did what to whom', () => {
  const close = readClose(sent());

  it('adds link by link and deed by deed', () => {
    const twice = mergeStories(close, close)!.flows!;
    const flows = close.flows!;
    expect(twice.links).toHaveLength(flows.links.length);
    expect(twice.links[0]).toEqual({
      ...flows.links[0],
      damage: flows.links[0].damage * 2,
      toZero: flows.links[0].toZero * 2,
      kills: flows.links[0].kills * 2,
      healing: flows.links[0].healing * 2,
      raised: flows.links[0].raised * 2,
      turnsTaken: flows.links[0].turnsTaken * 2,
    });
    const deed = flows.deeds[0];
    expect(twice.deeds[0]).toEqual({ ...deed, uses: deed.uses * 2, damage: deed.damage * 2 });
    expect(twice.hpLost['hero']).toBe(flows.hpLost['hero'] * 2);
    expect(twice.hpMax).toEqual(flows.hpMax);
    expect(twice.hp.won.fights).toBe(flows.hp.won.fights * 2);
  });

  it('makes of the three steps of a play what their sum is', () => {
    const [five, fifteen, three] = [CLOSE_50, CLOSE_150, CLOSE_300].map((part, i) => {
      const step = { ...part, ...CLOSE_STEPS[i](part.nodes) };
      const wins = step.ladder.slice(0, 3).reduce((total, fights) => total + fights, 0);
      return read(step, [50, 150, 300][i], wins)!;
    });
    const merged = mergeStories(mergeStories(five, fifteen), three)!;
    const whole = read(CLOSE_500, 500, 273)!;
    // The order of the rows is that of the step that counted them first.
    const inOrder = (list: object[]) =>
      list.map((row) => JSON.stringify(row)).sort((a, b) => a.localeCompare(b));
    const { links, deeds, ...rest } = merged.flows!;
    expect(inOrder(links)).toEqual(inOrder(whole.flows!.links));
    expect(inOrder(deeds)).toEqual(inOrder(whole.flows!.deeds));
    expect({ ...merged, flows: rest }).toEqual({
      ...whole,
      flows: { hp: whole.flows!.hp, hpMax: whole.flows!.hpMax, hpLost: whole.flows!.hpLost },
    });
  });

  it('keeps what only one step saw, apart by both of its names', () => {
    const [a, b] = [structuredClone(close), structuredClone(close)];
    a.flows!.links = [{ ...noLink, from: 'hero', to: 'wyvern', damage: 1 }];
    b.flows!.links = [{ ...noLink, from: 'wyvern', to: 'hero', damage: 2 }];
    a.flows!.deeds = [{ ...noDeed, by: 'hero', name: 'Bow' }];
    b.flows!.deeds = [{ ...noDeed, by: 'hero', name: 'Sword' }];
    const merged = mergeStories(a, b)!.flows!;
    expect(merged.links.map((link) => link.damage)).toEqual([1, 2]);
    expect(merged.deeds.map((deed) => deed.name)).toEqual(['Bow', 'Sword']);
  });

  it('goes on with the last value of the shorter course', () => {
    const [a, b] = [structuredClone(close), structuredClone(close)];
    a.flows!.hp.won = { fights: 1, party: [10, 4], monsters: [20, 0] };
    b.flows!.hp.won = { fights: 2, party: [20, 18, 6], monsters: [40, 9, 1] };
    a.flows!.hp.lost = { fights: 0, party: [], monsters: [] };
    b.flows!.hp.lost = { fights: 1, party: [5, 0], monsters: [9, 2] };
    const hp = mergeStories(a, b)!.flows!.hp;
    expect(hp.won).toEqual({ fights: 3, party: [30, 22, 10], monsters: [60, 9, 1] });
    expect(mergeStories(b, a)!.flows!.hp.won).toEqual(hp.won);
    expect(hp.lost).toEqual(b.flows!.hp.lost);
    expect(hp.undecided).toEqual({ fights: 0, party: [], monsters: [] });
  });

  it.each([
    ['one step came without them', (other: Story) => delete other.flows],
    ['the party’s most is another', (other: Story) => (other.flows!.hpMax.party += 1)],
    ['the monsters’ most is another', (other: Story) => (other.flows!.hpMax.monsters += 1)],
  ])('has no flows when %s, and the rest still', (_, change) => {
    const other = structuredClone(close);
    change(other);
    for (const merged of [mergeStories(close, other), mergeStories(other, close)]) {
      expect(merged!.ladder[0]).toBe(350);
      expect(merged).not.toHaveProperty('flows');
    }
  });
});

describe('the fights the answer names', () => {
  /** A story of 50 fights with the fights named: step, seed, run, rounds. */
  const named = (story: typeof CLOSE_50, ...list: number[][]) => ({
    ...story,
    examples: list.map(([step, seed, run, rounds]) => ({ step, seed, run, rounds })),
  });
  const usual = [0, 1, 7, 5];
  const lost = [4, 1, 49, 6];
  const one = (story: unknown, runs = 50, wins = 30) => readStory(story, runs, wins)!.examples;

  it('numbers each among the fights of its answer, with the fights of its ending', () => {
    const { ladder } = CLOSE_50;
    expect(one(named(CLOSE_50, usual, lost))).toEqual([
      { step: 0, seed: 1, run: 7, rounds: 5, number: 8, fights: ladder[0] },
      { step: 4, seed: 1, run: 49, rounds: 6, number: 50, fights: ladder[4] },
    ]);
  });

  it.each([
    ['an ending that no fight had', [3, 1, 2, 5]],
    ['a row the ladder has not', [6, 1, 2, 5]],
    ['a fight beyond those counted', [0, 1, 50, 5]],
    ['more rounds than the longest fight', [0, 1, 7, CLOSE_50.rounds.max + 1]],
    ['fewer rounds than the shortest', [0, 1, 7, CLOSE_50.rounds.min - 1]],
    ['a run that is not whole', [0, 1, 7.5, 5]],
    ['a seed that is not a count', [0, -1, 7, 5]],
    ['one ending named twice', [4, 1, 3, 5]],
  ])('names none, and keeps the rest of the story, with %s', (_, wrong) => {
    const story = read(named(CLOSE_50, lost, wrong))!;
    expect(story).not.toHaveProperty('examples');
    expect(story.ladder).toEqual(CLOSE_50.ladder);
  });

  it('names none where the answer names none', () => {
    expect(read(CLOSE_50)).not.toHaveProperty('examples');
    expect(read({ ...CLOSE_50, examples: [] })).not.toHaveProperty('examples');
  });

  it('takes of each ending the fight of the answer with most of it, numbered after the earlier', () => {
    const first = read(named(CLOSE_50, usual, lost))!;
    const later = named(CLOSE_150 as unknown as typeof CLOSE_50, [0, 2, 11, 6], [1, 2, 0, 7]);
    const second = read(later, 150, 79)!;
    const merged = mergeStories(first, second)!.examples!;
    expect(merged.map(({ step, seed, number, fights }) => [step, seed, number, fights])).toEqual([
      // The second answer had more of the first ending: its fight, after the 50 before.
      [0, 2, 62, second.ladder[0]],
      // Only the second names one here, and only the first one for the lost.
      [1, 2, 51, second.ladder[1]],
      [4, 1, 50, first.ladder[4]],
    ]);
  });

  it('keeps the earlier of two answers with as many fights of an ending', () => {
    const first = read(named(CLOSE_50, usual))!;
    const merged = mergeStories(first, read(named(CLOSE_50, [0, 2, 1, 6]))!)!;
    expect(merged.examples).toEqual(first.examples);
  });

  it('keeps those of the one answer that names any, and names none where none does', () => {
    const plain = read(CLOSE_50)!;
    const first = read(named(CLOSE_50, usual))!;
    expect(mergeStories(first, plain)!.examples).toEqual(first.examples);
    expect(mergeStories(plain, first)!.examples![0].number).toBe(58);
    expect(mergeStories(plain, plain)).not.toHaveProperty('examples');
  });
});
