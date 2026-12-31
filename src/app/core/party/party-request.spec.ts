import { describe, expect, it } from 'vitest';
import { buildRequest, findProblem } from './party-request';
import { Challenge, Fight, Hero } from './party.model';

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
const byRating: Fight = { kind: 'cr', cr: 0.5, shape: 'pack' };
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

  it('sends the species with its choice, and the feat of a human only with a human', () => {
    const feats = [{ feat: 'alert', from: 'species' as const }];
    const member = (species?: Hero['species']) =>
      buildRequest([{ ...hero, species, feats }], byDifficulty, step).party[0];
    expect(member({ species: 'human' })).toMatchObject({ species: { species: 'human' }, feats });
    const elf = { species: 'elf', option: 'elven-lineage-drow' };
    expect(member(elf)).toMatchObject({ species: elf });
    expect(member(elf)).not.toHaveProperty('feats');
    expect(member()).not.toHaveProperty('species');
  });

  // The Function refuses everything else at the top, a `level` too.
  it.each([
    ['a challenge', byDifficulty, null, ['challenge', 'party', 'runs', 'seed', 'story']],
    ['a Challenge Rating', byRating, null, ['challenge', 'party', 'runs', 'seed', 'story']],
    ['picked monsters', byName, null, ['enemies', 'party', 'runs', 'seed', 'story']],
    [
      'the monsters of an earlier step',
      byDifficulty,
      [{ monsterSlug: 'ogre', count: 1 }],
      ['enemies', 'party', 'runs', 'seed', 'story'],
    ],
  ])('has only the allowed fields at the top with %s', (_, fight, enemies, keys) => {
    expect(Object.keys(buildRequest([hero], fight, step, enemies)).sort()).toEqual(keys);
  });

  it('asks for the story, with every step', () => {
    for (const given of [step, { runs: 300, seed: 3 }]) {
      expect(buildRequest([hero], byDifficulty, given).story).toBe(true);
    }
  });

  it('sends spell lists only for a character that picked some', () => {
    const picks = { cantrips: ['fire-bolt'], prepared: [] };
    const { party } = buildRequest([hero, { ...hero, id: 2, spells: picks }], byDifficulty, step);
    expect(party[0]).not.toHaveProperty('spells');
    expect(party[1].spells).toEqual([picks]);
  });

  it('sends the challenge, or the picked monsters', () => {
    expect(buildRequest([hero], byDifficulty, step).challenge).toEqual({
      difficulty: 'moderate',
      percent: 25,
      shape: 'mixed',
    });
    expect(buildRequest([hero], byRating, step).challenge).toStrictEqual({
      cr: 0.5,
      shape: 'pack',
    });
    expect(buildRequest([hero], byName, step).enemies).toEqual([
      { monsterSlug: 'troll', count: 2 },
    ]);
  });
});

// `npm run typecheck` fails if either line starts to compile.
describe('a challenge', () => {
  it('takes no percentage and no difficulty beside a Challenge Rating', () => {
    // @ts-expect-error the simulator refuses a percentage with a rating
    const percent: Challenge = { cr: 5, percent: 25, shape: 'single' };
    // @ts-expect-error exactly one of the two
    const difficulty: Challenge = { cr: 5, difficulty: 'low', shape: 'single' };
    expect([percent.cr, difficulty.cr]).toEqual([5, 5]);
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
