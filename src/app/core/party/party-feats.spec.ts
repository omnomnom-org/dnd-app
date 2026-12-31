import { describe, expect, it } from 'vitest';
import { featList } from '../../../dev/party.fixture';
import { featRaise, raisedBefore, readFeatList, sentFeats } from './party-feats';
import { ABILITIES, AbilityKey, FeatPick, Hero } from './party.model';

describe('reading the list of feats', () => {
  it('keeps the slots, what a feat raises and chooses, and the backgrounds', () => {
    const list = readFeatList(featList('fighter', 8))!;

    expect(list).toMatchObject({ classSlug: 'fighter', level: 8, slots: [4, 6, 8] });
    expect(list.feats.find((f) => f.slug === 'grappler')).toMatchObject({
      name: 'Grappler',
      category: 'general',
      fits: true,
      repeatable: false,
      needs: 'Strength or Dexterity 13',
      raise: { points: 1, of: ['str', 'dex'], most: 20 },
      grade: 'partial',
    });
    expect(list.feats.find((f) => f.slug === 'skilled')!.repeatable).toBe(true);
    expect(list.feats.find((f) => f.slug === 'boon-of-fate')!.raise!.most).toBe(30);
    expect(list.feats.find((f) => f.slug === 'alert')!.choices).toEqual(['swap']);
    expect(list.feats.find((f) => f.slug === 'alert')!.raise).toBeUndefined();
    expect(list.backgrounds.find((b) => b.slug === 'criminal')).toEqual({
      slug: 'criminal',
      name: 'Criminal',
      abilities: ['dex', 'con', 'int'],
      feat: 'alert',
    });
  });

  it('takes a body without its lists for no list', () => {
    for (const body of [null, {}, { feats: [], backgrounds: [] }, { feats: [], slots: [] }]) {
      expect(readFeatList(body)).toBeNull();
    }
  });

  it('leaves out what it cannot name or read', () => {
    const list = readFeatList({
      slots: [4, 'x'],
      feats: [{}, { slug: 'a', fits: 'yes', raise: { points: 1, of: ['str', 'toString'] } }],
      backgrounds: [{}],
    })!;

    expect(list.slots).toEqual([4]);
    expect(list.feats).toEqual([
      {
        slug: 'a',
        name: 'a',
        category: '',
        fits: false,
        minLevel: 0,
        repeatable: false,
        raise: { points: 1, of: ['str'], most: 20 },
        choices: [],
        grade: '',
        text: '',
      },
    ]);
    expect(list.backgrounds).toEqual([]);
  });
});

describe('background and feats as they are sent', () => {
  const hero: Hero = {
    id: 1,
    name: 'Wren',
    classSlug: 'fighter',
    role: 'tank',
    level: 6,
    background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
    feats: [
      { feat: 'alert', from: 'background', choices: { swap: 'never' } },
      { feat: 'grappler', from: 'class', level: 4, choices: { raise: ['str'] } },
      {
        feat: 'ability-score-improvement',
        from: 'class',
        level: 6,
        choices: { raise: ['con', 'con'] },
      },
      { feat: 'skilled', from: 'other' },
    ],
  };

  it('is as it was picked', () => {
    expect(sentFeats(hero)).toEqual({ background: hero.background, feats: hero.feats });
  });

  it('is nothing where nothing was picked', () => {
    const plain = { ...hero, background: undefined, feats: undefined };
    expect(sentFeats(plain)).toEqual({});
    expect(sentFeats({ ...plain, feats: [] })).toEqual({});
  });

  it('keeps back the feats of levels the character no longer has', () => {
    const sent = sentFeats({ ...hero, level: 5 }).feats!;
    expect(sent.map((pick) => pick.feat)).toEqual(['alert', 'grappler', 'skilled']);
  });

  it('raises nothing beside the scores of a sheet', () => {
    const scores = { way: 'sheet' as const, sheet: ['15', '14', '13', '12', '10', '8'] };
    expect(sentFeats({ ...hero, scores })).toEqual({
      background: { slug: 'criminal' },
      feats: [
        { feat: 'alert', from: 'background', choices: { swap: 'never' } },
        { feat: 'grappler', from: 'class', level: 4 },
        { feat: 'ability-score-improvement', from: 'class', level: 6 },
        { feat: 'skilled', from: 'other' },
      ],
    });
  });

  it('says nothing of a background feat without its background, or with nothing to say', () => {
    const { background } = hero;
    const without = { ...hero, background: undefined };
    expect(sentFeats(without).feats!.some((pick) => pick.from === 'background')).toBe(false);
    const feats = [{ feat: 'alert', from: 'background' as const, choices: {} }];
    expect(sentFeats({ ...hero, feats })).toEqual({ background });
  });
});

