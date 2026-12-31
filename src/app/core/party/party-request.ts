import { FieldError } from './party-errors';
import { sentFeats } from './party-feats';
import { scoreProblem, sentScores } from './party-scores';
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
 * The only things the page checks itself before it asks: what is empty, and the
 * scores somebody typed. All other rules are the simulator's.
 */
export function findProblem(heroes: readonly Hero[], fight: Fight): FieldError | null {
  const party = (message: string) => ({ field: 'party', message });
  if (heroes.length === 0) return party('Add a character first.');
  if (heroes.some((hero) => hero.name.trim() === '')) {
    return party('Every character needs a name.');
  }
  const scores = scoreProblem(heroes);
  return scores ?? fightProblem(fight);
}

/** The same for the fight alone, for a party that is not ready either. */
export function fightProblem(fight: Fight): FieldError | null {
  const enemies = (message: string) => ({ field: 'enemies', message });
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
  const { abilityScores, abilityAssignment, baseScores } = sentScores(hero);
  return {
    type: 'build',
    level: hero.level,
    name: hero.name.trim(),
    role: hero.role,
    genome: {
      classSlug: hero.classSlug,
      ...(abilityAssignment && { abilityAssignment }),
      ...(hero.weapon && { weaponName: hero.weapon }),
    },
    ...(abilityScores && { abilityScores }),
    ...(baseScores && { baseScores }),
    ...(hero.spells && { spells: [hero.spells] }),
    ...(hero.species && { species: hero.species }),
    ...sentFeats(hero),
    ...(hero.items?.length && { items: hero.items }),
  };
}

/** `enemies`, when given, replaces the challenge of the fight: see party-steps.ts. */
export function buildRequest(
  heroes: readonly Hero[],
  fight: Fight,
  step: { runs: number; seed: number },
  enemies: readonly Enemy[] | null = null,
): SimulateRequest {
  const base = { party: heroes.map(member), runs: step.runs, seed: step.seed, story: true };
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
