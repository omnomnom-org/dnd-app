import { describe, expect, it } from 'vitest';
import { BIG_500, CLOSE_500 } from '../core/party/party-flows.fixture';
import { Deed, Flows, Link, StoryNode, readStory } from '../core/party/party-story';
import { ROUNDED, bandsOf, cardStory, leftOut, overview, tableRows } from './flow-words';
import { Cast, Fighter, REST, castOf } from './story-say';
import { Told, tellStory } from './story-words';

const hero = (name: string, className = 'Fighter', counts: Partial<Fighter> = {}): Fighter => ({
  name,
  className,
  level: 5,
  standing: 0.75,
  alive: 0.9,
  ...counts,
});

const close = readStory(CLOSE_500, 500, 273)!;
const dragons = [
  { slug: 'young-black-dragon', name: 'Young Black Dragon', count: 1 },
  { slug: 'wyvern', name: 'Wyvern', count: 1 },
];
const closeTold = tellStory(close, 500, 4, dragons)!;
const closeHeroes = [hero('Ash'), hero('Bo', 'Cleric'), hero('Cy', 'Wizard'), hero('Di', 'Rogue')];
const closeCast = castOf(closeTold, closeHeroes, close.flows!)!;

const big = readStory(BIG_500, 500, 474)!;
const bigTold = tellStory(big, 500, 6, [
  { slug: 'hill-giant', name: 'Hill Giant', count: 3 },
  { slug: 'ogre', name: 'Ogre', count: 4 },
  { slug: 'worg', name: 'Worg', count: 6 },
])!;
const bigHeroes = ['Ash', 'Bo', 'Cy', 'Di', 'Ed', 'Fay'].map((name) => hero(name));
const bigCast = castOf(bigTold, bigHeroes, big.flows!)!;

const node = (counts: Partial<StoryNode> = {}): StoryNode =>
  ({
    ...Object.fromEntries(Object.keys(close.nodes['hero']).map((field) => [field, 0])),
    ...counts,
  }) as StoryNode;

const link = (from: string, to: string, counts: Partial<Link> = {}): Link => ({
  from,
  to,
  damage: 0,
  toZero: 0,
  kills: 0,
  healing: 0,
  raised: 0,
  turnsTaken: 0,
  ...counts,
});

/** A made-up story of `runs` fights: so many heroes against these kinds. */
function made(
  links: Link[],
  {
    runs = 10,
    heroes = 2,
    kinds = [['ogre', 1]] as [string, number][],
    deeds = [] as Deed[],
    counts = {} as Record<string, Partial<StoryNode>>,
  } = {},
) {
  const ids = Array.from({ length: heroes }, (_, i) => (i ? `hero-${i + 1}` : 'hero'));
  const told: Told = {
    runs,
    ladder: [runs, 0, 0, 0, 0, 0],
    rounds: { sum: runs * 3, min: 3, max: 3 },
    heroes: ids.map((id) => node({ came: runs * 3, ...counts[id] })),
    monsters: kinds.map(([slug, count]) => ({
      slug,
      name: slug[0].toUpperCase() + slug.slice(1),
      count,
      node: node(counts[slug]),
    })),
  };
  const flows: Flows = {
    links,
    deeds,
    hp: { won: none(), lost: none(), undecided: none() },
    hpMax: { party: 100, monsters: 100 },
    hpLost: Object.fromEntries([...ids, ...kinds.map(([slug]) => slug)].map((id) => [id, 0])),
  };
  return { told, flows };
}

const none = () => ({ fights: 0, party: [], monsters: [] });

const castFor = ({ told, flows }: ReturnType<typeof made>, heroes?: Fighter[]) =>
  castOf(told, heroes ?? told.heroes.map((_, i) => hero(`H${i + 1}`)), flows)!;

const linesOf = (story: ReturnType<typeof made>, id: string) => {
  const cast = castFor(story);
  const card = cast.cards.find((each) => each.id === id)!;
  return cardStory(cast, card, story.told, story.flows).lines;
};

