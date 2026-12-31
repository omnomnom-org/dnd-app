import { describe, expect, it } from 'vitest';
import { featList } from '../../dev/party.fixture';
import { readFeatList } from '../core/party/party-feats';
import { Hero } from '../core/party/party.model';
import { featsPart, raisePhrase } from './feats-part';
import { Know } from './hero-parts';

const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const list = readFeatList(featList('fighter', 20))!;
const spells = { listOf: () => null, spell: () => undefined };
const loaded: Know = {
  ...spells,
  feats: {
    listOf: () => list,
    feat: (slug) => list.feats.find((f) => f.slug === slug),
    background: (slug) => list.backgrounds.find((b) => b.slug === slug),
  },
};
const unloaded: Know = {
  ...spells,
  feats: { listOf: () => null, feat: () => undefined, background: () => undefined },
};
const criminal: Hero = {
  ...fighter,
  background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
};

describe('the row "Background and feats"', () => {
  it('says "By the rules" while nothing is chosen', () => {
    expect(featsPart.line(fighter, loaded)).toEqual({ text: 'By the rules', yours: false });
    expect(featsPart.notPlayed!(fighter, loaded)).toEqual({ n: 0, of: 0 });
  });

  it('names a background with the feat that comes with it', () => {
    expect(featsPart.line(criminal, loaded)).toEqual({
      text: 'Criminal, Alert',
      yours: true,
      short: 'Criminal, 1 feat',
    });
    // Without its list only the background can be named.
    expect(featsPart.line(criminal, unloaded).text).toBe('Criminal');
  });

  it('counts a feat of the background that the simulator does not play', () => {
    const acolyte: Hero = { ...fighter, background: { slug: 'acolyte' } };
    expect(featsPart.notPlayed!(acolyte, loaded)).toEqual({ n: 1, of: 1 });
    expect(featsPart.notPlayed!(criminal, loaded)).toEqual({ n: 0, of: 1 });
  });

  it('says of a background that the list does not know that it cannot be played', () => {
    const odd: Hero = { ...fighter, background: { slug: 'hermit' } };
    expect(featsPart.issues(odd, loaded)).toEqual([
      {
        text: 'Hermit is not a background the simulator knows.',
        blocks: true,
        field: 'background-1',
      },
    ]);
    expect(featsPart.issues(odd, unloaded)).toEqual([]);
    expect(featsPart.issues(criminal, loaded)).toEqual([]);
  });

  it('takes background and feats away together', () => {
    expect(featsPart.back!.apply(criminal)).toStrictEqual({
      background: undefined,
      feats: undefined,
    });
  });

  it('sends the simulator’s refusals to the background or to the feats', () => {
    expect(featsPart.control!(fighter, 'background.raise')).toBe('background-1');
    expect(featsPart.control!(fighter, 'feats[0].feat')).toBe('feats-1');
  });
});

describe('one change of background and feats, as a sentence', () => {
  const said = (before: Hero, after: Hero) => featsPart.said(before, after, loaded);
  const never: Hero = {
    ...criminal,
    feats: [{ feat: 'alert', from: 'background', choices: { swap: 'never' } }],
  };

  it('names the background and what it raises', () => {
    expect(said(fighter, criminal)).toBe('Criminal is chosen.');
    expect(said(criminal, fighter)).toBe('No background is chosen.');
    const all: Hero = {
      ...criminal,
      background: { slug: 'criminal', raise: ['dex', 'con', 'int'] },
    };
    expect(said(criminal, all)).toBe('Criminal: +1 Dexterity, Constitution and Intelligence.');
  });

  it('says where an alert character stands in the turn order', () => {
    expect(said(criminal, never)).toBe('They never trade places in the turn order.');
    expect(said(never, criminal)).toBe('They trade places in the turn order again.');
  });

  it('says that everything is by the rules again when feats went too', () => {
    expect(said(never, fighter)).toBe('The background and feats are by the rules again.');
  });

  it('puts what is raised in words', () => {
    expect(raisePhrase(['con', 'dex', 'dex'])).toBe('+2 Dexterity and +1 Constitution');
    expect(raisePhrase(['str', 'str'])).toBe('+2 Strength');
    expect(raisePhrase(['str', 'con'])).toBe('+1 Strength and Constitution');
  });
});
