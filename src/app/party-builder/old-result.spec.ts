import { describe, expect, it } from 'vitest';
import { DEFAULT_FIGHT, FightSettings, Hero } from '../core/party/party.model';
import { listed, oldSentence, readyText } from './old-result';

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
