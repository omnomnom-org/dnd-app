// The ability scores of a character: what is in each of the ways, what of it is
// sent, and what the page says about it.

import { highestThree } from './dice';
import { FieldError } from './party-errors';
import {
  ABILITIES,
  AbilityScores,
  Hero,
  MAX_ROLLED_SCORE,
  MAX_SHEET_SCORE,
  MIN_ROLLED_SCORE,
  MIN_SHEET_SCORE,
  Member,
  STANDARD_ARRAY,
  ScoreChoice,
  ScoreOrder,
  ScoreWay,
  classOf,
  wholeIn,
} from './party.model';

export const NO_CHOICE: ScoreChoice = { way: 'role', sheet: ABILITIES.map(() => '') };

export const choiceOf = (hero: Hero): ScoreChoice => hero.scores ?? NO_CHOICE;

/** The order in which the hero's role would arrange six numbers. */
export function roleOrder({ classSlug, role }: Hero): ScoreOrder {
  return classOf(classSlug).orders[role]!;
}

/** The order somebody set by hand in the way that is chosen, if they did. */
export function handOrder(hero: Hero): ScoreOrder | undefined {
  const { way, order, rolledOrder } = choiceOf(hero);
  if (way === 'array') return order;
  return way === 'rolled' ? rolledOrder : undefined;
}

export const orderOf = (hero: Hero): ScoreOrder => handOrder(hero) ?? roleOrder(hero);

/** Each way of arranging keeps its own order; none means as the role would. */
export const orderChange = (way: ScoreWay, order?: ScoreOrder): Partial<ScoreChoice> =>
  way === 'rolled' ? { rolledOrder: order } : { order };

/** The six typed numbers in place of dice, '' where none is typed. */
export const ownOf = (hero: Hero): readonly string[] => choiceOf(hero).own ?? NO_CHOICE.sheet;

/** Gives an ability another number; the one that had it takes the old one. */
export function swapped(order: ScoreOrder, ability: number, place: number): number[] {
  return order.map((own, i) => {
    if (i === ability) return place;
    return own === place ? order[ability] : own;
  });
}

/** What is wrong with a typed score, or ''. */
export function scoreFault(raw: string, label: string, min: number, max: number): string {
  if (raw.trim() === '') return `${label} is missing.`;
  if (wholeIn(raw, min, max) === null) {
    return `${label} must be a whole number from ${min} to ${max}.`;
  }
  return '';
}

export const sheetFault = (raw: string, ability: number): string =>
  scoreFault(raw, ABILITIES[ability].name, MIN_SHEET_SCORE, MAX_SHEET_SCORE);

export const ownFault = (raw: string, place: number): string =>
  scoreFault(raw, `Number ${place + 1}`, MIN_ROLLED_SCORE, MAX_ROLLED_SCORE);

function rolledNumbers(hero: Hero): number[] | null {
  const { typed, dice } = choiceOf(hero);
  if (!typed) return dice?.map((four) => highestThree(four).total) ?? null;
  const own = ownOf(hero);
  return own.every((raw, i) => ownFault(raw, i) === '') ? own.map(Number) : null;
}

/** The six numbers there are to arrange, highest first; null until there are six. */
export function numbersOf(hero: Hero): readonly number[] | null {
  const { way } = choiceOf(hero);
  if (way === 'array') return STANDARD_ARRAY;
  return way === 'rolled' ? (rolledNumbers(hero)?.sort((a, b) => b - a) ?? null) : null;
}

/** Strength to Charisma as arranged, before the rules add anything. */
export function arrangedScores(hero: Hero): number[] | null {
  const numbers = numbersOf(hero);
  return numbers && orderOf(hero).map((place) => numbers[place]);
}

/** "+4" or "−1", with a minus sign that is read aloud; '' while there is no score. */
export function modifierText(raw: string): string {
  const score = wholeIn(raw, MIN_SHEET_SCORE, MAX_SHEET_SCORE);
  if (score === null) return '';
  const modifier = Math.floor((score - 10) / 2);
  return modifier < 0 ? `−${-modifier}` : `+${modifier}`;
}

function problemOf(hero: Hero): { part: string; message: string } | null {
  const { way, sheet, typed, dice } = choiceOf(hero);
  if (way === 'sheet') {
    const ability = sheet.findIndex((raw, i) => sheetFault(raw, i) !== '');
    if (ability < 0) return null;
    const part = `abilityScores.${ABILITIES[ability].key}`;
    return { part, message: sheetFault(sheet[ability], ability) };
  }
  if (way !== 'rolled') return null;
  if (typed) {
    const message = ownOf(hero).map(ownFault).find(Boolean);
    return message ? { part: 'baseScores', message } : null;
  }
  return dice ? null : { part: 'baseScores', message: 'Roll the dice or type in six numbers.' };
}

/** Asked before the page sends anything; `party[i]` as the simulator writes it. */
export function scoreProblem(heroes: readonly Hero[]): FieldError | null {
  for (const [index, hero] of heroes.entries()) {
    const problem = problemOf(hero);
    if (problem) return { field: `party[${index}].${problem.part}`, message: problem.message };
  }
  return null;
}

const byAbility = (scores: readonly number[]): AbilityScores =>
  Object.fromEntries(ABILITIES.map(({ key }, i) => [key, scores[i]])) as AbilityScores;

/** What a member of the request holds for the scores: nothing while the role chooses. */
export function sentScores(hero: Hero): {
  abilityScores?: Member['abilityScores'];
  abilityAssignment?: number[];
  baseScores?: Member['baseScores'];
} {
  const { way, sheet } = choiceOf(hero);
  if (way === 'array') return { abilityAssignment: [...orderOf(hero)] };
  if (way === 'rolled') {
    const scores = arrangedScores(hero);
    return scores ? { baseScores: byAbility(scores) } : {};
  }
  if (way === 'sheet') return { abilityScores: byAbility(sheet.map(Number)) };
  return {};
}

const listed = (scores: readonly (number | string)[]) =>
  ABILITIES.map(({ key }, i) => `${key.toUpperCase()} ${scores[i]}`).join(', ');

/** The line that stands whether the choice is open or not. */
export function scoresLine(hero: Hero): string {
  const { way, sheet } = choiceOf(hero);
  if (way === 'array') return `standard array, ${listed(arrangedScores(hero)!)}`;
  if (way === 'rolled') {
    const scores = arrangedScores(hero);
    return `rolled, ${scores ? listed(scores) : 'no six numbers yet'}`;
  }
  if (way === 'sheet') {
    const complete = sheet.every((raw) => raw.trim() !== '');
    return `from the sheet, ${complete ? listed(sheet.map((raw) => raw.trim())) : 'not all filled in'}`;
  }
  return 'chosen by the role';
}

/** The ability that an error names, as `party[1].abilityScores.str` does. */
export function abilityAt(field: string): string | null {
  const match = /\.(?:abilityScores|baseScores)\.([a-z]+)$/.exec(field);
  return ABILITIES.find(({ key }) => key === match?.[1])?.name ?? null;
}
