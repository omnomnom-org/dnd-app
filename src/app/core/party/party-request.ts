import { FieldError } from './party-errors';
import {
  Challenge,
  Enemy,
  Fight,
  Hero,
  MAX_MONSTERS,
  Member,
  SimulateRequest,
} from './party.model';

/**
 * The only thing the page checks itself before it asks: what is empty. All other
 * rules are the simulator's.
 */
export function findProblem(heroes: readonly Hero[], fight: Fight): FieldError | null {
  const party = (message: string) => ({ field: 'party', message });
  const enemies = (message: string) => ({ field: 'enemies', message });
  if (heroes.length === 0) return party('Add a character first.');
  if (heroes.some((hero) => hero.name.trim() === '')) {
    return party('Every character needs a name.');
  }
  if (fight.kind === 'monsters') {
    if (fight.picks.length === 0) return enemies('Pick at least one monster.');
    if (fight.picks.reduce((sum, pick) => sum + pick.count, 0) > MAX_MONSTERS) {
      return enemies(`Pick ${MAX_MONSTERS} monsters or fewer.`);
    }
  }
  return null;
}

// No `id`: the simulator numbers heroes by their place, so the same party meets
// the same dice.
function member(hero: Hero): Member {
  return {
    type: 'build',
    level: hero.level,
    name: hero.name.trim(),
    role: hero.role,
    genome: { classSlug: hero.classSlug },
    ...(hero.spells && { spells: [hero.spells] }),
  };
}

/** `enemies`, when given, replaces the challenge of the fight: see party-steps.ts. */
export function buildRequest(
  heroes: readonly Hero[],
  fight: Fight,
  step: { runs: number; seed: number },
  enemies: readonly Enemy[] | null = null,
): SimulateRequest {
  const base = { party: heroes.map(member), runs: step.runs, seed: step.seed };
  if (enemies) return { ...base, enemies: [...enemies] };
  if (fight.kind === 'monsters') {
    return {
      ...base,
      enemies: fight.picks.map((pick) => ({ monsterSlug: pick.slug, count: pick.count })),
    };
  }
  const challenge: Challenge =
    fight.kind === 'cr'
      ? { cr: fight.cr, shape: fight.shape }
      : { difficulty: fight.difficulty, percent: fight.percent, shape: fight.shape };
  return { ...base, challenge };
}
