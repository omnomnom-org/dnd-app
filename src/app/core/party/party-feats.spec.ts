import { describe, expect, it } from 'vitest';
import { featList } from '../../../dev/party.fixture';
import { readFeatList } from './party-feats';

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
        raise: { points: 1, of: ['str'] },
        choices: [],
        grade: '',
        text: '',
      },
    ]);
    expect(list.backgrounds).toEqual([]);
  });
});
