import { describe, expect, it } from 'vitest';

import { Example } from '../core/party/party-story';
import { cardsFor, readTold } from '../../dev/fight.harness';
import { picksFor } from './fight-picks';
import { aboutSaid, mapOf, namesOf, tabName } from './fight-words';

const pick = (step: number, run = 0, fights = 1): Example => ({
  step,
  seed: 1,
  run,
  rounds: 3,
  number: run + 1,
  fights,
});

describe('the fights to show', () => {
  const ladder = [10, 30, 0, 0, 40, 20];

  it('takes the most common ending, the best and the worst', () => {
    const examples = [pick(0, 1), pick(1, 2), pick(4, 3), pick(5, 4)];

    expect(picksFor({ ladder, examples }).map((one) => one.step)).toEqual([4, 0, 5]);
  });

  it('shows an ending that is two of these once', () => {
    const examples = [pick(0, 1), pick(1, 2)];

    expect(picksFor({ ladder: [90, 10, 0, 0, 0, 0], examples }).map((one) => one.step)).toEqual([
      0, 1,
    ]);
  });

  it('leaves out an ending no fight was named for, and a fight that was not counted', () => {
    const uncounted = { ...pick(5, 4), number: 400 };

    expect(picksFor({ ladder, examples: [pick(4, 3), uncounted] })).toEqual([pick(4, 3)]);
    expect(picksFor({ ladder })).toEqual([]);
  });

  it('says what each tab is', () => {
    expect(tabName(0, ladder)).toBe('Best ending');
    expect(tabName(4, ladder)).toBe('Most common ending');
    expect(tabName(5, ladder)).toBe('Worst ending');
    expect(tabName(0, [90, 10, 0, 0, 0, 0])).toBe('Best and most common ending');
    expect(tabName(3, [0, 0, 0, 10, 60, 30])).toBe('Least bad ending');
    expect(tabName(5, [0, 0, 0, 0, 0, 500])).toBe('Least bad and most common ending');
  });

  it('says what the fight is and how many ended as it did', () => {
    expect(aboutSaid(pick(4, 0, 40), ladder, 100)).toBe(
      'This is one single fight, not an average. It ended “Lost, somebody still alive” after 3 ' +
        'rounds. 40 of 100 fights ended that way. It was picked as a typical one: its length and ' +
        'the Hit Points left on both sides are near the middle.',
    );
  });

  it('does not call the only fight of an ending a typical one', () => {
    const said = aboutSaid({ ...pick(0), rounds: 1 }, [100, 0, 0, 0, 0, 0], 100);

    expect(said).toContain('after 1 round. All 100 fights ended that way.');
    expect(said).not.toContain('typical');
  });

  it('says an undecided fight was not ended', () => {
    const said = aboutSaid({ ...pick(3), rounds: 50 }, [0, 0, 0, 2, 98, 0], 100);

    expect(said).toContain('It was still undecided after 50 rounds. 2 of 100');
    expect(said).not.toContain('It ended');
  });
});

const CAST = `
hero     Wren   hero    30
enemy-0  Ogre   ogre    50
enemy-1  Ogre   ogre    50
enemy-2  Troll  troll   90
`;

function mapped(rounds: string, ending = 0) {
  const fight = readTold(CAST + rounds, ending);
  return mapOf(fight, cardsFor(fight));
}

