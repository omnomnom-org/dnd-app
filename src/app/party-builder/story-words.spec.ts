import { describe, expect, it } from 'vitest';
import { StoryNode, mergeStories, readStory } from '../core/party/party-story';
import { chanceOf, shareSaid } from '../core/party/party-result';
import { CLOSE_150, CLOSE_300, CLOSE_50 } from '../core/party/party-story.fixture';
import {
  Monster,
  courseTiles,
  endings,
  endingsSaid,
  fateSaid,
  monsterSaid,
  tellStory,
  turnBar,
  turnsSaid,
} from './story-words';
import { decimal } from './story-say';

/** The 500 fights of a real play: four heroes against a Young Black Dragon and a Wyvern. */
const close = mergeStories(
  mergeStories(readStory(CLOSE_50, 50, 30), readStory(CLOSE_150, 150, 79)),
  readStory(CLOSE_300, 300, 164),
)!;
const foes = [
  { slug: 'young-black-dragon', name: 'Young Black Dragon', count: 1 },
  { slug: 'wyvern', name: 'Wyvern', count: 1 },
];

const node = (counts: Partial<StoryNode> = {}): StoryNode => ({
  ...Object.fromEntries(Object.keys(close.nodes['hero']).map((field) => [field, 0])),
  ...(counts as StoryNode),
});
const monster = (count: number, counts: Partial<StoryNode>): Monster => ({
  slug: 'ogre',
  name: 'Ogre',
  count,
  node: node(counts),
});

describe('tellStory', () => {
  it('gives each hero the counts of their place, and each kind of monster its own', () => {
    const told = tellStory(close, 500, 4, foes)!;
    expect(told.heroes).toEqual([
      close.nodes['hero'],
      close.nodes['hero-2'],
      close.nodes['hero-3'],
      close.nodes['hero-4'],
    ]);
    expect(told.monsters.map((m) => [m.name, m.node])).toEqual([
      ['Young Black Dragon', close.nodes['young-black-dragon']],
      ['Wyvern', close.nodes['wyvern']],
    ]);
    expect([told.runs, told.ladder, told.rounds]).toEqual([500, close.ladder, close.rounds]);
  });

  it('puts two picks of one monster into one kind', () => {
    const twice = [foes[1], { ...foes[1], count: 2 }];
    expect(tellStory(close, 500, 1, twice)!.monsters).toEqual([
      { ...foes[1], count: 3, node: close.nodes['wyvern'] },
    ]);
  });

  it('tells nothing where anyone’s counts are missing', () => {
    expect(tellStory(close, 500, 5, foes)).toBeNull();
    expect(tellStory(close, 500, 4, [{ slug: 'ogre', name: 'Ogre', count: 1 }])).toBeNull();
    expect(tellStory(close, 500, 4, [])).toBeNull();
  });
});

describe('decimal', () => {
  it('gives one decimal, whole numbers from 100 on, and never 0.0 for what happened', () => {
    expect([0, 0.002, 0.05, 1, 18.828, 99.94, 100.4].map(decimal)).toEqual([
      '0.0',
      'under 0.1',
      '0.1',
      '1.0',
      '18.8',
      '99.9',
      '100',
    ]);
  });
});

describe('the share of the fights', () => {
  it.each([
    [75, '15%'],
    [33, '7%'],
    [38, '8%'],
    [490, '98%'],
    [495, '99%'],
    [1, 'less than 1%'],
    [2, 'less than 1%'],
    [3, '1%'],
    [497, '99%'],
    [498, 'more than 99%'],
    [499, 'more than 99%'],
    [500, '100%'],
    [0, '0%'],
  ])('of %i in 500 is %s', (fights, said) => {
    expect(shareSaid(fights, 500)).toBe(said);
  });

  it('gives each row its own, whatever the column then adds up to', () => {
    const rows = endings([1, 1, 1, 0, 497, 0], 500);
    expect(rows.map((row) => row.share)).toEqual([
      'less than 1%',
      'less than 1%',
      'less than 1%',
      '0%',
      '99%',
      '0%',
    ]);
    expect(endings([165, 165, 170, 0, 0, 0], 500).map((row) => row.share)).toEqual([
      '33%',
      '33%',
      '34%',
      '0%',
      '0%',
      '0%',
    ]);
    expect(endings([0, 0, 0, 0, 75, 425], 500)[4].share).toBe('15%');
  });

  it('is said as the headline says it', () => {
    for (let wins = 0; wins <= 500; wins++) {
      expect(shareSaid(wins, 500)).toBe(chanceOf(wins, 500).headline);
    }
    expect(shareSaid(10, 500)).toBe('2%');
  });
});

