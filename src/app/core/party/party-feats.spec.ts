import { describe, expect, it } from 'vitest';
import { featList } from '../../../dev/party.fixture';
import { readFeatList, sentFeats } from './party-feats';
import { Hero } from './party.model';

describe('reading the list of feats', () => {
  it('keeps the slots, what a feat raises and chooses, and the backgrounds', () => {
    const list = readFeatList(featList('fighter', 8))!;

    expect(list).toMatchObject({ classSlug: 'fighter', level: 8, slots: [4, 6, 8] });
    expect(list.feats.find((f) => f.slug === 'grappler')).toMatchObject({
      name: 'Grappler',
      category: 'general',
      fits: true,
      raise: { points: 1, of: ['str', 'dex'] },
      grade: 'partial',
    });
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
        raise: { points: 1, of: ['str'] },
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
