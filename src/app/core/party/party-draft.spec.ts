import { describe, expect, it } from 'vitest';
import { readDraft, sameHero, writeDraft } from './party-draft';
import { DEFAULT_FIGHT, Hero, MonsterPick, NAME_MAX, classOf } from './party.model';
import { MONSTERS } from '../../../dev/party.fixture';

const HERO: Hero = { id: 7, name: 'Wren', classSlug: 'rogue', role: 'burst', level: 3 };

/** The text of a stored party with these characters. */
const stored = (heroes: unknown[], more: object = {}) =>
  JSON.stringify({ v: 1, level: 5, heroes, fight: DEFAULT_FIGHT, ...more });

const read = (raw: string) => {
  const found = readDraft(raw);
  expect(found).not.toBe('unreadable');
  return found as Exclude<ReturnType<typeof readDraft>, 'unreadable' | null>;
};

const onlyHero = (hero: object) => read(stored([hero])).draft.heroes[0];

describe('the party as the browser keeps it', () => {
  it('gives back what was written, with new ids', () => {
    const order = { places: [1, 0, 2, 3, 4, 5], classSlug: 'fighter', role: 'tank' } as const;
    const heroes: Hero[] = [
      {
        id: 4,
        name: 'Brannoch',
        classSlug: 'fighter',
        role: 'sustained-dps',
        level: 20,
        weapon: 'Longsword',
        scores: {
          way: 'rolled',
          sheet: ['1', '2', '3', '4', '5', '6'],
          order,
          dice: Array.from({ length: 6 }, () => [1, 2, 3, 6]),
          own: ['18', '', '', '', '', ''],
          typed: true,
          rolledOrder: order,
          ownOrder: order,
        },
      },
      {
        id: 9,
        name: '',
        classSlug: 'bard',
        role: 'healer',
        level: 1,
        spells: { cantrips: [], prepared: ['cure-wounds'], magicalDiscoveries: ['shield'] },
      },
    ];
    const fight = {
      ...DEFAULT_FIGHT,
      mode: 'monsters' as const,
      cr: 0.125,
      picks: [{ slug: 'ogre', name: 'Ogre', cr: 2, count: 3 }],
    };
    const { draft, lost } = read(writeDraft({ heroes, fight, level: 11 }));
    expect(draft).toEqual({
      heroes: [
        { ...heroes[0], id: 1 },
        { ...heroes[1], id: 2 },
      ],
      fight,
      level: 11,
    });
    expect(lost).toBe(0);
  });

  it('has nothing to give when nothing is stored', () => {
    expect(readDraft(null)).toBeNull();
  });

  it.each(['', '{', 'null', '[]', '"party"', '7', '{"v":2,"heroes":[]}', '{"v":1}'])(
    'cannot read %j',
    (raw) => {
      expect(readDraft(raw)).toBe('unreadable');
    },
  );

  const picked = ({ slug, name, cr }: (typeof MONSTERS)[number]): MonsterPick => ({
    slug,
    name,
    cr,
    count: 2,
  });
  const readBack = (picks: MonsterPick[]) =>
    read(writeDraft({ heroes: [], fight: { ...DEFAULT_FIGHT, picks }, level: 5 })).draft.fight
      .picks;

  it('keeps a pick of Challenge Rating 0', () => {
    const pick: MonsterPick = { slug: 'shrieker-fungus', name: 'Shrieker Fungus', cr: 0, count: 3 };
    expect(readBack([pick])).toEqual([pick]);
  });

  it.each(MONSTERS)('keeps a pick of $name', (monster) => {
    expect(readBack([picked(monster)])).toEqual([picked(monster)]);
  });

  it.each([-1, '1', true, undefined])('drops a pick of Challenge Rating %j', (cr) => {
    const fight = { ...DEFAULT_FIGHT, picks: [{ slug: 'wolf', name: 'Wolf', cr, count: 1 }] };
    expect(read(stored([], { fight })).draft.fight.picks).toEqual([]);
  });

  it('keeps six characters and counts the ones it leaves out', () => {
    const seven = read(stored(Array.from({ length: 7 }, () => HERO)));
    expect(seven.draft.heroes.map((h) => h.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(seven.lost).toBe(1);
    // Of those, the ones that could be read and only do not fit.
    expect(seven.over).toBe(1);
  });

  it.each(['artificer', '__proto__', 'constructor', 'toString', 3, undefined])(
    'leaves out a character of the class %j',
    (classSlug) => {
      const { draft, lost } = read(stored([{ ...HERO, classSlug }, HERO, null]));
      expect(draft.heroes.map((h) => h.name)).toEqual(['Wren']);
      expect(lost).toBe(2);
    },
  );

  it.each([0, 21, '5', 5.5, null])('takes level %j for 5', (level) => {
    expect(onlyHero({ ...HERO, level }).level).toBe(5);
    expect(read(stored([], { level })).draft.level).toBe(5);
  });

  it.each(['healer', '__proto__', 'toString', 'constructor'])(
    'takes the role %j, which a rogue has not, for the first of the class',
    (role) => {
      expect(onlyHero({ ...HERO, role }).role).toBe(classOf('rogue').roles[0]);
    },
  );

  it.each(['toString', '__proto__', 'constructor', 'Vorpal Spoon'])(
    'drops the weapon %j',
    (weapon) => {
      expect(onlyHero({ ...HERO, weapon }).weapon).toBeUndefined();
    },
  );

  it('drops a weapon the class cannot use', () => {
    expect(onlyHero({ ...HERO, weapon: 'Greataxe' }).weapon).toBeUndefined();
    expect(onlyHero({ ...HERO, weapon: 'Shortsword' }).weapon).toBe('Shortsword');
  });

  it('cuts a long name and keeps odd text as text', () => {
    expect(onlyHero({ ...HERO, name: 'a'.repeat(10_000) }).name).toBe('a'.repeat(NAME_MAX));
    expect(onlyHero({ ...HERO, name: '<img onerror=x>' }).name).toBe('<img onerror=x>');
    expect(onlyHero({ ...HERO, name: { toString: 1 } }).name).toBe('');
  });

  it('keeps each spell once and at most 60, and no spells without a list', () => {
    const many = Array.from({ length: 70 }, (_, i) => `spell-${i}`);
    const spells = onlyHero({ ...HERO, spells: { prepared: ['a', 'a', 7, '', ...many] } }).spells!;
    expect(spells.prepared.slice(0, 3)).toEqual(['a', 'spell-0', 'spell-1']);
    expect(spells.prepared).toHaveLength(60);
    expect(spells.cantrips).toBeUndefined();
    expect(onlyHero({ ...HERO, spells: { prepared: 'toString' } }).spells).toBeUndefined();
    expect(onlyHero({ ...HERO, spells: ['toString'] }).spells).toBeUndefined();
    expect(onlyHero({ ...HERO, spells: { prepared: ['toString'] } }).spells!.prepared).toEqual([
      'toString',
    ]);
  });

  it('keeps the Mystic Arcanum, and gives none to a party kept without it', () => {
    const spells = { prepared: ['hex'], mysticArcanum: ['weird'] };
    expect(onlyHero({ ...HERO, spells }).spells).toEqual(spells);
    expect(onlyHero({ ...HERO, spells: { prepared: ['hex'] } }).spells).toStrictEqual({
      prepared: ['hex'],
    });
  });

  it('drops a way of scores it does not know, and the parts of one that are broken', () => {
    expect(onlyHero({ ...HERO, scores: { way: 'toString' } }).scores).toBeUndefined();
    const broken = {
      way: 'array',
      sheet: ['1'],
      order: { places: [0, 0, 1, 2, 3, 4], classSlug: 'rogue', role: 'burst' },
      dice: [[7, 1, 1, 1]],
      own: [1, 2, 3, 4, 5, 6],
      typed: 'yes',
      rolledOrder: { places: [0, 1, 2, 3, 4, 5], classSlug: 'toString', role: 'burst' },
      ownOrder: { places: [0, 1, 2, 3, 4, 5], classSlug: 'rogue', role: 'toString' },
    };
    expect(onlyHero({ ...HERO, scores: broken }).scores).toEqual({
      way: 'array',
      sheet: ['', '', '', '', '', ''],
    });
  });

  it('takes the fight field by field', () => {
    const { draft } = read(
      stored([], {
        fight: {
          mode: 'cr',
          difficulty: 'toString',
          percent: 7,
          cr: 0.3,
          shape: 'swarm',
          picks: [
            { slug: 'ogre', name: 'Ogre', cr: 2, count: 0 },
            { slug: 'ogre', name: 'Ogre', cr: 2, count: 31 },
            { slug: '', name: 'Ogre', cr: 2, count: 1 },
            { slug: 'ogre', name: 'Ogre', cr: 'two', count: 1 },
            { slug: 'owlbear', name: 'Owlbear', cr: 3, count: 1 },
          ],
        },
      }),
    );
    expect(draft.fight).toEqual({
      ...DEFAULT_FIGHT,
      mode: 'cr',
      shape: 'swarm',
      picks: [{ slug: 'owlbear', name: 'Owlbear', cr: 3, count: 1 }],
    });
    expect(read(stored([], { fight: null })).draft.fight).toEqual(DEFAULT_FIGHT);
  });
});

describe('the background and the feats the browser keeps', () => {
  const picked: Partial<Hero> = {
    background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
    feats: [
      { feat: 'alert', from: 'background', choices: { swap: 'never' } },
      {
        feat: 'ability-score-improvement',
        from: 'class',
        level: 4,
        choices: { raise: ['str', 'str'] },
      },
      { feat: 'magic-initiate', from: 'other', choices: { list: 'druid' } },
    ],
  };

  it('gives them back as they were written', () => {
    const hero = { ...HERO, ...picked };
    const raw = writeDraft({ heroes: [hero], fight: DEFAULT_FIGHT, level: 3 });
    expect(read(raw).draft.heroes[0]).toEqual({ ...hero, id: 1 });
  });

  it('opens a party without them as before', () => {
    const hero = onlyHero(HERO);
    expect(hero).not.toHaveProperty('background');
    expect(hero).not.toHaveProperty('feats');
  });

  it('drops what is broken and keeps the rest', () => {
    const hero = onlyHero({
      ...HERO,
      background: { slug: 'toString', raise: ['dex', 'constructor', 'con', 'str', 'int'] },
      feats: [
        null,
        { feat: 'alert' },
        { from: 'other' },
        { feat: 'alert', from: 'nobody' },
        { feat: 'grappler', from: 'class' },
        { feat: 'grappler', from: 'class', level: 21 },
        {
          feat: '__proto__',
          from: 'other',
          level: 4,
          choices: { raise: ['str', 'dex', 'con'], swap: 'always', list: 'bard', more: 1 },
        },
        { feat: 'alert', from: 'other', choices: { swap: 'auto' } },
      ],
    });

    expect(hero.background).toEqual({ slug: 'toString', raise: ['dex', 'con', 'str'] });
    expect(hero.feats).toEqual([
      { feat: '__proto__', from: 'other', choices: { raise: ['str', 'dex'] } },
      { feat: 'alert', from: 'other' },
    ]);
  });

  // A character has at most 20; what is over is said on the card, so it is not dropped here.
  it('keeps no background without a name, and no more feats than the page can name', () => {
    const feats = Array.from({ length: 45 }, () => ({ feat: 'skilled', from: 'other' }));
    const hero = onlyHero({ ...HERO, background: { raise: ['str'] }, feats });

    expect(hero).not.toHaveProperty('background');
    expect(hero.feats).toHaveLength(40);
  });
});

describe('the magic items the browser keeps', () => {
  const items: Hero['items'] = [
    { item: 'weapon-2', choices: { on: 'second' } },
    { item: 'elven-chain', choices: { base: 'Chain Mail' } },
    { item: 'cloak-of-protection' },
  ];

  it('gives them back as they were written, in their order', () => {
    const hero = { ...HERO, items };
    const raw = writeDraft({ heroes: [hero], fight: DEFAULT_FIGHT, level: 3 });
    expect(read(raw).draft.heroes[0]).toEqual({ ...hero, id: 1 });
  });

  it('opens a party without them as before', () => {
    expect(onlyHero(HERO)).not.toHaveProperty('items');
    expect(onlyHero({ ...HERO, items: [] })).not.toHaveProperty('items');
  });

  it('drops what is broken and keeps the rest', () => {
    const hero = onlyHero({
      ...HERO,
      items: [
        null,
        { choices: { on: 'second' } },
        { item: 'weapon-1', choices: { on: 'main', base: 3 }, attuned: true },
        { item: 'x'.repeat(200) },
      ],
    });

    expect(hero.items).toEqual([{ item: 'weapon-1' }, { item: 'x'.repeat(80) }]);
  });

  // The simulator takes 20; what is over is said on the card, so it is not dropped here.
  it('keeps no more of them than the page can name', () => {
    const many = Array.from({ length: 45 }, () => ({ item: 'bag-of-holding' }));
    expect(onlyHero({ ...HERO, items: many }).items).toHaveLength(40);
  });
});

describe('the species of a stored character', () => {
  it('is read with its choice, and the feat that being human gave', () => {
    const species = { species: 'elf', option: 'elven-lineage-drow' };
    expect(onlyHero({ ...HERO, species }).species).toEqual(species);
    const feats = [{ feat: 'alert', from: 'species' }];
    const human = onlyHero({ ...HERO, species: { species: 'human' }, feats });
    expect(human).toMatchObject({ species: { species: 'human' }, feats });
  });

  it('keeps the cantrip of a high elf, and drops one that is no name', () => {
    const species = { species: 'elf', option: 'elven-lineage-high-elf' };
    const bolt = { ...species, cantrip: 'fire-bolt' };
    expect(onlyHero({ ...HERO, species: bolt }).species).toEqual(bolt);
    expect(
      read(writeDraft(read(stored([{ ...HERO, species: bolt }])).draft)).draft.heroes[0],
    ).toHaveProperty('species.cantrip', 'fire-bolt');
    for (const cantrip of [4, '', null, {}]) {
      expect(onlyHero({ ...HERO, species: { ...species, cantrip } }).species).toEqual(species);
    }
  });

  it('is none in a party stored before there was one, or where it is broken', () => {
    expect(onlyHero(HERO)).not.toHaveProperty('species.species');
    for (const species of [null, 'elf', {}, { species: 4 }, { option: 'x' }]) {
      expect(onlyHero({ ...HERO, species }).species).toBeUndefined();
    }
  });
});

describe('whether two characters fight the same', () => {
  it('tells the choices of one species apart', () => {
    const elf = (option: string) => ({ ...HERO, species: { species: 'elf', option } });
    expect(sameHero(elf('elven-lineage-drow'), elf('elven-lineage-wood-elf'))).toBe(false);
  });

  it('tells the cantrips of a high elf apart', () => {
    const species = { species: 'elf', option: 'elven-lineage-high-elf' };
    const bolt = { ...HERO, species: { ...species, cantrip: 'fire-bolt' } };
    expect(sameHero({ ...HERO, species }, bolt)).toBe(false);
  });

  it('does not look at the name or the id', () => {
    expect(sameHero(HERO, { ...HERO, id: 1, name: 'Odile' })).toBe(true);
  });

  // A change of every field, null for what no fight is played with. A new field of `Hero`
  // does not type-check until it stands here, and then `played` has to know it.
  const CHANGES: Record<keyof Hero, Partial<Hero> | null> = {
    id: null,
    name: null,
    level: { level: 4 },
    role: { role: 'sustained-dps' },
    classSlug: { classSlug: 'monk' },
    weapon: { weapon: 'Shortsword' },
    spells: { spells: { prepared: [] } },
    scores: { scores: { way: 'array', sheet: [] } },
    background: { background: { slug: 'sage' } },
    feats: { feats: [{ feat: 'skilled', from: 'other' }] },
    items: { items: [{ item: 'weapon-2' }] },
    species: { species: { species: 'elf', option: 'elven-lineage-wood-elf' } },
  };

  it.each(Object.values(CHANGES).filter((change) => change !== null))(
    'tells them apart by %j',
    (change) => {
      expect(sameHero(HERO, { ...HERO, ...change })).toBe(false);
    },
  );

  it('takes another Mystic Arcanum for a change, and none for none', () => {
    const warlock = (mysticArcanum?: string[]): Hero => ({
      id: 1,
      name: 'W',
      classSlug: 'warlock',
      role: classOf('warlock').roles[0],
      level: 17,
      spells: { prepared: ['hex'], ...(mysticArcanum && { mysticArcanum }) },
    });
    expect(sameHero(warlock(['weird']), warlock(['foresight']))).toBe(false);
    expect(sameHero(warlock(['weird']), warlock())).toBe(false);
    expect(sameHero(warlock([]), warlock())).toBe(true);
  });

  it('takes a way of scores that was left again for no change', () => {
    const left = { ...HERO, scores: { way: 'role' as const, sheet: ['9'], typed: true } };
    expect(sameHero(HERO, left)).toBe(true);
  });
});