describe('castOf', () => {
  it('puts the heroes in the party’s order, then a card for each kind of monster', () => {
    expect(bigCast.cards.map((card) => card.id)).toEqual([
      'hero',
      'hero-2',
      'hero-3',
      'hero-4',
      'hero-5',
      'hero-6',
      'hill-giant',
      'ogre',
      'worg',
    ]);
    expect(bigCast.cards.slice(6).map((card) => [card.title, card.who])).toEqual([
      ['3 × Hill Giant', 'the 3 × Hill Giant'],
      ['4 × Ogre', 'the 4 × Ogre'],
      ['6 × Worg', 'the 6 × Worg'],
    ]);
    expect(bigCast.rest).toEqual([]);
  });

  it('says on a card how they ended, and the same in words', () => {
    const [ash] = closeCast.cards;
    expect([ash.title, ash.sub, ash.who]).toEqual(['Ash', 'Fighter 5', 'Ash']);
    expect(ash.ends.map((end) => [end.mark, Math.round(end.share * 100)])).toEqual([
      ['up', 75],
      ['down', 15],
      ['dead', 10],
    ]);
    expect(ash.label).toBe(
      'Ash, Fighter 5. At the end standing in 75% of fights, down at 0 Hit Points in 15%, killed in 10%.',
    );
    const dragon = closeCast.cards[4];
    expect([dragon.title, dragon.sub]).toEqual([
      '1 × Young Black Dragon',
      'brought down in 281 of 500 fights',
    ]);
    // A card counts even one, as the page does further down; a sentence does not.
    expect(dragon.who).toBe('the Young Black Dragon');
    expect(dragon.label).toBe('1 × Young Black Dragon. Brought down in 281 of 500 fights.');
  });

  it.each([
    [1, 0, 0, 'never brought down', 'Never brought down.'],
    [1, 10, 10, 'brought down in every fight', 'Brought down in every fight.'],
    [3, 0, 0, 'none brought down', 'none brought down per fight.'],
    [3, 15, 10, '1.5 of 3 brought down', '1.5 of 3 brought down per fight.'],
    [3, 30, 10, 'all 3 brought down in every fight', 'All 3 brought down in every fight.'],
  ])(
    'says of %i, brought down %i times, in %i fights',
    (count, fallen, wentDownFights, sub, said) => {
      const story = made([], {
        kinds: [['ogre', count]],
        counts: { ogre: { fallen, wentDownFights } },
      });
      const card = castFor(story).cards.at(-1)!;
      expect([card.sub, card.label]).toEqual([sub, `${count} × Ogre. ${said}`]);
    },
  );

  it('names somebody without a name by their class, and nobody twice alike', () => {
    const story = made([], { heroes: 5 });
    const cast = castFor(story, [
      hero('', 'Rogue'),
      hero('Bo', 'Rogue'),
      hero('Bo', 'Bard'),
      hero('', 'Wizard'),
      hero('', 'Wizard'),
    ]);
    expect(cast.cards.slice(0, 5).map((card) => card.title)).toEqual([
      'Rogue',
      'Bo (Rogue)',
      'Bo (Bard)',
      'Wizard (hero 4)',
      'Wizard (hero 5)',
    ]);
    expect([cast.cards[0].sub, cast.cards[0].who]).toEqual(['level 5', 'the Rogue']);
    const alike = castFor(made([]), [hero('Bo'), hero('Bo')]);
    expect(alike.cards.slice(0, 2).map((card) => card.title)).toEqual([
      'Bo (hero 1)',
      'Bo (hero 2)',
    ]);
  });

  it('gives nothing where the story counts somebody who has no card', () => {
    expect(castOf(closeTold, closeHeroes.slice(0, 3), close.flows!)).toBeNull();
  });

  it('draws seven kinds and one card for the others, where there are more than eight', () => {
    const kinds = Array.from({ length: 12 }, (_, i): [string, number] => [`kind${i}`, 1]);
    // Kind 0 to 4 have the least to do with anybody.
    const story = made(
      kinds.map(([slug], i) => link('hero', slug, { damage: (i + 1) * 10 })),
      { heroes: 1, kinds, counts: { kind0: { fallen: 10 }, kind1: { fallen: 5 } } },
    );
    const cast = castFor(story);
    expect(cast.cards.map((card) => card.id)).toEqual([
      'hero',
      'kind5',
      'kind6',
      'kind7',
      'kind8',
      'kind9',
      'kind10',
      'kind11',
      REST,
    ]);
    expect(cast.rest).toEqual(['kind0', 'kind1', 'kind2', 'kind3', 'kind4']);
    expect([cast.cards.at(-1)!.title, cast.cards.at(-1)!.sub]).toEqual([
      '5 other monsters',
      '1.5 of 5 brought down',
    ]);
    expect(cast.all).toHaveLength(13);
    // The table still names each of them, and the card's words say who they are.
    expect(tableRows(cast, story.flows.links).map((row) => row.whom)).toContain('1 × Kind0');
    const lines = cardStory(cast, cast.cards.at(-1)!, story.told, story.flows).lines;
    expect(lines[0]).toBe('These are Kind0, Kind1, Kind2, Kind3 and Kind4.');
    expect(lines).toContain('They took 15.0 damage per fight, all of it from H1.');
    const eight = kinds.slice(0, 8);
    expect(castFor(made([], { kinds: eight })).rest).toEqual([]);
  });

  it('counts what the other monsters did to each other once, as done to one another', () => {
    const kinds = Array.from({ length: 12 }, (_, i): [string, number] => [`kind${i}`, 1]);
    const story = made(
      [
        ...kinds.map(([slug], i) => link('hero', slug, { damage: (i + 1) * 10 })),
        link('kind0', 'kind1', { damage: 20 }),
        link('kind2', 'kind3', { damage: 10 }),
      ],
      { heroes: 1, kinds },
    );
    const cast = castFor(story);
    const { lines } = cardStory(cast, cast.cards.at(-1)!, story.told, story.flows);
    expect(lines).toContain('They also dealt 3.0 damage per fight to one another.');
    expect(lines).toContain(
      'They took 18.0 damage per fight: 15.0 from H1 and 3.0 from one another.',
    );
  });
});

