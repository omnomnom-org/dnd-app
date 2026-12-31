import { describe, expect, it } from 'vitest';
import { buildRequest, findProblem } from './party-request';
import { Fight, Hero } from './party.model';

const hero: Hero = {
  id: 7,
  name: ' Rogue 1 ',
  classSlug: 'rogue',
  role: 'burst',
  level: 5,
};
const byDifficulty: Fight = {
  kind: 'difficulty',
  difficulty: 'moderate',
  percent: 25,
  shape: 'mixed',
};
const byName: Fight = {
  kind: 'monsters',
  picks: [{ slug: 'troll', name: 'Troll', cr: 5, count: 2 }],
};
const step = { runs: 50, seed: 1 };

describe('buildRequest', () => {
  it('sends a member with level, name and role, and no id', () => {
    expect(buildRequest([hero], byDifficulty, step).party).toEqual([
      {
        type: 'build',
        level: 5,
        name: 'Rogue 1',
        role: 'burst',
        genome: { classSlug: 'rogue' },
      },
    ]);
  });

  // The Function refuses everything else at the top, a `level` too.
  it.each([
    ['a challenge', byDifficulty, null, ['challenge', 'party', 'runs', 'seed']],
    ['picked monsters', byName, null, ['enemies', 'party', 'runs', 'seed']],
    [
      'the monsters of an earlier step',
      byDifficulty,
      [{ monsterSlug: 'ogre', count: 1 }],
      ['enemies', 'party', 'runs', 'seed'],
    ],
  ])('has only the allowed fields at the top with %s', (_, fight, enemies, keys) => {
    expect(Object.keys(buildRequest([hero], fight, step, enemies)).sort()).toEqual(keys);
  });

  it('sends the challenge, or the picked monsters', () => {
    expect(buildRequest([hero], byDifficulty, step).challenge).toEqual({
      difficulty: 'moderate',
      percent: 25,
      shape: 'mixed',
    });
    expect(buildRequest([hero], byName, step).enemies).toEqual([
      { monsterSlug: 'troll', count: 2 },
    ]);
  });
});

describe('findProblem', () => {
  it('accepts a named party and a fight', () => {
    expect(findProblem([hero], byDifficulty)).toBeNull();
    expect(findProblem([hero], byName)).toBeNull();
  });

  it('names what is missing, and where', () => {
    expect(findProblem([], byDifficulty)).toEqual({
      field: 'party',
      message: 'Add a character first.',
    });
    expect(findProblem([{ ...hero, name: '  ' }], byDifficulty)).toEqual({
      field: 'party',
      message: 'Every character needs a name.',
    });
    expect(findProblem([hero], { kind: 'monsters', picks: [] })).toEqual({
      field: 'enemies',
      message: 'Pick at least one monster.',
    });
  });

  it('allows 30 monsters and not 31', () => {
    const of = (count: number): Fight => ({
      kind: 'monsters',
      picks: [{ slug: 'wolf', name: 'Wolf', cr: 0.25, count }],
    });
    expect(findProblem([hero], of(30))).toBeNull();
    expect(findProblem([hero], of(31))?.message).toBe('Pick 30 monsters or fewer.');
  });
});