describe('what a feat raises until somebody says otherwise', () => {
  const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 20 };
  const list = readFeatList(featList('fighter', 20))!;
  const raiseOf = (slug: string) => list.feats.find((f) => f.slug === slug)!.raise!;
  const asi = raiseOf('ability-score-improvement');

  const proposedAt = (hero: Hero, level: number, slug = 'ability-score-improvement') =>
    featRaise(hero, raiseOf(slug), raisedBefore(hero, list, { level }));
  /** A feat at each level of the list, taken one after the other as the page proposes it. */
  const improved = (hero: Hero) =>
    list.slots.reduce((next, level): Hero => {
      const raise = proposedAt(next, level);
      const pick: FeatPick = {
        feat: 'ability-score-improvement',
        from: 'class',
        level,
        choices: { raise },
      };
      return { ...next, feats: [...(next.feats ?? []), pick] };
    }, hero);
  const raises = (hero: Hero) => hero.feats!.map((pick) => pick.choices!.raise);

  it('takes each ability once before one comes a second time, where no score is known', () => {
    const firsts = raises(improved(fighter)).map((raise) => raise![0]);
    expect(list.slots).toHaveLength(7);
    expect(new Set(firsts.slice(0, 6)).size).toBe(6);
    expect(firsts.slice(0, 3)).toEqual(['str', 'con', 'dex']);
    expect(firsts[6]).toBe('str');
  });

  it('never loses a point where the six numbers are the page’s own', () => {
    const hero: Hero = {
      ...fighter,
      scores: { way: 'array', sheet: [] },
      background: { slug: 'soldier', raise: ['str', 'str', 'con'] },
    };
    const all = raises(improved(hero));
    expect(all.slice(0, 3)).toEqual([
      ['str', 'str'],
      ['str', 'con'],
      ['con', 'con'],
    ]);
    const before = raisedBefore(hero, list, { level: 4 });
    expect(before).toMatchObject({ arranged: true, exact: true });
    ABILITIES.forEach(({ key }, i) => {
      const points = all.flat().filter((raised) => raised === key).length;
      expect(before.scores[i] + points).toBeLessThanOrEqual(20);
    });
  });

  it('counts a level that is left to the rules as raising the best score', () => {
    const archery: FeatPick = { feat: 'archery', from: 'class', level: 6 };
    const one: Hero = { ...fighter, level: 8, feats: [archery] };
    // Level 4 raised Strength by 2: one more point fits it, two do not.
    expect(proposedAt(one, 8)).toEqual(['con', 'con']);
    expect(proposedAt(one, 8, 'grappler')).toEqual(['str']);
    const two: Hero = { ...fighter, level: 8 };
    expect(proposedAt(two, 8, 'grappler')).toEqual(['dex']);
    // A boon can go on to 30.
    expect(proposedAt(two, 19, 'boon-of-fate')).toEqual(['str']);
    expect(raisedBefore(two, list, { level: 8 }).exact).toBe(false);
  });

  it('is not sure of the scores while the rules still raise one of them', () => {
    const hero: Hero = {
      ...fighter,
      level: 8,
      scores: { way: 'array', sheet: [] },
      background: { slug: 'soldier', raise: ['str', 'str', 'con'] },
    };
    expect(raisedBefore(hero, list, { level: 4 }).exact).toBe(true);
    expect(raisedBefore(hero, list, { level: 6 }).exact).toBe(false);
    expect(raisedBefore(hero, list, {}).exact).toBe(false);
    expect(raisedBefore({ ...hero, background: undefined }, list, { level: 4 }).exact).toBe(false);
  });

  it('proposes all points to one ability where the list gives nothing to go by', () => {
    const nothingKnown: AbilityKey[] = featRaise(fighter, asi);
    expect(nothingKnown).toEqual(['str', 'str']);
  });
});