describe('bandsOf', () => {
  const damage = (cast: Cast, links: readonly Link[]) =>
    bandsOf(cast, links).filter((band) => band.kind === 'damage');

  it('gives every band the sum of its links over the fights', () => {
    for (const [story, cast] of [
      [close, closeCast],
      [big, bigCast],
    ] as const) {
      const links = story.flows!.links;
      const across = links.filter(
        (each) => each.from.startsWith('hero') !== each.to.startsWith('hero'),
      );
      const summed = across.reduce((sum, each) => sum + each.damage, 0);
      const drawn = damage(cast, links).reduce((sum, band) => sum + band.value * 500, 0);
      expect(drawn).toBeCloseTo(summed, 6);
    }
    const band = damage(closeCast, close.flows!.links).find(
      (each) => each.from === 'hero' && each.to === 'wyvern',
    )!;
    expect([band.value, band.zero, band.party]).toEqual([9962 / 500, 77 / 500, true]);
  });

  it('draws healing only from one hero to another, and no band inside a side', () => {
    const { told, flows } = made(
      [
        link('hero', 'hero-2', { healing: 50, damage: 20, turnsTaken: 2 }),
        link('hero-2', 'hero-2', { healing: 30 }),
        link('ogre', 'ogre', { healing: 30, damage: 10 }),
        link('ogre', 'hero', { turnsTaken: 4 }),
      ],
      { heroes: 2 },
    );
    const cast = castFor({ told, flows });
    expect(bandsOf(cast, flows.links)).toEqual([
      { from: 'hero', to: 'hero-2', kind: 'heal', party: true, value: 5, zero: 0 },
      { from: 'ogre', to: 'hero', kind: 'turns', party: false, value: 0.4, zero: 0 },
    ]);
    expect(leftOut(cast, flows.links)).toBe(true);
    expect(leftOut(cast, [flows.links[3], link('hero', 'hero-2', { healing: 5 })])).toBe(false);
    expect(leftOut(cast, [flows.links[1]])).toBe(true);
    expect(leftOut(cast, [link('hero', 'ogre', { healing: 1 })])).toBe(true);
    // Turns lost within one side have no line either, and those across have one.
    expect(leftOut(cast, [link('hero', 'hero-2', { turnsTaken: 1 })])).toBe(true);
    expect(leftOut(cast, [link('hero', 'ogre', { turnsTaken: 1 })])).toBe(false);
  });

  it('adds up the kinds on the card of the rest', () => {
    const kinds = Array.from({ length: 9 }, (_, i): [string, number] => [`kind${i}`, 1]);
    const story = made(
      kinds.map(([slug], i) => link(slug, 'hero', { damage: 10 * (i + 1) })),
      { heroes: 1, kinds },
    );
    const rest = damage(castFor(story), story.flows.links).find((band) => band.from === REST)!;
    expect(rest.value).toBe((10 + 20) / 10);
  });
});

