import { describe, expect, it } from 'vitest';
import { RoundEvent, Story } from '../core/party/party-story';
import { CourseView, courseView } from './course-words';
import { cardsOf } from './story-say';
import { Told } from './story-words';

const hero = (name: string, className = 'Rogue') => ({
  name,
  className,
  level: 3,
  standing: 1,
  alive: 1,
});
const foe = (slug: string, name: string, count: number) => ({
  slug,
  name,
  count,
  node: { fallen: 0, ofKind: [] } as never,
});
const told = {
  runs: 100,
  monsters: [foe('ogre', 'Ogre', 4), foe('wyvern', 'Wyvern', 1)],
} as unknown as Told;
const cards = cardsOf(told, [hero('Bo'), hero('', 'Wizard')]);

const row = (what: string, who: string, fights: number, round = 1, deed = ''): RoundEvent => ({
  what,
  who,
  deed,
  round,
  fights,
});
const ending = (
  won: Record<number, number>,
  lost: Record<number, number> = {},
  undecided: Record<number, number> = {},
  max = Math.max(...[won, lost, undecided].flatMap((e) => Object.keys(e).map(Number))),
): Pick<Story, 'endedIn' | 'rounds'> => ({
  endedIn: { won, lost, undecided },
  rounds: { sum: 0, min: 1, max },
});
const long = ending({ 9: 100 });
const view = (rows: RoundEvent[], end = long, runs = 100) => courseView(rows, end, runs, cards)!;
const said = ({ rounds }: CourseView, i: number) =>
  [...rounds[i].first, ...rounds[i].more].map((line) => line.said);

