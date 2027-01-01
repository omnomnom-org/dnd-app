import { describe, expect, it } from 'vitest';

import { Counted, ToldFight, readFights } from './party-fights';
import { BOTH_FELL, FIGHT_62, exampleFor, toldFight } from './party-fights.fixture';

const COUNTED: Counted = {
  heroes: ['hero', 'hero-2', 'hero-3', 'hero-4'],
  enemies: [
    { monsterSlug: 'young-black-dragon', count: 1 },
    { monsterSlug: 'wyvern', count: 1 },
  ],
  rules: 7,
};

const fight = () => toldFight(FIGHT_62, 3, 62, 0);
const EXAMPLE = exampleFor(fight());

type Told = ReturnType<typeof toldFight>;
// The parts of the answer that a test changes, loosely typed on purpose.
type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const answer = (told: unknown[] = [fight()], rulesVersion: unknown = 7) => ({
  engine: { name: 'sim', rulesVersion },
  storyFights: told,
});

function broken(change: (told: Loose) => void) {
  const told: Loose = fight();
  change(told);
  return readFights(answer([told]), [EXAMPLE], COUNTED);
}

describe('reading the fights told round by round', () => {
  it('reads a fight that is the one counted', () => {
    const [read] = readFights(answer(), [EXAMPLE], COUNTED) as Exclude<
      ReturnType<typeof readFights>,
      string
    >;

    expect(read.example).toBe(EXAMPLE);
    expect(read.creatures.map((creature) => creature.id)).toEqual(fight().order);
    expect(read.creatures.at(-1)).toEqual({
      id: 'enemy-0',
      name: 'Young Black Dragon',
      node: 'young-black-dragon',
      side: 'enemy',
      maxHp: 127,
    });
    expect(read.rounds).toHaveLength(6);
    expect(read.rounds[0].turns.at(-1)).toEqual({
      id: 'enemy-0',
      kind: 'lost',
      lostTo: { by: 'hero-3', with: 'Hypnotic Pattern' },
      died: false,
      deeds: [],
    });
    expect(read.rounds[2].turns.at(-1)!.deeds[0].hits).toEqual([
      {
        on: 'hero',
        taken: 27,
        failedSaves: 0,
        toZero: false,
        kill: false,
        missed: false,
        saved: true,
      },
    ]);
    expect(read.rounds[5].hp['hero']).toBe(7);
    expect(read.rounds[5].state['enemy-0']).toBe('dead');
  });

  it('reads healing, conditions, a death and failed death saves', () => {
    const told: Loose = fight();
    told['rounds'][0].turns[0].died = true;
    told['rounds'][0].turns[0].deeds[0].hits[0].failedSaves = 2;
    const read = readFights(answer([told]), [EXAMPLE], COUNTED) as Loose[];

    expect(read[0]['rounds'][0].turns[0].died).toBe(true);
    expect(read[0]['rounds'][0].turns[0].deeds[0].hits[0].failedSaves).toBe(2);
    expect(read[0]['rounds'][5].turns[0].deeds[0].healed).toEqual([
      { on: 'hero', amount: 7, raised: true },
    ]);
    expect(read[0]['rounds'][0].turns[4].deeds[0].conditions[1]).toEqual({
      on: 'enemy-0',
      what: 'incapacitated',
    });
  });

  it('says that a simulator which does not know the question tells nothing', () => {
    for (const body of [{}, null, 'x', { engine: { rulesVersion: 7 }, story: {} }]) {
      expect(readFights(body, [EXAMPLE], COUNTED)).toBe('absent');
    }
  });

  it('shows nothing once the rules have moved on', () => {
    for (const version of [8, undefined, '7']) {
      expect(readFights(answer([fight()], version ?? null), [EXAMPLE], COUNTED)).toBe('changed');
    }
    expect(readFights(answer(), [EXAMPLE], { ...COUNTED, rules: null })).toBe('changed');
  });

  it('leaves out a fight that is not the one counted, and keeps the others', () => {
    const second: Told = { ...fight(), run: 5 };
    const picks = [EXAMPLE, exampleFor(second)];
    const shown = (told: unknown[]) =>
      (readFights(answer(told), picks, COUNTED) as ToldFight[]).map((one) => one.example.run);

    expect(shown([fight(), second])).toEqual([62, 5]);
    expect(shown([fight(), { ...second, roundCount: 7 }])).toEqual([62]);
    expect(shown([{ ...fight(), run: 61 }, second])).toEqual([5]);
    expect(shown([fight()])).toEqual([62]);
    expect(shown([])).toEqual([]);
  });

  it('refuses an order of turns that names one twice and leaves one out', () => {
    // Two of one kind, the second without a turn: only the order itself can tell.
    const two = `
hero     Brakka  hero    44
enemy-0  Wyvern  wyvern  127
enemy-1  Wyvern  wyvern  127
R1
hero other`;
    const counted = { heroes: ['hero'], enemies: [{ monsterSlug: 'wyvern', count: 2 }], rules: 7 };
    const told: Told = toldFight(two, 3, 1, 0);
    expect(readFights(answer([told]), [exampleFor(told)], counted)).toHaveLength(1);

    told.order[2] = 'enemy-0';
    expect(readFights(answer([told]), [exampleFor(told)], counted)).toEqual([]);
  });

  it.each<[string, (told: Loose) => void]>([
    ['another seed', (told) => (told['seed'] = 2)],
    ['another run', (told) => (told['run'] = 61)],
    ['another ending', (told) => (told['ending'] = 1)],
    ['another winner', (told) => (told['winner'] = 'enemy')],
    ['a count of rounds that is not theirs', (told) => (told['roundCount'] = 5)],
    ['fewer rounds than counted', (told) => (told['rounds'].pop(), (told['roundCount'] = 5))],
    ['rounds out of order', (told) => (told['rounds'][1].round = 3)],
    ['a creature nobody asked for', (told) => (told['creatures']['hero-3'].node = 'hero-9')],
    ['another monster', (told) => (told['creatures']['enemy-1'].node = 'ogre')],
    ['a creature on the other side', (told) => (told['creatures']['enemy-1'].side = 'party')],
    ['a side there is not', (told) => (told['creatures']['hero'].side = 'none')],
    ['a creature with no name', (told) => (told['creatures']['hero'].name = '')],
    ['a creature with no Hit Points', (told) => (told['maxHp']['hero'] = 0)],
    ['an order that leaves one out', (told) => told['order'].pop()],
    ['an order that names one twice', (told) => (told['order'][0] = 'hero')],
    ['an order that names a stranger', (told) => (told['order'][0] = 'enemy-9')],
    ['a turn of nobody', (told) => (told['rounds'][0].turns[0].id = 'enemy-9')],
    ['a turn of no known kind', (told) => (told['rounds'][0].turns[0].kind = 'fled')],
    ['a death that is no yes or no', (told) => (told['rounds'][0].turns[0].died = 1)],
    ['no deeds', (told) => delete told['rounds'][0].turns[0].deeds],
    ['a deed by nobody', (told) => (told['rounds'][0].turns[0].deeds[0].by = 'x')],
    ['a deed with no name', (told) => (told['rounds'][0].turns[0].deeds[0].name = '')],
    ['a deed neither used nor not', (told) => delete told['rounds'][0].turns[0].deeds[0].used],
    ['a hit on nobody', (told) => (told['rounds'][0].turns[0].deeds[0].hits[0].on = 'x')],
    [
      'a hit of less than nothing',
      (told) => (told['rounds'][0].turns[0].deeds[0].hits[0].taken = -1),
    ],
    ['a hit without kill', (told) => delete told['rounds'][0].turns[0].deeds[0].hits[0].kill],
    ['a miss in words', (told) => (told['rounds'][0].turns[0].deeds[0].hits[0].missed = 'no')],
    ['healing of nobody', (told) => (told['rounds'][5].turns[0].deeds[0].healed[0].on = 'x')],
    [
      'a condition without a name',
      (told) => (told['rounds'][0].turns[4].deeds[0].conditions[0].what = ''),
    ],
    ['a turn lost to nobody', (told) => (told['rounds'][0].turns[5].lostTo.by = 'x')],
    ['Hit Points that miss somebody', (told) => delete told['rounds'][0].hpAtEnd['hero']],
    ['a state there is not', (told) => (told['rounds'][0].stateAtEnd['hero'] = 'fled')],
  ])('shows no fight with %s', (_, change) => {
    expect(broken(change)).toEqual([]);
  });

  it('holds an undecided fight and a lost one to their winners', () => {
    for (const [ending, winner] of [
      [3, null],
      [5, 'enemy'],
    ] as const) {
      const told: Told = { ...fight(), ending, winner };
      expect(readFights(answer([told]), [exampleFor(told)], COUNTED)).toHaveLength(1);
      const other = { ...told, winner: 'party' };
      expect(readFights(answer([other]), [exampleFor(told)], COUNTED)).toEqual([]);
    }
  });

  it('shows a lost fight that nobody won, both sides having fallen at once', () => {
    const counted = {
      heroes: ['hero'],
      enemies: [{ monsterSlug: 'dust-mephit', count: 1 }],
      rules: 7,
    };
    for (const ending of [4, 5]) {
      const told: Told = { ...toldFight(BOTH_FELL, 3, 4, ending), winner: null };
      const [read] = readFights(answer([told]), [exampleFor(told)], counted) as ToldFight[];

      expect(read.rounds.at(-1)!.state).toEqual({ hero: 'down', 'enemy-0': 'dead' });
    }
    const won: Told = { ...toldFight(BOTH_FELL, 3, 4, 2), winner: null };
    expect(readFights(answer([won]), [exampleFor(won)], counted)).toEqual([]);
  });
});
