import { describe, expect, it } from 'vitest';
import { BIG_500, CLOSE_500 } from '../core/party/party-flows.fixture';
import { Flows, HpGroup, readStory } from '../core/party/party-story';
import { hpPanels, hpTiles, left } from './hp-words';
import { Told, tellStory } from './story-words';

const close = readStory(CLOSE_500, 500, 273)!;
const told = tellStory(close, 500, 4, [
  { slug: 'young-black-dragon', name: 'Young Black Dragon', count: 1 },
  { slug: 'wyvern', name: 'Wyvern', count: 1 },
])!;
const flows = close.flows!;
const none: HpGroup = { fights: 0, party: [], monsters: [] };

describe('hpTiles', () => {
  it('says what each side lost in an average fight, of what it has', () => {
    expect(hpTiles(told, flows)).toEqual([
      {
        label: 'Hit Points the party lost',
        value: '127',
        note: '84% of the 152 they have together',
      },
      {
        label: 'Hit Points the monsters lost',
        value: '210',
        note: '83% of the 254 they have together',
      },
    ]);
  });

  const alone = (hero: number, beast: number, max = { party: 30, monsters: 59 }, runs = 10) => {
    const one: Told = {
      ...told,
      runs,
      heroes: told.heroes.slice(0, 1),
      monsters: [{ ...told.monsters[0], count: 1 }],
    };
    const lost: Flows = { ...flows, hpMax: max, hpLost: { hero, 'young-black-dragon': beast } };
    return hpTiles(one, lost);
  };

  it('speaks of one hero and of one monster', () => {
    expect(alone(150, 590).map(({ label, note }) => [label, note])).toEqual([
      ['Hit Points the party lost', '50% of the 30 they have'],
      ['Hit Points the monster lost', '100% of the 59 it has'],
    ]);
  });

  it('says that healed Hit Points were lost again where more was lost than a side has', () => {
    expect(alone(450, 0)[0]).toEqual({
      label: 'Hit Points the party lost',
      value: '45.0',
      note: 'more than the 30 they have, because some were healed and lost again',
    });
  });

  it('does not call a number more than itself where rounding makes them read alike', () => {
    const [party] = alone(2004, 0, { party: 200, monsters: 59 });
    expect([party.value, party.note]).toEqual([
      '200',
      'a little more than the 200 they have, because some were healed and lost again',
    ]);
  });

  it('does not call a maximum below a hundred more than itself, written with its decimal', () => {
    // 10 510 in 500 fights is 21.02 each.
    const [party] = alone(10510, 0, { party: 21, monsters: 59 }, 500);
    expect([party.value, party.note]).toEqual([
      '21.0',
      'a little more than the 21 they have, because some were healed and lost again',
    ]);
  });

  it('says none and hardly any as they are', () => {
    const [party, monsters] = alone(0, 1, { party: 30, monsters: 5000 });
    expect([party.value, party.note]).toEqual(['0.0', '0% of the 30 they have']);
    expect([monsters.value, monsters.note]).toEqual(['0.1', 'less than 1% of the 5000 it has']);
  });
});

describe('hpPanels', () => {
  const panels = hpPanels(flows, close.endedIn);
  const ends = (side: 'party' | 'monsters') =>
    panels.map((panel) => [left(panel, side, 0).said, left(panel, side, panel.rounds).said]);

  it('makes a picture of the fights won and one of the fights lost', () => {
    expect(panels.map(({ title, fights }) => [title, fights])).toEqual([
      ['Fights won', 273],
      ['Fights lost', 227],
    ]);
    // 24 995 of 273 × 152 Hit Points, 394 of 273 × 254, and so on.
    expect(ends('party')).toEqual([
      ['100%', '61%'],
      ['100%', '1%'],
    ]);
    expect(ends('monsters')).toEqual([
      ['100%', '1%'],
      ['100%', '38%'],
    ]);
  });

  it('draws as far as nine fights in ten lasted', () => {
    expect(panels.map((panel) => panel.rounds)).toEqual([8, 8]);
  });

  it('draws no further than the tenth round', () => {
    const long = { ...close.endedIn, won: { 30: 273 } };
    expect(hpPanels(flows, long)[0].rounds).toBe(10);
  });

  it('draws a fight that is over in its first round', () => {
    const quick: Flows = {
      ...flows,
      hp: { ...flows.hp, won: { fights: 1, party: [152, 150], monsters: [254, 0] }, lost: none },
    };
    const [panel] = hpPanels(quick, { ...close.endedIn, won: { 1: 1 } });
    expect([panel.rounds, panel.half]).toEqual([
      1,
      'This one fight was over by the end of round 1.',
    ]);
  });

  it('keeps the last value of a course that ends before the picture does', () => {
    const [panel] = panels;
    expect(left(panel, 'monsters', 40).said).toBe(left(panel, 'monsters', 12).said);
  });

  it('says by which round half of the fights were over', () => {
    expect(panels.map((panel) => panel.half)).toEqual([
      'More than half of these fights were over by the end of round 7.',
      'More than half of these fights were over by the end of round 5.',
    ]);
    const even = { ...close.endedIn, won: { 10: 137, 9: 136 } };
    expect(hpPanels(flows, even)[0].half).toContain('round 10.');
  });

  it.each([
    ['half', { 3: 2, 7: 2 }, 'Half of these fights were over by the end of round 3.'],
    ['more', { 3: 3, 7: 1 }, 'More than half of these fights were over by the end of round 3.'],
    ['all', { 3: 1, 4: 3 }, 'All of these fights were over by the end of round 4.'],
  ])('says %s only where that many were over by then', (_, won, half) => {
    const four: Flows = {
      ...flows,
      hp: { ...flows.hp, won: { fights: 4, party: [608, 600], monsters: [1016, 0] }, lost: none },
    };
    expect(hpPanels(four, { ...close.endedIn, won })[0].half).toBe(half);
  });

  it('has a third picture only where fights were stopped undecided', () => {
    const stopped: Flows = {
      ...flows,
      hp: { ...flows.hp, undecided: { fights: 3, party: [456, 300], monsters: [762, 700] } },
    };
    const third = hpPanels(stopped, close.endedIn)[2];
    expect([third.title, third.half]).toEqual([
      'Fights undecided',
      'These fights were stopped after 50 rounds.',
    ]);
    stopped.hp.undecided.fights = 1;
    expect(hpPanels(stopped, close.endedIn)[2].half).toBe(
      'This one fight was stopped after 50 rounds.',
    );
  });

  it('has no picture of the fights lost where everybody won', () => {
    const all = readStory(BIG_500, 500, 474)!;
    const won: Flows = { ...all.flows!, hp: { ...all.flows!.hp, lost: none } };
    expect(hpPanels(won, all.endedIn).map((panel) => panel.key)).toEqual(['won']);
  });
});
