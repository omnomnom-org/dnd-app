import { describe, expect, it } from 'vitest';
import { Fact, Facts } from '../core/party/party-story';
import { CompareView, compareView } from './compare-words';
import { cardsOf } from './story-say';
import { Told } from './story-words';

const hero = (name: string, className = 'Rogue') => ({
  name,
  className,
  level: 3,
  standing: 1,
  alive: 1,
});
const foe = (slug: string, name: string, count: number) => ({
  slug,
  name,
  count,
  node: { fallen: 0, ofKind: [] } as never,
});
const told = {
  runs: 500,
  monsters: [foe('ogre', 'Ogre', 4), foe('wyvern', 'Wyvern', 1), foe('worg', 'Worg', 2)],
} as unknown as Told;
const cards = cardsOf(told, [hero('Bo'), hero('', 'Wizard'), hero('Bo', 'Cleric')]);

const fact = (kind: Fact['kind'], a: string, b: string, better: number, worse: number): Fact => ({
  kind,
  a,
  b,
  n: [better, 0, 0, 0, worse, 0],
});
const facts = (list: Fact[]): Facts => ({ list, full: false });
/** An opening taken in every fight, and in how many of the won and the lost ones it worked. */
const opening = (a: string, b: string, better: number, worse: number) => [
  fact('open', a, b, 400, 100),
  fact('landed', a, b, better, worse),
];
const ladder = [400, 0, 0, 0, 100, 0];
const view = (list: Fact[]) => compareView(facts(list), ladder, cards, true);
const said = ({ lists }: CompareView) => [
  ...lists!.first.flatMap((side) => side.lines.map((line) => line.said)),
  ...lists!.worked.flatMap((creature) => creature.lines.map((line) => line.said)),
];

