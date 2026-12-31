import { describe, expect, it } from 'vitest';
import { spellList } from '../../../dev/party.fixture';
import {
  Spell,
  SpellList,
  SpellView,
  castsSpells,
  changePick,
  countText,
  effectivePicks,
  gradeNote,
  nameOfSlug,
  overLimits,
  readSpellList,
  sectionsOf,
  sentHeroes,
  spellProblem,
  unfitting,
  withoutPick,
} from './party-spells';
import { CLASSES, Hero, SpellPicks } from './party.model';

const spell = (slug: string, level: number, over: Partial<Spell> = {}, grade = 'full'): Spell => ({
  slug,
  name: slug.replace(/-/g, ' '),
  level,
  lists: ['bard'],
  for: level ? ['prepared'] : ['cantrips'],
  grade,
  text: '',
  ...over,
});

const bard: SpellList = {
  classSlug: 'bard',
  level: 10,
  highestSlot: 5,
  allowed: { cantrips: 1, prepared: 2, magicalDiscoveries: 1, fromOtherLists: 1 },
  standard: { cantrips: ['mockery'], prepared: ['healing-word'], magicalDiscoveries: ['guidance'] },
  alwaysPrepared: ['power-word'],
  spells: [
    spell('mockery', 0),
    spell('prestidigitation', 0, {}, 'not-played'),
    spell('guidance', 0, { lists: ['cleric'], for: ['magicalDiscoveries'] }),
    spell('healing-word', 1),
    spell('sleep', 1, { for: ['prepared', 'magicalDiscoveries'] }, 'not-played'),
    spell('fireball', 3, { lists: ['wizard'], for: ['prepared', 'magicalDiscoveries'] }),
    spell('shield', 1, { lists: ['wizard'] }, 'partial'),
    spell('power-word', 5, { for: [] }, 'not-played'),
  ],
};

const view = (over: Partial<SpellView> = {}): SpellView => ({
  open: new Map(),
  pinned: new Set(),
  query: '',
  ...over,
});
const rowsOf = (list: SpellList, picks: SpellPicks, over: Partial<SpellView> = {}) =>
  sectionsOf(list, picks, view(over)).map((section) => ({
    id: section.id,
    chosen: section.chosen,
    allowed: section.allowed,
    behind: section.behind,
    shown: section.groups.flatMap((group) => group.rows.map((row) => row.slug)),
    more: section.more.flatMap((group) => group.rows.map((row) => row.slug)),
  }));

const hero = (spells?: SpellPicks, level = 10): Hero => ({
  id: 1,
  name: 'B',
  classSlug: 'bard',
  role: 'controller',
  level,
  ...(spells && { spells }),
});
const find = (slug: string) => bard.spells.find((s) => s.slug === slug);

describe('castsSpells', () => {
  it('is so for eight of the classes', () => {
    expect(CLASSES.filter((c) => !castsSpells(c.slug)).map((c) => c.slug)).toEqual([
      'barbarian',
      'fighter',
      'monk',
      'rogue',
    ]);
  });
});

describe('readSpellList', () => {
  it('reads the simulator’s answer', () => {
    const list = readSpellList(spellList('wizard', 5))!;
    expect(list.allowed).toEqual({
      cantrips: 4,
      prepared: 9,
      magicalDiscoveries: 0,
      fromOtherLists: 0,
    });
    expect(list.spells.find((s) => s.slug === 'fireball')).toMatchObject({
      name: 'Fireball',
      level: 3,
      for: ['prepared'],
    });
  });

  it('is nothing for an answer that is no spell list', () => {
    for (const body of [null, {}, { spells: [] }, { allowed: { prepared: 4 } }, 'x']) {
      expect(readSpellList(body)).toBeNull();
    }
  });
});

