import { describe, expect, it } from 'vitest';
import { buildRequest } from './party-request';
import { PartyResult, readAnswer } from './party-result';
import {
  STEPS,
  fightsRequest,
  hasNextStep,
  laterEnemies,
  mergeResults,
  wasCounted,
} from './party-steps';
import { Fight, Hero } from './party.model';

function part(runs: number, wins: number, damage: number): PartyResult {
  return readAnswer({
    runs,
    winRate: { point: wins / runs },
    members: [
      {
        side: 'party',
        avgDamageDealt: damage,
        standingRate: wins / runs / 2,
        survivalRate: wins / runs,
      },
    ],
  })!;
}

describe('mergeResults', () => {
  it('gives for two halves what one whole gives', () => {
    // 100 fights: 70 won, 30.5 damage in the mean.
    const merged = mergeResults(part(40, 34, 38), part(60, 36, 25.5));
    const whole = part(100, 70, 30.5);
    expect(merged.runs).toBe(100);
    expect(merged.wins).toBe(whole.wins);
    expect(merged.members[0].damage).toBeCloseTo(whole.members[0].damage);
    expect(merged.members[0].standing).toBeCloseTo(whole.members[0].standing);
    expect(merged.members[0].alive).toBeCloseTo(whole.members[0].alive);
  });

  it('weights healing and prevented turns by the number of fights', () => {
    const [few, many] = [part(50, 25, 1), part(150, 75, 1)];
    few.members[0] = { ...few.members[0], healing: 40, prevented: 2 };
    many.members[0] = { ...many.members[0], healing: 20, prevented: 1 };
    const [member] = mergeResults(few, many).members;
    expect(member.healing).toBeCloseTo(25);
    expect(member.prevented).toBeCloseTo(1.25);
  });

  it('holds for all won and for none won', () => {
    expect(mergeResults(part(50, 50, 1), part(150, 150, 1)).wins).toBe(200);
    expect(mergeResults(part(50, 0, 1), part(150, 0, 1)).wins).toBe(0);
  });

  it('keeps what the first answer said about the fight and the heroes', () => {
    const first = part(50, 25, 1);
    first.fight.sameAsUnchanged = true;
    first.members[0].maxHp = 52;
    const merged = mergeResults(first, part(150, 75, 1));
    expect(merged.fight.sameAsUnchanged).toBe(true);
    expect(merged.members[0].maxHp).toBe(52);
  });
});

describe('the fights to look at', () => {
  const heroes: Hero[] = [
    { id: 7, name: 'Wren', classSlug: 'cleric', role: 'buffer', level: 5 },
    { id: 9, name: '', classSlug: 'fighter', role: 'tank', level: 5 },
  ];
  const picked: Fight = {
    kind: 'monsters',
    picks: [{ slug: 'troll', name: 'Troll', cr: 5, count: 2 }],
  };
  const challenge: Fight = {
    kind: 'difficulty',
    difficulty: 'low',
    percent: 0,
    shape: 'mixed',
  };
  const picks = [
    { seed: 2, run: 11 },
    { seed: 3, run: 62 },
  ];

  it('are asked for in one request: one run, the first pick’s seed, and no story', () => {
    expect(fightsRequest(heroes, picked, part(500, 1, 1), picks)).toEqual({
      party: buildRequest(heroes, picked, STEPS[0]).party,
      enemies: [{ monsterSlug: 'troll', count: 2 }],
      runs: 1,
      seed: 2,
      story: false,
      storyFights: picks,
    });
  });

  it('are fought against the monsters that the first answer found for a challenge', () => {
    const result = part(500, 1, 1);
    result.fight.enemies = [{ slug: 'ogre', name: 'Ogre', cr: 2, count: 3 }];
    const body = fightsRequest(heroes, challenge, result, picks);
    expect(body.enemies).toEqual([{ monsterSlug: 'ogre', count: 3 }]);
    expect(body).not.toHaveProperty('challenge');
  });

  it.each([
    ['the first of the first step', { seed: 1, run: 0, number: 1 }, true],
    ['the last of the first step', { seed: 1, run: 49, number: 50 }, true],
    ['one of the second step', { seed: 2, run: 11, number: 62 }, true],
    ['the last of all', { seed: 3, run: 299, number: 500 }, true],
    ['beyond its step', { seed: 1, run: 50, number: 51 }, false],
    ['numbered as another step’s', { seed: 3, run: 62, number: 63 }, false],
    ['of a seed that no step has', { seed: 4, run: 0, number: 1 }, false],
  ])('knows a counted fight: %s', (_, example, counted) => {
    const whole = { ...example, step: 0, rounds: 5, fights: 1 };
    expect(wasCounted(whole)).toBe(counted);
  });

  it('keep the rules’ version of the first answer', () => {
    const first = { ...part(50, 25, 1), rules: 7 };
    expect(mergeResults(first, { ...part(150, 75, 1), rules: 8 }).rules).toBe(7);
  });
});

describe('the steps', () => {
  it('are 50, 150 and 300 fights, each with its own seed', () => {
    expect(STEPS).toEqual([
      { runs: 50, seed: 1 },
      { runs: 150, seed: 2 },
      { runs: 300, seed: 3 },
    ]);
  });

  it('end after the third, or 45 seconds after the first answer', () => {
    expect(hasNextStep(0, 0)).toBe(true);
    expect(hasNextStep(1, 44_999)).toBe(true);
    expect(hasNextStep(1, 45_000)).toBe(false);
    expect(hasNextStep(2, 0)).toBe(false);
  });

  it('send on the monsters the first answer found, or those picked', () => {
    const first = part(50, 25, 1);
    const challenge = {
      kind: 'difficulty',
      difficulty: 'low',
      percent: 0,
      shape: 'mixed',
    } as const;
    expect(laterEnemies(challenge, first)).toBeNull();
    first.fight.enemies = [{ slug: 'ogre', name: 'Ogre', cr: 2, count: 2 }];
    expect(laterEnemies(challenge, first)).toEqual([{ monsterSlug: 'ogre', count: 2 }]);
    expect(laterEnemies({ kind: 'cr', cr: 5, shape: 'single' }, first)).toEqual([
      { monsterSlug: 'ogre', count: 2 },
    ]);
    expect(
      laterEnemies(
        { kind: 'monsters', picks: [{ slug: 'wolf', name: 'Wolf', cr: 0.25, count: 4 }] },
        first,
      ),
    ).toEqual([{ monsterSlug: 'wolf', count: 4 }]);
  });
});
