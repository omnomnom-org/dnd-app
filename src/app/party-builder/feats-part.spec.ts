import { describe, expect, it } from 'vitest';
import { featList } from '../../dev/party.fixture';
import { readFeatList } from '../core/party/party-feats';
import { FeatPick, Hero } from '../core/party/party.model';
import { featRow, featsPart, raisePhrase } from './feats-part';
import { Know } from './hero-parts';

const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const list = readFeatList(featList('fighter', 20))!;
const others = {
  listOf: () => null,
  spell: () => undefined,
  items: { listOf: () => null, item: () => undefined },
  species: { listOf: () => null, species: () => undefined },
};
const loaded: Know = {
  ...others,
  feats: {
    listOf: () => list,
    feat: (slug) => list.feats.find((f) => f.slug === slug),
    background: (slug) => list.backgrounds.find((b) => b.slug === slug),
  },
};
const unloaded: Know = {
  ...others,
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
      short: 'Criminal',
    });
    // Without its list only the background can be named.
    expect(featsPart.line(criminal, unloaded).text).toBe('Criminal');
  });

  it('counts on the card the feats that were picked, and names the background', () => {
    const hero: Hero = { ...criminal, feats: [{ feat: 'skilled', from: 'other' }] };
    expect(featsPart.line(hero, loaded)).toMatchObject({
      text: 'Criminal, Alert, Skilled',
      short: 'Criminal, 1 feat',
    });
  });

  it('blocks Play with what the simulator would refuse', () => {
    const hero: Hero = { ...criminal, feats: [{ feat: 'alert', from: 'other' }] };
    expect(featsPart.issues(hero, loaded)).toEqual([
      {
        text: 'Alert is taken twice: Criminal already gives it.',
        blocks: true,
        field: 'other-1-0',
      },
    ]);
    // Without its list the page cannot know.
    expect(featsPart.issues(hero, unloaded)).toEqual([]);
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

describe('the feats of a class level on the card', () => {
  const grappler: FeatPick = {
    feat: 'grappler',
    from: 'class',
    level: 4,
    choices: { raise: ['str'] },
  };
  const withFeats = (...feats: NonNullable<Hero['feats']>): Hero => ({ ...fighter, feats });
  const said = (before: Hero, after: Hero) => featsPart.said(before, after, loaded);

  it('says of a feat that waits for a level that it is not used, without blocking', () => {
    const young: Hero = { ...fighter, level: 3, feats: [{ ...grappler }] };
    expect(featsPart.issues(young, loaded)).toEqual([
      {
        text: 'Grappler is not used: they get a feat at level 4, and they are level 3.',
        blocks: false,
        field: 'feats-1',
      },
    ]);
    expect(featsPart.line(young, loaded)).toEqual({ text: 'By the rules', yours: true });
  });

  it('blocks on a feat that the list does not know', () => {
    expect(featsPart.issues(withFeats({ feat: 'lucky', from: 'other' }), loaded)).toEqual([
      { text: 'Lucky is not a feat the simulator knows.', blocks: true, field: 'other-1-0' },
    ]);
    expect(featsPart.issues(withFeats({ ...grappler }), loaded)).toEqual([]);
  });

  it('says what changed at a level', () => {
    const one = withFeats({ ...grappler });
    expect(said(fighter, one)).toBe('Grappler at level 4.');
    expect(said(one, withFeats({ ...grappler, choices: { raise: ['dex'] } }))).toBe(
      '+1 Dexterity at level 4.',
    );
    expect(said(one, { ...fighter, feats: undefined })).toBe('By the rules at level 4.');
    const alert = { feat: 'alert', from: 'class', level: 4 } as const;
    expect(said(withFeats(alert), withFeats({ ...alert, choices: { swap: 'never' } }))).toBe(
      'Alert at level 4 is changed.',
    );
  });
});

describe('the feats from elsewhere', () => {
  const alert: FeatPick = { feat: 'alert', from: 'other' };
  const asi: FeatPick = {
    feat: 'ability-score-improvement',
    from: 'other',
    choices: { raise: ['str', 'str'] },
  };
  const withFeats = (...feats: FeatPick[]): Hero => ({ ...fighter, feats });
  const said = (before: Hero, after: Hero) => featsPart.said(before, after, loaded);

  it('says of each change which feat it is', () => {
    expect(said(fighter, withFeats(alert))).toBe('Alert is added.');
    expect(said(withFeats(alert, asi), withFeats(asi))).toBe('Alert is taken away.');
    expect(said(withFeats(alert, asi), withFeats(alert))).toBe(
      'Ability Score Improvement is taken away.',
    );
    expect(said(withFeats(alert), { ...fighter, feats: undefined })).toBe('Alert is taken away.');
    expect(said(withFeats(asi), withFeats({ ...asi, choices: { raise: ['dex', 'dex'] } }))).toBe(
      'Ability Score Improvement: +2 Dexterity.',
    );
    expect(said(withFeats(alert), withFeats({ ...alert, choices: { swap: 'never' } }))).toBe(
      'Alert is changed.',
    );
  });

  it('finds the row that the simulator’s path counts to, past what was not sent', () => {
    const hero = withFeats(
      { feat: 'grappler', from: 'class', level: 6 },
      alert,
      { feat: 'grappler', from: 'class', level: 4 },
      asi,
    );
    // The hero is level 5: the pick of level 6 is not sent, so the paths do not count it.
    expect(featRow(hero, 'feats[0].feat')).toBe('other-1-0');
    expect(featRow(hero, 'feats[1].choices.raise')).toBe('level-1-4');
    expect(featRow(hero, 'feats[2]')).toBe('other-1-1');
    expect(featRow(hero, 'feats[3]')).toBe('feats-1');
    expect(featRow(hero, 'feats')).toBe('feats-1');
    expect(featRow(hero, 'background.raise')).toBe('background-1');
  });
});

describe('the feat from being human, which is picked under Species', () => {
  const human: Hero = {
    ...criminal,
    species: { species: 'human' },
    feats: [
      { feat: 'alert', from: 'species' },
      { feat: 'tough', from: 'other' },
    ],
  };

  it('is named in the row, and not counted among the feats picked there', () => {
    const line = featsPart.line(human, loaded);
    expect(line.text).toContain('Alert');
    expect(line.short).toBe('Criminal, 1 feat');
  });

  it('stays with the way back to the rules', () => {
    const after = { ...human, ...featsPart.back!.apply(human) };
    expect(after.background).toBeUndefined();
    expect(after.feats).toEqual([{ feat: 'alert', from: 'species' }]);
  });
});