describe('the road map of one fight', () => {
  const [table] = mapped(`
R1
enemy-0 other
enemy-1 attacked
  Club: hero -30 zero
hero down
enemy-2 helpedOnly
end hero 0 down, enemy-0 0 dead
R2
enemy-0 dead
hero down
end enemy-2 0 dead
`);
  const row = (name: string) => table.rows.find((one) => one.name === name)!;

  it('has a row for each hero and one for each kind of monster', () => {
    expect(table.rows.map((one) => one.name)).toEqual(['Wren', '2 × Ogre', 'Troll']);
    expect(table.rounds).toEqual([0, 1, 2]);
    expect(table.title).toBe('Start to round 2');
  });

  it('shows the Hit Points at the start', () => {
    expect(row('2 × Ogre').cells[0]).toEqual({
      sign: '',
      end: '',
      standing: 2,
      left: 100,
      said: '2 of 2 standing; 100 of 100 Hit Points',
    });
    expect(row('Wren').cells[0].said).toBe('30 of 30 Hit Points');
  });

  it('gives a row of several the first sign that goes for any, and counts who stands', () => {
    const cell = row('2 × Ogre').cells[1];

    expect(cell).toMatchObject({ sign: 'attacked', end: '', standing: 1, left: 50 });
    expect(cell.said).toBe(
      'the first Ogre did something else; the second Ogre attacked; 1 of 2 standing; ' +
        '50 of 100 Hit Points',
    );
  });

  it('shows how the round ended for one who no longer stood', () => {
    expect(row('Wren').cells[1]).toMatchObject({ sign: 'down', end: 'down', left: 0 });
    expect(row('Troll').cells[2]).toEqual({
      sign: '',
      end: 'dead',
      standing: null,
      left: 0,
      said: 'had no turn; brought down; 0 of 90 Hit Points',
    });
  });

  it('says so where a turn was taken and the hero then went down', () => {
    const [went] = mapped('R1\nhero attacked\nend hero 0 down\nR2\nhero down\nend hero 0 dead\n');
    const cells = went.rows[0].cells;

    expect(cells[1]).toMatchObject({ sign: 'attacked', end: 'down' });
    expect(cells[1].said).toBe(
      'attacked; down at 0 Hit Points at the end of the round; 0 of 30 Hit Points',
    );
    expect(cells[2]).toMatchObject({ sign: 'down', end: 'dead' });
    expect(cells[2].said).toContain('dead at the end of the round');
  });

  it('has one sign for one who was dead on their turn', () => {
    const [went] = mapped('R1\nhero dead\nend hero 0 dead\n');

    expect(went.rows[0].cells[1]).toMatchObject({ sign: 'dead', end: '' });
  });

  it('tells one who was down on their turn and stood again by the end of the round', () => {
    const [went] = mapped('R1\nhero down\nend hero 5 up\n');
    const cell = went.rows[0].cells[1];

    expect(cell).toMatchObject({ sign: 'down', end: '' });
    expect(cell.said).toBe(
      'was down at 0 Hit Points; up again at the end of the round; 5 of 30 Hit Points',
    );
  });

  it('numbers those of a kind by their place, not by how the number is spelt', () => {
    const fight = readTold(`
hero      Wren  hero  30
enemy-10  Ogre  ogre  50
enemy-9   Ogre  ogre  50
R1
enemy-10 other
enemy-9 attacked
`);
    const names = namesOf(fight.creatures, cardsFor(fight));
    const [table] = mapOf(fight, cardsFor(fight));

    expect(names.get('enemy-9')!.who).toBe('the first Ogre');
    expect(names.get('enemy-10')!.who).toBe('the second Ogre');
    expect(table.rows[1].cells[1].said).toMatch(
      /^the first Ogre attacked; the second Ogre did something else;/,
    );
  });

  it('calls a monster that was no longer up on its turn brought down', () => {
    expect(row('2 × Ogre').cells[2].said).toBe(
      'the first Ogre was brought down; 1 of 2 standing; 50 of 100 Hit Points',
    );
  });

  it('goes on in another table after twelve rounds', () => {
    const tables = mapped('R1\nhero other\n' + 'R2\nhero other\n'.repeat(24));

    expect(tables.map((one) => one.title)).toEqual([
      'Start to round 12',
      'Rounds 13 to 24',
      'Round 25',
    ]);
    expect(tables.map((one) => one.rows[0].cells.length)).toEqual([13, 12, 1]);
    expect(tables[1].rounds[0]).toBe(13);
  });
});