describe('the better fights set against the worse, in words', () => {
  it.each([
    [
      [400, 0, 0, 0, 100, 0],
      'Fights won',
      'Fights lost',
      'The 400 fights the party won, set against the 100 fights it lost.',
    ],
    [
      [400, 0, 0, 40, 60, 0],
      'Fights won',
      'Fights not won',
      'The 400 fights the party won, set against the 100 fights it did not win.',
    ],
    [
      [400, 90, 10, 0, 0, 0],
      'All standing',
      'Other fights',
      'The 400 fights the party won with everybody still standing, set against the other 100 fights.',
    ],
    [
      [50, 350, 80, 0, 20, 0],
      'Won, nobody killed',
      'Other fights',
      'The 400 fights the party won with nobody killed, set against the other 100 fights.',
    ],
    [
      [0, 0, 0, 400, 100, 0],
      'Not lost',
      'Fights lost',
      'The 400 fights the party did not lose, set against the 100 it lost.',
    ],
    [
      [0, 0, 0, 0, 400, 100],
      'Somebody alive',
      'All killed',
      'The 400 fights that left somebody alive, set against the 100 that killed everybody.',
    ],
  ])('names the two groups of the ladder %j', (steps, better, worse, lead) => {
    // The same fact in the group before the cut and after it, whatever the cut.
    const cut = steps.findIndex((_, i) => steps.slice(0, i).reduce((a, b) => a + b, 0) === 400);
    const n = steps.map((fights, i) => (i < cut ? Math.floor(fights * 0.8) : 0));
    const counted = facts([
      { kind: 'open', a: 'hero', b: 'Dash', n: steps },
      { kind: 'landed', a: 'hero', b: 'Dash', n },
    ]);
    const found = compareView(counted, steps, cards, true);
    expect(found.lead).toBe(lead);
    expect(found.lists!.worked[0].lines[0].bars.map((bar) => bar.group)).toEqual([better, worse]);
  });

  it('says who acted first, by the side it was seen more often on', () => {
    const found = view([
      fact('before', 'hero', 'ogre', 300, 20),
      fact('before', 'hero-2', 'wyvern', 50, 70),
    ]);
    expect(found.lists!.first.map((side) => [side.title, side.lines.map((l) => l.said)])).toEqual([
      [
        'Seen more often in the better fights',
        ['Bo (Rogue) was ahead of every Ogre in the turn order.'],
      ],
      [
        'Seen more often in the worse fights',
        ['The Wizard was ahead of the Wyvern in the turn order.'],
      ],
    ]);
    expect(found.nothing).toBe('');
    expect(found.lists!.first[0].lines[0].bars).toEqual([
      { group: 'Fights won', share: '75%', count: '300 of 400', width: 0.75 },
      { group: 'Fights lost', share: '20%', count: '20 of 100', width: 0.2 },
    ]);
  });

  it('says nothing of which opening was chosen: that hangs on how the fight stands', () => {
    const found = view([
      fact('open', 'hero-3', 'Bless', 300, 20),
      fact('open', 'ogre', 'Greatclub', 280, 20),
      fact('open', 'wyvern', 'Sting', 260, 20),
    ]);
    expect(found.lists).toBeNull();
    expect(found.nothing).toContain('Nothing stood out');
  });

  it('says whether openings worked, by creature, and only that of them', () => {
    const found = view([
      ...opening('hero-3', 'Bless', 300, 20),
      ...opening('ogre', 'Greatclub', 80, 70),
      ...opening('wyvern', 'Sting', 60, 60),
    ]);
    expect(found.lists!.first).toEqual([]);
    expect(found.lists!.worked.map((c) => [c.title, c.lines.map((line) => line.said)])).toEqual([
      ['Bo (Cleric)', ['When Bo (Cleric) opened with Bless, it damaged or hindered a monster.']],
      ['4 × Ogre', ['The first Ogre to act opened with Greatclub: it damaged or hindered a hero.']],
      ['Wyvern', ['When the Wyvern opened with Sting, it damaged or hindered a hero.']],
    ]);
  });

  it('says what an opening did, of the fights with that opening', () => {
    const found = view([
      fact('open', 'hero-2', 'Sleep', 200, 50),
      fact('caught2', 'hero-2', 'Sleep', 150, 10),
      fact('open', 'ogre', 'Web', 200, 50),
      fact('landed', 'ogre', 'Web', 40, 40),
      fact('open', 'hero', 'Net', 200, 50),
      fact('landed', 'hero', 'Net', 140, 10),
      fact('open', 'wyvern', 'Roar', 200, 50),
      fact('caught2', 'wyvern', 'Roar', 40, 30),
    ]);
    expect(said(found)).toEqual(
      expect.arrayContaining([
        'When the Wizard opened with Sleep, it caught two or more monsters.',
        'The first Ogre to act opened with Web: it damaged or hindered a hero.',
        'When Bo (Rogue) opened with Net, it damaged or hindered a monster.',
        'When the Wyvern opened with Roar, it caught two or more heroes.',
      ]),
    );
    const sleep = found.lists!.worked.find((c) => c.title === 'Wizard')!.lines[0];
    expect(sleep.bars.map((bar) => bar.count)).toEqual(['150 of 200', '10 of 50']);
  });

  it('speaks of two of a kind as of several', () => {
    const found = view([
      fact('before', 'hero', 'worg', 300, 20),
      ...opening('worg', 'Bite', 80, 70),
    ]);
    expect(said(found)).toEqual([
      'Bo (Rogue) was ahead of every Worg in the turn order.',
      'The first Worg to act opened with Bite: it damaged or hindered a hero.',
    ]);
    expect(found.lists!.worked[0].title).toBe('2 × Worg');
  });

  it('says why nothing is listed where all that differs runs against its own side', () => {
    const found = view([
      ...opening('hero', 'Fireball', 80, 70),
      ...opening('wyvern', 'Roar', 300, 20),
    ]);
    expect(found.lists).toBeNull();
    expect(found.nothing).toBe(
      'Nothing is listed: the only openings that differ enough worked more often when their own side did worse, and that says more about how the fight stood than about the opening.',
    );
  });

  it('says none and next to none as the rest of the page does', () => {
    const lost = (worse: number) => {
      const counted = facts([
        fact('open', 'hero', 'Dash', 400, 400),
        fact('landed', 'hero', 'Dash', 300, worse),
      ]);
      const found = compareView(counted, [400, 0, 0, 0, 400, 0], cards, true);
      return found.lists!.worked[0].lines[0].bars[1];
    };
    expect(lost(0)).toEqual({ group: 'Fights lost', share: '0%', count: '0 of 400', width: 0 });
    expect(lost(1).share).toBe('less than 1%');
  });

  it('says that nothing stood out, and shows no empty lists', () => {
    const found = view([fact('before', 'hero', 'ogre', 200, 50)]);
    expect(found.lists).toBeNull();
    expect(found.lead).toBe('The 400 fights the party won, set against the 100 fights it lost.');
    expect(found.nothing).toBe(
      'Nothing stood out: nothing compared in at least 30 fights of each group differs by 15 points or more and by more than chance would give.',
    );
  });

  it.each([
    [[1, 0, 0, 0, 0, 0], 'only one fight is counted'],
    [[25, 0, 0, 0, 25, 0], 'only 50 fights are counted'],
    [[30, 0, 0, 0, 29, 0], 'only 59 fights are counted'],
    [[31, 0, 0, 0, 29, 0], '31 of 60 fights ended the same way'],
    [[500, 0, 0, 0, 0, 0], 'all 500 fights ended the same way'],
    [[0, 0, 0, 0, 471, 29], '471 of 500 fights ended the same way'],
  ])('says why the ladder %j gives nothing to set against each other', (steps, why) => {
    const found = compareView(facts([]), steps, cards, true);
    expect([found.lead, found.lists]).toEqual(['', null]);
    expect(found.nothing).toBe(
      `There is nothing to set against each other here: ${why}, and a comparison needs at least 30 fights on each side. What happened most often is told below.`,
    );
    expect(compareView(facts([]), steps, cards, false).nothing).not.toContain('told below');
  });
});