describe('how the fights ended', () => {
  const tags = (ladder: number[]) => endings(ladder, 500).map((row) => row.tags.join(', '));

  it('names the best, the worst and the most common', () => {
    expect(endingsSaid(close.ladder, 500)).toBe(
      'The best ending that happened was “Won, everybody standing”, in 175 of 500 fights. ' +
        'The worst was “Lost, somebody still alive”, in 227 of 500. ' +
        'The worst ending was also the most common.',
    );
    expect(tags(close.ladder)).toEqual(['best', '', '', '', 'worst, most common', '']);
    expect(endings(close.ladder, 500)[0]).toEqual({
      text: 'Won, everybody standing',
      fights: 175,
      share: '35%',
      tags: ['best'],
    });
  });

  it('says the best was the most common', () => {
    expect(endingsSaid([387, 39, 48, 0, 26, 0], 500)).toContain(
      'The best ending was also the most common.',
    );
  });

  it('names a most common ending that is neither', () => {
    expect(endingsSaid([1, 2, 0, 0, 1, 0], 4)).toBe(
      'The best ending that happened was “Won, everybody standing”, in 1 of 4 fights. ' +
        'The worst was “Lost, somebody still alive”, in 1 of 4. ' +
        'The most common was “Won, somebody down, nobody killed”, in 2 of 4.',
    );
  });

  it('calls the best of a party that never won the least bad', () => {
    expect(endingsSaid([0, 0, 0, 0, 471, 29], 500)).toBe(
      'The party won none of the 500 fights. The least bad ending was ' +
        '“Lost, somebody still alive”, in 471 of 500 fights. ' +
        'The worst was “Lost, everybody killed”, in 29 of 500. ' +
        'The least bad ending was also the most common.',
    );
    expect(tags([0, 0, 0, 0, 471, 29])).toEqual([
      '',
      '',
      '',
      '',
      'least bad, most common',
      'worst',
    ]);
  });

  it('counts fights that reached the round cap as not won', () => {
    expect(endingsSaid([0, 0, 0, 500, 0, 0], 500)).toBe(
      'The party won none of the 500 fights. The least bad ending was ' +
        '“Undecided after 50 rounds”, in 500 of 500 fights. Every fight ended this way.',
    );
  });

  it('says once that every fight was won the same way', () => {
    expect(endingsSaid([500, 0, 0, 0, 0, 0], 500)).toBe(
      'The best ending that happened was “Won, everybody standing”, in 500 of 500 fights. ' +
        'Every fight ended this way.',
    );
    expect(tags([500, 0, 0, 0, 0, 0])).toEqual(['best, most common', '', '', '', '', '']);
  });

  it('names all that are most common alike', () => {
    expect(endingsSaid([250, 0, 0, 0, 250, 0], 500)).toContain(
      'The most common were “Won, everybody standing” and “Lost, somebody still alive”, ' +
        'each in 250 of 500.',
    );
    expect(tags([250, 0, 0, 0, 250, 0])[4]).toBe('worst, most common');
  });
});

describe('the usual course of a fight', () => {
  it('averages over all fights', () => {
    expect(courseTiles(tellStory(close, 500, 4, foes)!)).toEqual([
      { label: 'Rounds in a fight', value: '6.2', note: 'shortest 2, longest 15' },
      {
        label: 'Turns in which the party acted',
        value: '18.8',
        note: 'of 22.6 turns that came to them',
      },
      { label: 'Monsters brought down', value: '1.3', note: 'of 2 in a fight' },
      {
        label: 'Party turns for each monster brought down',
        value: '14.8',
        note: 'turns acted, divided by monsters brought down',
      },
    ]);
  });

  it('counts each of the same monster', () => {
    const told = tellStory(close, 500, 1, [{ ...foes[1], count: 3 }])!;
    expect(courseTiles(told)[2].note).toBe('of 3 in a fight');
  });

  it('divides by no monster where none ever fell', () => {
    const told = tellStory(close, 500, 1, [foes[1]])!;
    const unhurt = { ...told, monsters: [monster(1, { acted: 500 })] };
    expect(courseTiles(unhurt).slice(2)).toEqual([
      { label: 'Monsters brought down', value: 'none', note: 'of 1 in a fight' },
      {
        label: 'Party turns for each monster brought down',
        value: 'none',
        note: 'No monster was brought down in any fight.',
      },
    ]);
  });
});

