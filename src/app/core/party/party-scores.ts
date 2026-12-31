// The ability scores of a character: what is in each of the ways, what of it is
// sent, and what the page says about it.

import { FieldError } from './party-errors';
import {
  ABILITIES,
  AbilityScores,
  Hero,
  MAX_SHEET_SCORE,
  MIN_SHEET_SCORE,
  Member,
  STANDARD_ARRAY,
  ScoreChoice,
  ScoreOrder,
  classOf,
  wholeIn,
} from './party.model';

export const NO_CHOICE: ScoreChoice = { way: 'role', sheet: ABILITIES.map(() => '') };

export const choiceOf = (hero: Hero): ScoreChoice => hero.scores ?? NO_CHOICE;

/** The order in which the hero's role would arrange six numbers. */
export function roleOrder({ classSlug, role }: Hero): ScoreOrder {
  return classOf(classSlug).orders[role]!;
}

export const arrayOrder = (hero: Hero): ScoreOrder => choiceOf(hero).order ?? roleOrder(hero);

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

/** "+4" or "−1", with a minus sign that is read aloud; '' while there is no score. */
export function modifierText(raw: string): string {
  const score = wholeIn(raw, MIN_SHEET_SCORE, MAX_SHEET_SCORE);
  if (score === null) return '';
  const modifier = Math.floor((score - 10) / 2);
  return modifier < 0 ? `−${-modifier}` : `+${modifier}`;
}

/** Asked before the page sends anything; `party[i]` as the simulator writes it. */
export function scoreProblem(heroes: readonly Hero[]): FieldError | null {
  for (const [index, hero] of heroes.entries()) {
    const { way, sheet } = choiceOf(hero);
    if (way !== 'sheet') continue;
    const ability = sheet.findIndex((raw, i) => sheetFault(raw, i) !== '');
    if (ability >= 0) {
      return {
        field: `party[${index}].abilityScores.${ABILITIES[ability].key}`,
        message: sheetFault(sheet[ability], ability),
      };
    }
  }
  return null;
}

const byAbility = (scores: readonly number[]): AbilityScores =>
  Object.fromEntries(ABILITIES.map(({ key }, i) => [key, scores[i]])) as AbilityScores;

/** What a member of the request holds for the scores: nothing while the role chooses. */
export function sentScores(hero: Hero): {
  abilityScores?: Member['abilityScores'];
  abilityAssignment?: number[];
} {
  const { way, sheet } = choiceOf(hero);
  if (way === 'array') return { abilityAssignment: [...arrayOrder(hero)] };
  if (way === 'sheet') return { abilityScores: byAbility(sheet.map(Number)) };
  return {};
}

const listed = (scores: readonly (number | string)[]) =>
  ABILITIES.map(({ key }, i) => `${key.toUpperCase()} ${scores[i]}`).join(', ');

/** The line that stands whether the choice is open or not. */
export function scoresLine(hero: Hero): string {
  const { way, sheet } = choiceOf(hero);
  if (way === 'array') {
    return `standard array, ${listed(arrayOrder(hero).map((place) => STANDARD_ARRAY[place]))}`;
  }
  if (way === 'sheet') {
    const complete = sheet.every((raw) => raw.trim() !== '');
    return `from the sheet, ${complete ? listed(sheet.map((raw) => raw.trim())) : 'not all filled in'}`;
  }
  return 'chosen by the role';
}

/** The ability that an error names, as `party[1].abilityScores.str` does. */
export function abilityAt(field: string): string | null {
  const match = /\.abilityScores\.([a-z]+)$/.exec(field);
  return ABILITIES.find(({ key }) => key === match?.[1])?.name ?? null;
}
