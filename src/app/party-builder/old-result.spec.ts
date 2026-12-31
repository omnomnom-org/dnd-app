import { describe, expect, it } from 'vitest';
import { DEFAULT_FIGHT, FightSettings, Hero } from '../core/party/party.model';
import {
  betweenFights,
  changedSince,
  changesNote,
  listed,
  namedChange,
  oldSentence,
  readyText,
} from './old-result';

const hero = (id: number, name: string, change: Partial<Hero> = {}): Hero => ({
  id,
  name,
  classSlug: 'rogue',
  role: 'burst',
  level: 5,
  ...change,
});
const wren = hero(1, 'Wren');
const odile = hero(2, 'Odile');
const fight = (change: Partial<FightSettings> = {}): FightSettings => ({
  ...DEFAULT_FIGHT,
  ...change,
});
const then = { heroes: [wren, odile], fight: fight() };

describe('the sentence of an old result', () => {
  it('says nothing while the form is as it was played', () => {
    expect(oldSentence(then, { heroes: [{ ...wren }, odile], fight: fight() })).toBe('');
  });

  it('says nothing of a new name', () => {
    expect(oldSentence(then, { heroes: [hero(1, 'Robin'), odile], fight: fight() })).toBe('');
  });

  it.each([
    [[hero(1, 'Wren', { level: 6 }), odile], 'Wren'],
    [[hero(1, 'Wren', { level: 6 }), hero(2, '', { role: 'tank' })], 'Wren and A character'],
  ])('names who is played differently', (heroes, who) => {
    expect(oldSentence(then, { heroes, fight: fight() })).toBe(
      `This fight was played before you changed ${who}.`,
    );
  });

  it.each([
    ['another order', { heroes: [odile, wren], fight: fight() }],
    ['one more', { heroes: [wren, odile, hero(3, 'Mira')], fight: fight() }],
    ['one less', { heroes: [wren], fight: fight() }],
    ['another fight', { heroes: [wren, odile], fight: fight({ difficulty: 'high' }) }],
    [
      'a change and another fight',
      { heroes: [hero(1, 'Wren', { level: 6 }), odile], fight: fight({ percent: 10 }) },
    ],
  ])('speaks of the party or the fight after %s', (_what, now) => {
    expect(oldSentence(then, now)).toBe(
      'This fight was played before you changed the party or the fight.',
    );
  });

  it('lists names as a sentence does', () => {
    expect(listed(['Wren', 'Odile', 'Mira'])).toBe('Wren, Odile and Mira');
  });
});

describe('what the bar says before a play', () => {
  it.each([
    [fight(), '2 characters against a moderate fight.'],
    [fight({ difficulty: 'high', percent: 20 }), '2 characters against a high fight, 20% harder.'],
    [fight({ percent: -10 }), '2 characters against a moderate fight, 10% easier.'],
    [fight({ mode: 'cr', cr: 0.25 }), '2 characters against Challenge Rating 1/4.'],
    [fight({ mode: 'monsters' }), '2 characters against no monsters yet.'],
    [
      fight({
        mode: 'monsters',
        picks: [
          { slug: 'ogre', name: 'Ogre', cr: 2, count: 3 },
          { slug: 'troll', name: 'Troll', cr: 5, count: 1 },
        ],
      }),
      '2 characters against 3 × Ogre and 1 × Troll.',
    ],
  ])('names the fight', (settings, sentence) => {
    expect(readyText([wren, odile], settings)).toBe(sentence);
  });

  it('names up to three kinds of monsters, and counts them from four on', () => {
    const picks = ['Ogre', 'Troll', 'Wolf', 'Skeleton'].map((name, i) => ({
      slug: name.toLowerCase(),
      name,
      cr: 1,
      count: i + 1,
    }));
    const against = (kinds: number) =>
      readyText([wren], fight({ mode: 'monsters', picks: picks.slice(0, kinds) }));
    expect(against(3)).toBe('1 character against 1 × Ogre, 2 × Troll and 3 × Wolf.');
    expect(against(4)).toBe('1 character against 10 monsters.');
  });

  it('counts one character, and asks for the first', () => {
    expect(readyText([wren], fight())).toBe('1 character against a moderate fight.');
    expect(readyText([], fight())).toBe('Add a character first.');
  });
});

describe('namedChange', () => {
  const heroes = [hero(2, ' Wren ')];

  it('says whose change it was, unless the words name them', () => {
    expect(namedChange({ text: 'Level 6.', heroId: 2 }, heroes)).toBe('Wren: Level 6.');
    expect(namedChange({ text: 'Wren is added.', heroId: 2 }, heroes)).toBe('Wren is added.');
    expect(namedChange({ text: 'The party is cleared.' }, heroes)).toBe('The party is cleared.');
  });
});

describe('what was changed between two fights', () => {
  const steps = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((text) => ({ text }));
  const asked = (changes: readonly { text: string }[], party = [wren, odile], rereads = 0) => ({
    heroes: party,
    fight: fight(),
    changes,
    rereads,
  });
  const since = (then: readonly { text: string }[], now: readonly { text: string }[]) =>
    changedSince(asked(then), asked(now), [], 5);

  it('says the steps made after the fight before, the newest five at most', () => {
    expect(since(steps.slice(0, 2), steps.slice(0, 4))).toEqual(['three', 'four']);
    expect(since([], steps)).toEqual(['three', 'four', 'five', 'six', 'seven']);
  });

  it('leaves out the count of the party, which may not be so any more', () => {
    expect(since([], [{ text: 'Wren is added. 3 of 6.' }])).toEqual(['Wren is added.']);
  });

  it('says none of them once a step from then has been undone', () => {
    expect(since(steps.slice(0, 3), [...steps.slice(0, 2), steps[4]])).toEqual([]);
  });

  it('says of an old result the last three steps, one after another', () => {
    const said = changesNote(asked(steps.slice(0, 1)), asked(steps.slice(0, 5)));
    expect(said).toBe('three four five');
  });

  it('says of an old result whom the form changed, where the steps do not tell it', () => {
    const up = { ...wren, level: 6 };
    expect(changesNote(asked(steps.slice(0, 3)), asked([], [up, odile]))).toBe('You changed Wren.');
  });

  it('says none of them once the party has been read in from another tab', () => {
    const up = { ...wren, level: 6 };
    // Without a step from before, all that stands now would pass for what was changed.
    const after = asked(steps.slice(0, 1), [up, odile], 1);
    expect(changesNote(asked([]), after)).toBe('You changed Wren.');
    expect(betweenFights(asked([]), after, [up, odile])).toEqual({
      changes: [],
      otherwise: 'The fight before was played before you changed Wren.',
    });
  });

  it('falls back on the sentence of whom the form changed, without steps', () => {
    const up = { ...wren, level: 6 };
    expect(betweenFights(asked(steps.slice(0, 3)), asked([], [up, odile]), [up, odile])).toEqual({
      changes: [],
      otherwise: 'The fight before was played before you changed Wren.',
    });
  });

  it('says that nothing was changed where nothing was', () => {
    expect(betweenFights(asked(steps), asked(steps), [wren, odile])).toEqual({
      changes: [],
      otherwise: 'You changed nothing in between.',
    });
  });
});
