import { describe, expect, it } from 'vitest';
import { ACCEPTED_WEAPONS, ROLE_SCORES } from '../../../dev/scores.fixture';
import { buildRequest, findProblem } from './party-request';
import { copyHero, fillParty, withClass } from './party-roster';
import {
  abilityAt,
  modifierText,
  numbersOf,
  roleOrder,
  scoreProblem,
  scoresLine,
  sentScores,
  swapped,
} from './party-scores';
import {
  CLASSES,
  Hero,
  PartyRole,
  STANDARD_ARRAY,
  ScoreChoice,
  WEAPONS,
  classOf,
} from './party.model';

const ginger: Hero = { id: 1, name: 'Ginger', classSlug: 'fighter', role: 'tank', level: 5 };
const fight = {
  kind: 'monsters' as const,
  picks: [{ slug: 'ogre', name: 'Ogre', cr: 2, count: 1 }],
};
const SHEET = ['8', '18', '14', '10', '12', '10'];
const sheet = (values = SHEET): ScoreChoice => ({ way: 'sheet', sheet: values });
const byHand = (places: number[]) => ({ places, classSlug: 'fighter', role: 'tank' as const });
const array = (places?: number[]): ScoreChoice => ({
  way: 'array',
  sheet: SHEET,
  order: places && byHand(places),
});
const sent = (hero: Hero) => buildRequest([hero], fight, { runs: 50, seed: 1 }, undefined).party[0];

describe('the tables the simulator was asked for', () => {
  const pairs = CLASSES.flatMap((c) => c.roles.map((role) => `${c.slug} ${role}`));

  it('has an answer for every class and role of the page', () => {
    const byName = (a: string, b: string) => a.localeCompare(b);
    const asked = ROLE_SCORES.map(([slug, role]) => `${slug} ${role}`);
    expect(asked.sort(byName)).toEqual(pairs.sort(byName));
  });

  it.each(ROLE_SCORES)('arranges a %s %s as the simulator does', (classSlug, role, scores) => {
    // The simulator adds 2 to the highest and 1 to the second highest.
    const highest = [...scores].sort((a, b) => b - a);
    const base = scores.map((s) => (s === highest[0] ? s - 2 : s === highest[1] ? s - 1 : s));
    const order = roleOrder({ ...ginger, classSlug, role: role as PartyRole });
    expect(order.map((place) => STANDARD_ARRAY[place])).toEqual(base);
  });

  it('names for each class the weapons it is accepted with', () => {
    const named = CLASSES.map((c) => [c.slug, [...(c.weapons ?? [])]]);
    expect(Object.fromEntries(named)).toEqual(ACCEPTED_WEAPONS);
    expect(WEAPONS).toHaveLength(8);
  });
});

describe('swapped', () => {
  it('gives the old number to the ability that had the new one', () => {
    // Strength takes the 14 (place 1) that Constitution had.
    expect(swapped([0, 2, 1, 5, 3, 4], 0, 1)).toEqual([1, 2, 0, 5, 3, 4]);
  });

  it('changes nothing where the number stays', () => {
    expect(swapped([0, 2, 1, 5, 3, 4], 3, 5)).toEqual([0, 2, 1, 5, 3, 4]);
  });
});