describe('overview', () => {
  it('says the three widest bands, the widest first', () => {
    expect(overview(closeCast, close.flows!.links, 'all')).toEqual([
      'Di dealt 41.9 damage per fight to the Wyvern and brought it down in 126 of 500 fights.',
      'The Young Black Dragon dealt 37.6 damage per fight to Ash and brought them to 0 Hit Points 1.3 times.',
      'Di dealt 35.2 damage per fight to the Young Black Dragon and brought it down in 123 of 500 fights.',
      // A spell of the wizard caught a companion now and then.
      'The party also dealt under 0.1 damage per fight to its own side.',
    ]);
  });

  it('says of one monster in how many fights it fell, and of several how many fell', () => {
    const one = made([link('hero', 'ogre', { damage: 100, toZero: 4 })], { heroes: 1 });
    expect(overview(castFor(one), one.flows.links, 'all')).toEqual([
      'H1 dealt 10.0 damage per fight to the Ogre and brought it down in 4 of 10 fights.',
    ]);
    const often = made([link('hero', 'ogre', { damage: 100, toZero: 12 })], { heroes: 1 });
    expect(overview(castFor(often), often.flows.links, 'all')[0]).toContain(
      'brought it down 1.2 times.',
    );
    const always = made([link('hero', 'ogre', { damage: 100, toZero: 10 })], { heroes: 1 });
    expect(overview(castFor(always), always.flows.links, 'all')[0]).toContain(
      'and brought it down in every fight.',
    );
    const many = made([link('hero', 'ogre', { damage: 100, toZero: 25 })], {
      heroes: 1,
      kinds: [['ogre', 4]],
    });
    expect(overview(castFor(many), many.flows.links, 'all')[0]).toContain(
      'to the 4 × Ogre and brought down 2.5 of them.',
    );
  });

  it('says that nobody took anything, for each way of looking', () => {
    const story = made([]);
    const cast = castFor(story);
    expect(overview(cast, [], 'all')).toEqual([
      'Neither side took Hit Points from the other in any fight.',
    ]);
    expect(overview(cast, [], 'party')).toEqual([
      'The party took no Hit Points from the monsters in any fight.',
    ]);
    expect(overview(cast, [], 'monsters')).toEqual([
      'The monsters took no Hit Points from the party in any fight.',
    ]);
  });

  it('says what a side did to itself, and only the side that is looked at', () => {
    const story = made([
      link('hero', 'hero-2', { damage: 30 }),
      link('ogre', 'ogre', { damage: 20 }),
    ]);
    const cast = castFor(story);
    const party = 'The party also dealt 3.0 damage per fight to its own side.';
    const monsters = 'The monsters also dealt 2.0 damage per fight to their own side.';
    expect(overview(cast, story.flows.links, 'all').slice(1)).toEqual([party, monsters]);
    expect(overview(cast, story.flows.links, 'party').slice(1)).toEqual([party]);
    expect(overview(cast, story.flows.links, 'monsters').slice(1)).toEqual([monsters]);
  });
});