describe('what is played and sent', () => {
  it('is the standard list where nothing was picked, for every list the class has', () => {
    expect(effectivePicks(bard)).toEqual(bard.standard);
    expect(effectivePicks(bard, { prepared: [] })).toEqual({ ...bard.standard, prepared: [] });
  });

  it('leaves out a list the class does not have here', () => {
    const list = { ...bard, allowed: { ...bard.allowed, cantrips: 0, magicalDiscoveries: 0 } };
    expect(effectivePicks(list)).toEqual({ prepared: ['healing-word'] });
  });

  it('never names a spell that is always prepared', () => {
    expect(effectivePicks(bard, { prepared: ['power-word', 'sleep'] }).prepared).toEqual(['sleep']);
  });

  it('starts from the standard lists with the first tick', () => {
    expect(changePick(bard, undefined, 'prepared', 'sleep', true)).toEqual({
      ...bard.standard,
      prepared: ['healing-word', 'sleep'],
    });
    expect(changePick(bard, undefined, 'prepared', 'healing-word', false).prepared).toEqual([]);
  });

  it('keeps a list this level does not have, for the level that has it again', () => {
    const lower = { ...bard, allowed: { ...bard.allowed, magicalDiscoveries: 0 } };
    const picks = { prepared: [], magicalDiscoveries: ['fireball'] };
    expect(changePick(lower, picks, 'prepared', 'sleep', true).magicalDiscoveries).toEqual([
      'fireball',
    ]);
  });

  it('takes one pick out', () => {
    expect(withoutPick({ prepared: ['a', 'b'] }, 'prepared', 'a')).toEqual({ prepared: ['b'] });
    expect(withoutPick({ prepared: [] }, 'cantrips', 'a')).toEqual({ prepared: [], cantrips: [] });
  });

  it('completes the picks of the heroes whose list is loaded, and of nobody else', () => {
    const picked = hero({ prepared: ['sleep'] });
    const plain = hero();
    const [first, second] = sentHeroes([picked, plain], () => bard);
    expect(first.spells).toEqual({ ...bard.standard, prepared: ['sleep'] });
    expect(second).toBe(plain);
    expect(sentHeroes([picked], () => null)).toEqual([picked]);
  });
});

describe('what no longer fits', () => {
  const low: SpellList = {
    ...bard,
    level: 3,
    highestSlot: 2,
    allowed: { cantrips: 1, prepared: 2, magicalDiscoveries: 0, fromOtherLists: 0 },
    spells: bard.spells.filter((s) => s.level < 3 && s.lists.includes('bard')),
  };

  it('names each spell and says why', () => {
    const picks = {
      prepared: ['fireball', 'shield', 'gone', 'healing-word', 'power-word'],
      magicalDiscoveries: ['guidance'],
    };
    expect(unfitting(low, picks, find).map((u) => [u.key, u.message])).toEqual([
      ['prepared', 'fireball is a level 3 spell; a bard of level 3 has slots up to level 2'],
      ['prepared', 'shield is not a bard spell; a bard gets spells of other classes from level 6'],
      ['prepared', 'gone cannot be chosen at level 3'],
      ['magicalDiscoveries', 'guidance: there are no Magical Discoveries at level 3'],
    ]);
  });

  it('says why a bard below level 6 cannot keep a spell of another class', () => {
    const picks = { prepared: ['shield'], magicalDiscoveries: ['guidance'] };
    expect(unfitting(low, picks, find).map((u) => u.message)).toEqual([
      'shield is not a bard spell; a bard gets spells of other classes from level 6',
      'guidance: there are no Magical Discoveries at level 3',
    ]);
    const later = { ...low, level: 7, allowed: { ...low.allowed, magicalDiscoveries: 2 } };
    expect(unfitting(later, { prepared: ['shield'] }, find)[0].message).toBe(
      'shield cannot be chosen at level 7',
    );
  });

  it('says nothing of the standard lists', () => {
    expect(unfitting(bard, bard.standard, find)).toEqual([]);
  });
});

describe('the limits', () => {
  it('are those of the list, one sentence for each that is passed', () => {
    const picked = {
      cantrips: ['mockery', 'prestidigitation'],
      prepared: ['healing-word', 'fireball', 'shield'],
      magicalDiscoveries: ['guidance', 'sleep'],
    };
    expect(overLimits(bard, picked)).toEqual([
      '2 cantrips chosen, there is 1 place',
      '3 prepared spells chosen, there are 2 places',
      '2 spells from other classes chosen, there is 1 place',
      '2 Magical Discoveries chosen, there is 1 place',
    ]);
    expect(overLimits(bard, bard.standard)).toEqual([]);
  });

  it('say how far a count is over, and nothing about free places', () => {
    expect(countText({ chosen: 2, allowed: 4 })).toBe('2 of 4 chosen');
    expect(countText({ chosen: 5, allowed: 4 })).toBe('5 of 4 chosen, 1 too many');
  });

  it('stop the fight with the first reason, at its character', () => {
    const heroes = [hero(), hero({ prepared: ['healing-word', 'sleep', 'mockery'] })];
    expect(spellProblem(heroes, () => bard, find)).toEqual({
      field: 'party[1].spells[0]',
      message: 'mockery cannot be chosen at level 10',
    });
    expect(
      spellProblem([hero({ prepared: ['healing-word', 'sleep', 'shield'] })], () => bard, find),
    ).toEqual({
      field: 'party[0].spells[0]',
      message: '3 prepared spells chosen, there are 2 places',
    });
  });

  it('leave the fight to the simulator while the list is not loaded', () => {
    expect(spellProblem([hero({ prepared: ['x'] })], () => null, find)).toBeNull();
    expect(spellProblem([hero()], () => bard, find)).toBeNull();
  });
});