describe('sentScores', () => {
  it('sends nothing while the role chooses, whatever was typed before', () => {
    expect(sentScores(ginger)).toEqual({});
    const chosen = { way: 'role' as const, sheet: SHEET, order: byHand([5, 4, 3, 2, 1, 0]) };
    expect(sentScores({ ...ginger, scores: chosen })).toEqual({});
  });

  it('sends the sheet as scores, to the last field of the request', () => {
    expect(sent({ ...ginger, scores: sheet() })).toEqual({
      type: 'build',
      level: 5,
      name: 'Ginger',
      role: 'tank',
      genome: { classSlug: 'fighter' },
      abilityScores: { str: 8, dex: 18, con: 14, int: 10, wis: 12, cha: 10 },
    });
  });

  it('sends the standard array in the role’s order until it is changed', () => {
    expect(sent({ ...ginger, scores: array() })).toEqual({
      type: 'build',
      level: 5,
      name: 'Ginger',
      role: 'tank',
      genome: { classSlug: 'fighter', abilityAssignment: [0, 2, 1, 5, 3, 4] },
    });
    expect(sent({ ...ginger, scores: array([1, 2, 0, 5, 3, 4]) }).genome).toEqual({
      classSlug: 'fighter',
      abilityAssignment: [1, 2, 0, 5, 3, 4],
    });
  });

  it('names a weapon only when somebody chose one', () => {
    expect(sent({ ...ginger, weapon: 'Rapier' }).genome).toEqual({
      classSlug: 'fighter',
      weaponName: 'Rapier',
    });
    expect(sent(ginger).genome).toEqual({ classSlug: 'fighter' });
  });
});

describe('scoreProblem', () => {
  const problem = (values: string[]) =>
    scoreProblem([ginger, { ...ginger, scores: sheet(values) }]);
  const with6th = (cha: string) => ['8', '18', '14', '10', '12', cha];

  it('lets six whole numbers from 1 to 30 pass', () => {
    expect(problem(['1', '30', '14', '10', '12', '10'])).toBeNull();
  });

  it('says which is missing, at which character', () => {
    expect(problem(with6th(''))).toEqual({
      field: 'party[1].abilityScores.cha',
      message: 'Charisma is missing.',
    });
  });

  it.each(['0', '31', '10.5', '-3', 'ten'])('refuses %s', (value) => {
    expect(problem([value, '10', '10', '10', '10', '10'])).toEqual({
      field: 'party[1].abilityScores.str',
      message: 'Strength must be a whole number from 1 to 30.',
    });
  });

  it('asks nothing of the sheet while another way is chosen', () => {
    const empty = ['', '', '', '', '', ''];
    expect(scoreProblem([{ ...ginger, scores: { way: 'array', sheet: empty } }])).toBeNull();
    expect(scoreProblem([{ ...ginger, scores: { way: 'role', sheet: empty } }])).toBeNull();
  });

  it('is asked before the page sends anything, after the names', () => {
    const hero = { ...ginger, scores: sheet(with6th('')) };
    expect(findProblem([hero], fight)!.message).toBe('Charisma is missing.');
    expect(findProblem([{ ...hero, name: ' ' }], fight)!.message).toBe(
      'Every character needs a name.',
    );
  });
});

describe('the words', () => {
  it('says what was chosen, with the numbers before anything is added', () => {
    expect(scoresLine(ginger)).toBe('chosen by the role');
    expect(scoresLine({ ...ginger, scores: sheet() })).toBe(
      'from the sheet, STR 8, DEX 18, CON 14, INT 10, WIS 12, CHA 10',
    );
    expect(
      scoresLine({ ...ginger, scores: sheet(['1e1', '007', '5.0', '10', ' 12 ', '41']) }),
    ).toBe('from the sheet, STR 10, DEX 7, CON 5, INT 10, WIS 12, CHA 41');
    expect(scoresLine({ ...ginger, scores: array() })).toBe(
      'standard array, STR 15, DEX 13, CON 14, INT 8, WIS 12, CHA 10',
    );
    expect(scoresLine({ ...ginger, scores: sheet(['8', '', '', '', '', '']) })).toBe(
      'from the sheet, not all filled in',
    );
  });

  it.each([
    ['1', '−5'],
    ['8', '−1'],
    ['9', '−1'],
    ['10', '+0'],
    ['11', '+0'],
    ['18', '+4'],
    ['30', '+10'],
    ['', ''],
    ['31', ''],
  ])('gives %s the modifier %s', (score, modifier) => {
    expect(modifierText(score)).toBe(modifier);
  });

  it('names the ability an error points at', () => {
    expect(abilityAt('party[1].abilityScores.str')).toBe('Strength');
    expect(abilityAt('party[1].abilityScores')).toBeNull();
    expect(abilityAt('party[1].abilityScores.luck')).toBeNull();
    expect(abilityAt('party[1].genome.weaponName')).toBeNull();
  });
});