describe('cardStory', () => {
  it('tells a hero’s fights: what they dealt and took, healed, and how they came through', () => {
    const story = made(
      [
        link('hero', 'ogre', { damage: 90 }),
        link('ogre', 'hero', { damage: 40, turnsTaken: 3 }),
        link('hero', 'hero-2', { healing: 70, raised: 2 }),
        link('hero', 'hero', { healing: 15, raised: 1 }),
        link('hero-2', 'hero', { healing: 8 }),
      ],
      { counts: { hero: { came: 30, broughtDown: 5 } } },
    );
    expect(linesOf(story, 'hero')).toEqual([
      'H1 dealt 9.0 damage per fight, all of it to the Ogre.',
      'They took 4.0 damage per fight, all of it from the Ogre.',
      'They gave back Hit Points: 7.0 to H2 per fight.',
      'They brought companions back up from 0 Hit Points 0.2 times per fight.',
      'They healed themselves for 1.5 Hit Points per fight.',
      'They got back up from 0 Hit Points by their own means 0.1 times per fight.',
      'They got back 0.8 Hit Points per fight from H2.',
      'They lost 0.3 turns per fight to the Ogre.',
      'They never went down. They brought down 0.5 monsters in a fight.',
    ]);
  });

  it('says of a hero who did nothing that they did nothing, and why', () => {
    const story = made([], { counts: { hero: { came: 0 } } });
    expect(linesOf(story, 'hero')).toEqual([
      'H1 dealt no damage to the monsters.',
      'They took no damage.',
      'No turn came to them: every fight was over before one did. They never went down. They brought down no monster.',
    ]);
    const cast = castFor(story);
    expect(cardStory(cast, cast.cards[0], story.told, story.flows).deedsHeading).toBe(
      'They used nothing in any fight.',
    );
  });

  it('says it of one monster and they of several', () => {
    const links = [link('ogre', 'hero', { damage: 50 }), link('ogre', 'ogre', { healing: 20 })];
    const one = made(links, { counts: { ogre: { wentDownFights: 3, fallen: 3 } } });
    expect(linesOf(one, 'ogre')).toEqual([
      'The Ogre dealt 5.0 damage per fight, all of it to H1.',
      'It took no damage.',
      'It healed itself for 2.0 Hit Points per fight.',
      'It was brought down in 3 of 10 fights.',
    ]);
    const cast = castFor(one);
    expect(cardStory(cast, cast.cards[2], one.told, one.flows).deedsHeading).toBe(
      'It used nothing in any fight.',
    );
    const many = made(links, { kinds: [['ogre', 4]], counts: { ogre: { fallen: 25 } } });
    expect(linesOf(many, 'ogre')).toEqual([
      'The 4 × Ogre dealt 5.0 damage per fight, all of it to H1.',
      'They took no damage.',
      'They healed themselves for 2.0 Hit Points per fight.',
      '2.5 of the 4 were brought down in a fight.',
    ]);
  });

  it('tells of friendly fire apart from what went across, and says once that parts are rounded', () => {
    const story = made([
      link('hero', 'ogre', { damage: 100 }),
      link('hero', 'hero-2', { damage: 30 }),
      link('hero', 'hero', { damage: 10 }),
      link('hero-2', 'hero', { damage: 6 }),
    ]);
    expect(linesOf(story, 'hero')).toEqual([
      'H1 dealt 10.0 damage per fight, all of it to the Ogre.',
      'They also dealt 4.0 damage per fight to their own side: 3.0 to H2 (a companion) and 1.0 to themselves.',
      'They took 1.6 damage per fight: 1.0 from themselves and 0.6 from H2 (a companion).',
      'They never went down. They brought down no monster.',
      ROUNDED,
    ]);
    expect(linesOf(story, 'ogre')).not.toContain(ROUNDED);
  });

  it('says harm to one companion once, and of a name with its class without a second bracket', () => {
    const story = made([
      link('hero', 'ogre', { damage: 100 }),
      link('hero', 'hero-2', { damage: 30 }),
    ]);
    const cast = castFor(story, [hero('Ulfgar', 'Fighter'), hero('Ulfgar', 'Ranger')]);
    const lines = (i: number) => cardStory(cast, cast.cards[i], story.told, story.flows).lines;
    expect(lines(0)).toContain(
      'They also dealt 3.0 damage per fight to their companion Ulfgar (Ranger).',
    );
    expect(lines(0)).not.toContain(ROUNDED);
    expect(lines(1)).toContain(
      'They took 3.0 damage per fight, all of it from their companion Ulfgar (Fighter).',
    );
  });

  it('says who lost turns to them', () => {
    const story = made([
      link('ogre', 'hero', { turnsTaken: 4 }),
      link('ogre', 'hero-2', { turnsTaken: 2 }),
    ]);
    expect(linesOf(story, 'ogre')).toContain(
      'It kept the other side from acting: H1 lost 0.4 turns and H2 lost 0.2 turns per fight.',
    );
    expect(linesOf(story, 'hero-2')).toContain('They lost 0.2 turns per fight to the Ogre.');
  });

  it('lists what was used most: by damage, then by uses, five at the most', () => {
    const deed = (name: string, uses: number, damage: number, by = 'hero'): Deed => ({
      by,
      name,
      uses,
      damage,
    });
    const story = made([], {
      deeds: [
        deed('Bless', 10, 0),
        deed('Fire Bolt', 20, 100),
        deed('Fireball', 5, 200),
        deed('Dagger', 1, 10),
        deed('Shield', 30, 0),
        deed('Dodge', 2, 0),
        deed('Opportunity', 0, 7),
        deed('Never', 0, 0),
        deed('Bite', 9, 90, 'ogre'),
      ],
    });
    const cast = castFor(story);
    const told = cardStory(cast, cast.cards[0], story.told, story.flows);
    expect(told.deedsHeading).toBe('What did the most damage, per fight');
    expect(told.deeds).toEqual([
      { name: 'Fireball', used: 'used 0.5 times', damage: '20.0 damage', width: 100 },
      { name: 'Fire Bolt', used: 'used 2.0 times', damage: '10.0 damage', width: 50 },
      { name: 'Dagger', used: 'used 0.1 times', damage: '1.0 damage', width: 5 },
      { name: 'Opportunity', used: '', damage: '0.7 damage', width: 3.5 },
      { name: 'Shield', used: 'used 3.0 times', damage: 'no damage', width: 0 },
    ]);
  });

  it('says what was used most where nothing did any damage', () => {
    const deed = (name: string, uses: number, by: string): Deed => ({ by, name, uses, damage: 0 });
    const story = made([], {
      deeds: [deed('Dodge', 2, 'hero'), deed('Dash', 9, 'hero'), deed('Dash', 4, 'ogre')],
    });
    const cast = castFor(story);
    const told = (card: number) => cardStory(cast, cast.cards[card], story.told, story.flows);
    expect(told(0).deedsHeading).toBe('What they used most, per fight');
    expect(told(0).deeds.map((each) => each.name)).toEqual(['Dash', 'Dodge']);
    expect(told(2).deedsHeading).toBe('What it used most, per fight');
  });
});

describe('tableRows', () => {
  it('repeats every link the columns show, in the cards’ order', () => {
    const story = made([
      link('ogre', 'hero', { damage: 1 }),
      link('hero-2', 'hero-2', { healing: 40 }),
      link('hero', 'ogre', { damage: 100, toZero: 4, kills: 4 }),
      link('hero', 'hero-2', { kills: 3 }),
    ]);
    expect(tableRows(castFor(story), story.flows.links)).toEqual([
      { who: 'H1', whom: '1 × Ogre', cells: ['10.0', '0.4', '0', '0', '0'] },
      { who: 'H2', whom: 'H2', cells: ['0', '0', '4.0', '0', '0'] },
      { who: '1 × Ogre', whom: 'H1', cells: ['0.1', '0', '0', '0', '0'] },
    ]);
  });

  it('orders the rows of one actor by to whom, however the links come', () => {
    const story = made([
      link('hero', 'ogre', { damage: 10 }),
      link('hero', 'hero-2', { damage: 10 }),
      link('hero', 'hero', { damage: 10 }),
    ]);
    expect(tableRows(castFor(story), story.flows.links).map((row) => row.whom)).toEqual([
      'H1',
      'H2',
      '1 × Ogre',
    ]);
  });
});