describe('what stands beside a spell', () => {
  it('reads a spell by its slug when no list knows it', () => {
    expect(nameOfSlug('cure-wounds')).toBe('Cure Wounds');
    expect(nameOfSlug('protection-from-evil-and-good')).toBe('Protection from Evil and Good');
    expect(nameOfSlug('fly')).toBe('Fly');
  });

  it('is nothing for one played in full, else why not', () => {
    const usual = 'The simulator does not play this spell yet.';
    expect(gradeNote('full', 'Played by its rules.')).toBe('');
    expect(gradeNote('not-played', usual)).toBe('Not played yet.');
    expect(gradeNote('not-played', '')).toBe('Not played yet.');
    expect(gradeNote('not-played', 'Rangers do not cast yet.')).toBe('Rangers do not cast yet.');
    expect(gradeNote('partial', 'Only from a level 1 slot.')).toBe('Only from a level 1 slot.');
  });
});

describe('the lists of the choice', () => {
  it('puts the spells it plays in front and counts the others behind', () => {
    expect(rowsOf(bard, bard.standard)).toEqual([
      { id: 'cantrips', chosen: 1, allowed: 1, behind: 1, shown: ['mockery'], more: [] },
      {
        id: 'prepared',
        chosen: 1,
        allowed: 2,
        behind: 1,
        shown: ['healing-word', 'power-word'],
        more: [],
      },
      { id: 'other', chosen: 0, allowed: 1, behind: 0, shown: ['shield', 'fireball'], more: [] },
      {
        id: 'discoveries',
        chosen: 1,
        allowed: 1,
        behind: 1,
        shown: ['guidance', 'fireball'],
        more: [],
      },
    ]);
  });

  it('keeps a grade it does not know behind the button', () => {
    const odd = {
      ...bard,
      spells: [...bard.spells, spell('wish', 1, {}, 'a-grade-of-tomorrow' as never)],
    };
    const prepared = rowsOf(odd, bard.standard)[1];
    expect(prepared.shown).not.toContain('wish');
    expect(prepared.behind).toBe(2);
  });

  it('keeps the number on the button, and every row where it is, when it opens', () => {
    const pinned = new Set(['sleep']);
    const closed = rowsOf(bard, bard.standard, { pinned })[1];
    const open = rowsOf(bard, bard.standard, {
      pinned,
      open: new Map([['prepared', pinned]]),
    })[1];
    expect(open.behind).toBe(closed.behind);
    expect(open.shown).toEqual(closed.shown);
    // Ticked after opening: it stays where it was ticked.
    const ticked = rowsOf(bard, bard.standard, {
      pinned: new Set(['sleep']),
      open: new Map([['prepared', new Set<string>()]]),
    })[1];
    expect(ticked).toMatchObject({ behind: 1, more: ['sleep'] });
  });

  it('makes the rows behind the button only when it is opened', () => {
    const open = rowsOf(bard, bard.standard, {
      open: new Map([['prepared', new Set<string>()]]),
    })[1];
    expect(open).toMatchObject({ behind: 1, more: ['sleep'] });
  });

  it('counts a spell of another class among the prepared ones too', () => {
    const sections = rowsOf(bard, { ...bard.standard, prepared: ['healing-word', 'fireball'] });
    expect(sections[1].chosen).toBe(2);
    expect(sections[2].chosen).toBe(1);
  });

  it('keeps a chosen spell it does not play in sight', () => {
    const picks = { ...bard.standard, prepared: ['sleep'] };
    const prepared = rowsOf(bard, picks, { pinned: new Set(['sleep']) })[1];
    expect(prepared).toMatchObject({ behind: 0, shown: ['healing-word', 'sleep', 'power-word'] });
  });

  it('offers a spell only once between discoveries and the rest', () => {
    const picks = { ...bard.standard, magicalDiscoveries: ['fireball'] };
    const sections = rowsOf(bard, picks);
    expect(sections[2].shown).toEqual(['shield']);
    const prepared = { ...bard.standard, prepared: ['fireball'] };
    expect(rowsOf(bard, prepared)[3].shown).toEqual(['guidance']);
  });

  it('shows everything a search finds, and only the lists that have it', () => {
    expect(rowsOf(bard, bard.standard, { query: ' SLE ' })).toEqual([
      expect.objectContaining({ id: 'prepared', behind: 0, shown: ['sleep'] }),
      expect.objectContaining({ id: 'discoveries', behind: 0, shown: ['sleep'] }),
    ]);
    expect(rowsOf(bard, bard.standard, { query: 'zzz' })).toEqual([]);
  });

  it('fixes what is always prepared, with its reason', () => {
    const [, prepared] = sectionsOf(bard, bard.standard, view());
    const row = prepared.groups.flatMap((g) => g.rows).find((r) => r.slug === 'power-word')!;
    expect(row).toMatchObject({
      checked: true,
      fixed: true,
      note: 'Always prepared, takes no place. Not played yet.',
    });
  });
});