describe('a character’s turns', () => {
  it('names every kind that happened, and only those', () => {
    const hero = close.nodes['hero-2'];
    expect(turnBar(hero).map((part) => [part.mark, part.turns])).toEqual([
      ['attacked', 2140],
      ['helped', 78],
      ['other', 1],
      ['down', 526],
      ['dead', 42],
    ]);
    expect(turnsSaid(hero, 500)).toBe(
      '5.6 turns came to them in a fight: 4.3 attacked, 0.2 only helped a companion, ' +
        'under 0.1 did something else, 1.1 down at 0 Hit Points and 0.1 dead. ' +
        'They helped a companion in 2.6 of those turns in a fight, counting those in which they ' +
        'also attacked. They struck back in 0.1 of those turns in a fight.',
    );
  });

  it('says of lost turns, without saying who took them, and of never striking back', () => {
    expect(turnsSaid(node({ came: 50, lost: 50, helped: 0 }), 50)).toBe(
      '1.0 turns came to them in a fight: 1.0 lost the turn. They never struck back.',
    );
  });

  it('draws each kind with its own mark, as wide as its turns', () => {
    const all = node({ attacked: 1, helpedOnly: 2, other: 3, lost: 4, down: 5, dead: 6 });
    expect(turnBar(all).map((part) => [part.mark, part.turns])).toEqual([
      ['attacked', 1],
      ['helped', 2],
      ['other', 3],
      ['lost', 4],
      ['down', 5],
      ['dead', 6],
    ]);
  });

  it('counts help apart only where it came in turns that are attacks', () => {
    const only = turnsSaid(node({ came: 50, helpedOnly: 50, helped: 50 }), 50);
    expect(only).toContain('1.0 only helped a companion.');
    expect(only).not.toContain('They helped a companion');
  });

  it('says of a hero no turn came to that none did', () => {
    expect(turnsSaid(node(), 50)).toBe(
      'No turn came to them: every fight was over before one did.',
    );
    expect(turnBar(node())).toEqual([]);
  });

  it('counts the falls of a hero without calling any of them a death', () => {
    const said = fateSaid(close.nodes['hero'], 500);
    expect(said).toBe(
      'They went down in 459 of 500 fights, the first time on average in round 3.2. ' +
        'They brought down 0.3 monsters in a fight.',
    );
    expect(said).not.toContain('died');
  });

  it('gives the round of a single fall as it was', () => {
    expect(fateSaid(node({ wentDownFights: 1, firstDownRoundSum: 3 }), 500)).toBe(
      'They went down in 1 of 500 fights, first in round 3. They brought down no monster.',
    );
  });

  it('says of a hero who never fell just that', () => {
    expect(fateSaid(node({ broughtDown: 500 }), 500)).toBe(
      'They never went down. They brought down 1.0 monsters in a fight.',
    );
  });

  it('says first how often they fell before acting at all', () => {
    const early = node({ downBeforeFirstTurnFights: 1, wentDownFights: 2, firstDownRoundSum: 2 });
    expect(fateSaid(early, 50)).toBe(
      'In 1 of 50 fights they fell before their first action. ' +
        'They went down in 2 of 50 fights, the first time on average in round 1.0. ' +
        'They brought down no monster.',
    );
  });
});

describe('a monster’s part', () => {
  it('speaks of one as one', () => {
    expect(
      monsterSaid(monster(1, { acted: 100, lost: 50, wentDownFights: 1, fallen: 1 }), 50),
    ).toBe(
      'It acted in 2.0 turns in a fight and lost 1.0 turns. ' +
        'It was brought down in 1 of 50 fights.',
    );
    expect(monsterSaid(monster(1, { acted: 50 }), 50)).toBe(
      'It acted in 1.0 turns in a fight. It was never brought down.',
    );
    expect(monsterSaid(monster(1, {}), 50)).toBe('It never acted. It was never brought down.');
    expect(monsterSaid(monster(1, { wentDownFights: 50, fallen: 50 }), 50)).toBe(
      'It never acted. It was brought down in every fight.',
    );
  });

  it('sums several of a kind, and counts each that fell', () => {
    // Fallen in 40 fights, 90 monsters: the share of the 4 is the monsters', not the fights'.
    expect(monsterSaid(monster(4, { acted: 300, wentDownFights: 40, fallen: 90 }), 50)).toBe(
      'Together they acted in 6.0 turns in a fight. 1.8 of the 4 were brought down in a fight.',
    );
    expect(monsterSaid(monster(4, { lost: 25 }), 50)).toBe(
      'They never acted and lost 0.5 turns. ' + 'None of the 4 was brought down in any fight.',
    );
  });

  it('says of several that all fell in every fight just that', () => {
    expect(monsterSaid(monster(5, { acted: 50, fallen: 250 }), 50)).toBe(
      'Together they acted in 1.0 turns in a fight. All 5 were brought down in every fight.',
    );
    expect(monsterSaid(monster(5, { acted: 50, fallen: 249 }), 50)).toContain(
      '5.0 of the 5 were brought down in a fight.',
    );
  });
});