describe('what happened most often, in words', () => {
  it.each([
    ['wentDown', 'hero', '', 'Bo went down to 0 Hit Points.'],
    ['wentDown', 'hero-2', '', 'The Wizard went down to 0 Hit Points.'],
    ['killed', 'hero', '', 'Bo was killed.'],
    ['broughtBackUp', 'hero', '', 'Bo was brought back up from 0 Hit Points.'],
    ['lostTurn', 'hero', '', 'Bo lost their turn.'],
    ['lostTurn', 'wyvern', '', 'The Wyvern lost its turn.'],
    ['lostTurn', 'ogre', '', 'One Ogre lost its turn.'],
    ['oneBroughtDown', 'ogre', '', 'One Ogre was brought down.'],
    ['lastBroughtDown', 'ogre', '', 'The last Ogre was brought down.'],
    ['lastBroughtDown', 'wyvern', '', 'The Wyvern was brought down.'],
    ['bigDeed', 'ogre', 'Web', 'One Ogre used Web.'],
    ['bigDeed', 'hero-2', 'Sleep', 'The Wizard used Sleep.'],
    ['hurtAllStanding', 'wyvern', 'Roar', 'Roar of the Wyvern hurt every hero still standing.'],
    ['hurtAllStanding', 'ogre', 'Stomp', 'Stomp of one Ogre hurt every hero still standing.'],
  ])('says %s of %s', (what, who, deed, sentence) => {
    expect(said(view([row(what, who, 40, 1, deed)]), 0)).toEqual([sentence]);
  });

  it('tells nothing of one monster alone twice, nor what it cannot name', () => {
    const rows = [
      row('wentDown', 'hero', 40),
      row('oneBroughtDown', 'wyvern', 40),
      row('bigDeed', 'hero', 40),
      row('hurtAllStanding', 'wyvern', 40),
      row('later', 'hero', 40),
      // Names that every object has are no rows either.
      row('constructor', 'hero', 40),
      row('toString', 'hero', 40),
      row('killed', 'nobody', 40),
    ];
    expect(said(view(rows), 0)).toEqual(['Bo went down to 0 Hit Points.']);
  });

  it('puts who took the first turn, and who was down before theirs, at the start', () => {
    const found = view([
      row('firstTurn', 'ogre', 30),
      row('downBeforeFirstTurn', 'hero', 26),
      row('downBeforeFirstTurn', 'hero-2', 25, 2),
      row('wentDown', 'hero', 50),
    ]);
    expect(found.rounds[0].title).toBe('At the start');
    expect(said(found, 0)).toEqual([
      'One Ogre took the first turn.',
      'Bo was down before their first turn.',
    ]);
    expect(said(found, 1)).toEqual(['Bo went down to 0 Hit Points.']);
    expect(said(found, 2)).toEqual(['The Wizard was down before their first turn.']);
    // Without either there is no such block.
    expect(view([row('wentDown', 'hero', 50)]).rounds[0].title).toBe('Round 1');
  });

  it('tells a line from one fight in four on, with its count', () => {
    const found = view([row('wentDown', 'hero', 25), row('killed', 'hero', 24)]);
    expect(found.rounds[0].first).toEqual([
      { said: 'Bo went down to 0 Hit Points.', count: '25 of 100', width: 0.25 },
    ]);
  });

  it('keeps six lines of a round open, the most frequent first, and folds the rest', () => {
    const rows = ['wentDown', 'killed', 'broughtBackUp', 'lostTurn']
      .flatMap((what, i) => [row(what, 'hero', 90 - 2 * i), row(what, 'hero-2', 89 - 2 * i)])
      .reverse();
    const [first] = view(rows).rounds;
    expect(first.first.map((line) => line.count)).toEqual(
      [90, 89, 88, 87, 86, 85].map((n) => `${n} of 100`),
    );
    expect(first.more.map((line) => line.count)).toEqual(['84 of 100', '83 of 100']);
    expect(first.open).toBe(true);
  });

  it('unfolds only the first round and the start', () => {
    const found = view([row('firstTurn', 'hero', 30), row('killed', 'hero', 30, 2)]);
    expect(found.rounds.map((round) => round.open).slice(0, 3)).toEqual([true, true, false]);
  });

  it('says how the fights ended from the count of endings', () => {
    const found = view([row('ended', '', 99)], ending({ 1: 30 }, { 2: 25 }, { 3: 45 }));
    expect(said(found, 0)).toEqual(['The fight ended: the party won.']);
    expect(said(found, 1)).toEqual(['The fight ended: the party lost.']);
    expect(said(found, 2)).toEqual(['The fight was stopped, still undecided.']);
    expect(found.rounds.map((round) => round.title)).toEqual([
      'Round 1',
      'Round 2 · 70 of 100 fights',
      'Round 3 · 45 of 100 fights',
    ]);
    expect(found.after).toBe('');
  });

  it('goes on until three fights in four are over', () => {
    const rows = [row('killed', 'hero', 40)];
    expect(view(rows, ending({ 1: 75, 2: 25 })).rounds).toHaveLength(1);
    const two = view(rows, ending({ 1: 74, 5: 26 }));
    expect(two.rounds).toHaveLength(5);
    expect(view(rows, ending({ 2: 75, 5: 25 })).after).toBe(
      'After round 2, 25 of 100 fights were still going.',
    );
  });

  it('tells six rounds at most, and says how many fights went on', () => {
    const rows = [row('killed', 'hero', 40)];
    const found = view(rows, ending({ 20: 100 }));
    expect(found.rounds).toHaveLength(6);
    expect(found.after).toBe('After round 6, 100 of 100 fights were still going.');
    expect(view(rows, ending({ 2: 100 })).after).toBe('');
    expect(view(rows, ending({ 6: 499 }, { 9: 1 }), 500).after).toBe(
      'After round 6, 1 of 500 fights was still going.',
    );
  });

  it('holds its words for one fight', () => {
    const found = view([row('killed', 'hero', 1)], ending({ 8: 1 }), 1);
    expect(found.intro).toMatch(
      /^Only one fight is counted, so each line is something that happened/,
    );
    expect(found.intro).not.toMatch(/one fight in four|1 fights/);
    expect(found.rounds[1].title).toBe('Round 2');
    expect(found.after).toBe('After round 6, the fight was still going.');
    expect(found.rounds[0].first[0].count).toBe('1 of 1');
  });

  it('says that the lines are counted one by one', () => {
    expect(view([row('killed', 'hero', 40)]).intro).toContain(
      'in how many of the 100 fights it happened in that round, if that was one in four or more.',
    );
    expect(view([row('killed', 'hero', 40)]).intro).toContain(
      'The lines are counted one by one: no one fight need have had them all.',
    );
  });

  it('is nothing where there is no line to tell', () => {
    expect(courseView([row('killed', 'hero', 24)], ending({ 9: 100 }), 100, cards)).toBeNull();
    expect(courseView([], ending({ 9: 100 }), 100, cards)).toBeNull();
  });

  it('never tells one thing after another', () => {
    const found = view([row('firstTurn', 'hero', 30), row('killed', 'hero', 40, 2)]);
    const all = JSON.stringify(found);
    expect(all).not.toMatch(/\bthen\b|after that|\bnext\b|later/i);
  });
});