describe('copies and another class', () => {
  const chosen: Hero = { ...ginger, scores: array([1, 2, 0, 5, 3, 4]), weapon: 'Rapier' };

  it('takes scores and weapon along', () => {
    for (const heroes of [copyHero([chosen], chosen), fillParty([chosen], chosen)]) {
      expect(heroes.at(-1)).toMatchObject({ scores: chosen.scores, weapon: 'Rapier' });
    }
  });

  it('keeps the scores, and the weapon where the new class can use it', () => {
    const paladin = withClass([chosen], chosen, 'paladin');
    expect(paladin).toMatchObject({ scores: chosen.scores, weapon: 'Rapier' });
    const wizard = withClass([chosen], chosen, 'wizard');
    expect(wizard.scores).toBe(chosen.scores);
    expect(wizard.weapon).toBeUndefined();
    expect(classOf('wizard').weapons).toBeUndefined();
    expect(withClass([chosen], { ...chosen, weapon: 'Longbow' }, 'rogue').weapon).toBeUndefined();
  });
});

describe('rolled numbers', () => {
  // Totals 14, 6, 18, 10, 3 and 14.
  const dice = [
    [6, 5, 3, 1],
    [2, 2, 2, 2],
    [6, 6, 6, 1],
    [4, 3, 3, 2],
    [1, 1, 1, 1],
    [5, 5, 4, 4],
  ];
  const own = ['9', '16', '14', '11', '12', '7'];
  const rolled = (more: Partial<ScoreChoice> = {}): Hero => ({
    ...ginger,
    scores: { way: 'rolled', sheet: SHEET, ...more },
  });

  it('are arranged from the highest down as the role would, and sent as base scores', () => {
    expect(numbersOf(rolled({ dice }))).toEqual([18, 14, 14, 10, 6, 3]);
    const member = sent(rolled({ dice, order: byHand([5, 4, 3, 2, 1, 0]) }));
    expect(member.baseScores).toEqual({ str: 18, dex: 14, con: 14, int: 3, wis: 10, cha: 6 });
    expect(member).not.toHaveProperty('abilityScores');
    expect(member.genome).toEqual({ classSlug: 'fighter' });
  });

  it('take the typed ones while those are chosen, and keep their own order by hand', () => {
    const hero = rolled({ dice, own, typed: true, rolledOrder: byHand([5, 4, 3, 2, 1, 0]) });
    expect(sent(hero).baseScores).toEqual({ str: 7, dex: 9, con: 11, int: 12, wis: 14, cha: 16 });
    expect(scoresLine(hero)).toBe('rolled, STR 7, DEX 9, CON 11, INT 12, WIS 14, CHA 16');
  });

  it('are asked for before the page sends anything', () => {
    const problem = (more: Partial<ScoreChoice>) => scoreProblem([rolled(more)]);
    expect(problem({})).toEqual({
      field: 'party[0].baseScores',
      message: 'Roll the dice or type in six numbers.',
    });
    expect(scoresLine(rolled())).toBe('rolled, no six numbers yet');
    expect(sentScores(rolled())).toEqual({});
    expect(problem({ dice })).toBeNull();
    expect(problem({ typed: true })?.message).toBe('Number 1 is missing.');
    for (const wrong of ['2', '19', '10.5']) {
      const typed = { typed: true, own: [...own.slice(0, 5), wrong] };
      expect(problem(typed)?.message).toBe('Number 6 must be a whole number from 3 to 18.');
      expect(numbersOf(rolled(typed))).toBeNull();
    }
    expect(problem({ typed: true, own: ['3', '18', '3', '18', '3', '18'] })).toBeNull();
  });

  it('names the ability of a refusal of the simulator', () => {
    expect(abilityAt('party[0].baseScores.str')).toBe('Strength');
    expect(abilityAt('party[0].baseScores')).toBeNull();
  });
});
