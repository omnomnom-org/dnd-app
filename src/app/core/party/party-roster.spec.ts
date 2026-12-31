import { describe, expect, it } from 'vitest';
import { addHero, copyHero, fillParty, moveHero, nextName, withClass } from './party-roster';
import {
  CLASSES,
  clampWhole,
  classOf,
  crText,
  fightOf,
  wholeIn,
  DEFAULT_FIGHT,
} from './party.model';

describe('the classes', () => {
  it('are twelve with 24 roles', () => {
    expect(CLASSES).toHaveLength(12);
    expect(CLASSES.reduce((sum, c) => sum + c.roles.length, 0)).toBe(24);
    expect(classOf('ranger').roles[0]).toBe('sustained-dps');
  });
});

describe('the party', () => {
  it('numbers new characters and takes the first role of the class', () => {
    const party = addHero(addHero([], 'rogue', 5), 'rogue', 3);
    expect(party.map((h) => [h.name, h.role, h.level])).toEqual([
      ['Rogue 1', 'burst', 5],
      ['Rogue 2', 'burst', 3],
    ]);
    expect(new Set(party.map((h) => h.id)).size).toBe(2);
  });

  it('copies under the next free number', () => {
    const [first] = addHero([], 'fighter', 5);
    const party = copyHero([{ ...first, name: 'Ash' }], { ...first, name: 'Ash' });
    expect(party.map((h) => h.name)).toEqual(['Ash', 'Ash 1']);
    expect(nextName(party, 'Ash')).toBe('Ash 2');
  });

  it('copies the level and the role too', () => {
    const [hero] = addHero([], 'fighter', 5);
    const source = { ...hero, level: 9, role: 'sustained-dps' } as const;
    expect(copyHero([source], source)[1]).toMatchObject({
      classSlug: 'fighter',
      level: 9,
      role: 'sustained-dps',
    });
  });

  it('gives a copy the next free number after the one it copies', () => {
    const [hero] = addHero([], 'rogue', 5);
    const agent = { ...hero, name: 'Agent 47' };
    expect(copyHero([agent], agent)[1].name).toBe('Agent 48');
    const two = [agent, { ...hero, id: 2, name: 'Agent 48' }];
    expect(copyHero(two, agent)[2].name).toBe('Agent 49');
    expect(fillParty([agent], agent).map((h) => h.name)).toEqual(
      [47, 48, 49, 50, 51, 52].map((n) => `Agent ${n}`),
    );
  });

  it('keeps a number too long to count as part of the name', () => {
    const [hero] = addHero([], 'rogue', 5);
    const huge = { ...hero, name: 'Unit 9007199254740993' };
    expect(copyHero([huge], huge)[1].name).toBe('Unit 9007199254740993 1');
  });

  it('keeps a copied name short enough', () => {
    expect(nextName([], 'x'.repeat(40))).toHaveLength(40);
  });

  it('fills up to six and no further', () => {
    const one = addHero([], 'rogue', 5);
    const six = fillParty(one, one[0]);
    expect(six.map((h) => h.name)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Rogue ${n}`));
    expect(addHero(six, 'wizard', 5)).toHaveLength(6);
    expect(copyHero(six, six[0])).toHaveLength(6);
  });

  it('renames with the class only a name the page made up', () => {
    const [hero] = addHero([], 'rogue', 5);
    expect(withClass([hero], hero, 'bard')).toMatchObject({ name: 'Bard 1', role: 'buffer' });
    expect(withClass([hero], { ...hero, name: 'Vex 2' }, 'bard').name).toBe('Vex 2');
  });

  it('takes spell picks along to copies, and forgets them with another class', () => {
    const [wizard] = addHero([], 'wizard', 5);
    const picked = { ...wizard, spells: { prepared: ['fireball'] } };
    expect(copyHero([picked], picked)[1].spells).toEqual(picked.spells);
    expect(fillParty([picked], picked)[5].spells).toEqual(picked.spells);
    expect(withClass([picked], picked, 'cleric').spells).toBeUndefined();
  });
});

describe('background and feats of a character', () => {
  const picked = () => ({
    ...addHero([], 'fighter', 6)[0],
    background: { slug: 'soldier', raise: ['str' as const, 'str' as const, 'con' as const] },
    feats: [
      { feat: 'grappler', from: 'class' as const, level: 4 },
      { feat: 'skilled', from: 'other' as const },
    ],
  });

  it('go along with a copy', () => {
    const hero = picked();
    const copy = copyHero([hero], hero)[1];
    expect([copy.background, copy.feats]).toEqual([hero.background, hero.feats]);
  });

  it('keeps all but the feats of the class levels for another class', () => {
    const hero = picked();
    const next = withClass([hero], hero, 'rogue');
    expect(next.background).toEqual(hero.background);
    expect(next.feats).toEqual([{ feat: 'skilled', from: 'other' }]);
    expect(withClass([hero], { ...hero, feats: [hero.feats[0]] }, 'rogue').feats).toBeUndefined();
  });
});

describe('number fields', () => {
  it('take a typed number only while it is a whole one in range', () => {
    expect(wholeIn('12', 1, 20)).toBe(12);
    for (const raw of ['', ' ', '0', '21', '2.5', 'x']) expect(wholeIn(raw, 1, 20)).toBeNull();
  });

  it('are put into range when they are left, or back when empty', () => {
    expect(clampWhole('99', 1, 20, 5)).toBe(20);
    expect(clampWhole('0', 1, 20, 5)).toBe(1);
    expect(clampWhole('', 1, 20, 5)).toBe(5);
  });
});

describe('words of the fight', () => {
  it('writes small challenge ratings as fractions', () => {
    expect([crText(0.125), crText(0.25), crText(5), crText(0), crText(null)]).toEqual([
      '1/8',
      '1/4',
      '5',
      '0',
      '—',
    ]);
  });

  it('takes only what the chosen way needs', () => {
    expect(fightOf(DEFAULT_FIGHT)).toEqual({
      kind: 'difficulty',
      difficulty: 'moderate',
      percent: 0,
      shape: 'mixed',
    });
    expect(fightOf({ ...DEFAULT_FIGHT, mode: 'monsters' })).toEqual({
      kind: 'monsters',
      picks: [],
    });
  });
});

describe('moving a character', () => {
  const party = addHero(addHero(addHero([], 'rogue', 5), 'bard', 5), 'monk', 5);
  const names = (heroes: readonly { name: string }[]) => heroes.map((h) => h.name);

  it('swaps it with its neighbour', () => {
    expect(names(moveHero(party, party[1], -1))).toEqual(['Bard 1', 'Rogue 1', 'Monk 1']);
    expect(names(moveHero(party, party[1], 1))).toEqual(['Rogue 1', 'Monk 1', 'Bard 1']);
  });

  it('leaves the order where there is no further place or no such character', () => {
    expect(moveHero(party, party[0], -1)).toEqual(party);
    expect(moveHero(party, party[2], 1)).toEqual(party);
    expect(moveHero(party, { ...party[0], id: 99 }, 1)).toEqual(party);
  });
});

describe('the species of a character', () => {
  const human = {
    ...addHero([], 'fighter', 5)[0],
    species: { species: 'human' },
    feats: [{ feat: 'alert', from: 'species' as const }],
  };

  it('goes with their copies', () => {
    const copy = copyHero([human], human)[1];
    expect(copy.species).toEqual(human.species);
    expect(copy.feats).toEqual(human.feats);
  });

  it('stays theirs with another class, with the feat that being human gave', () => {
    const wizard = withClass([human], human, 'wizard');
    expect(wizard).toMatchObject({ species: human.species, feats: human.feats });
  });
});
