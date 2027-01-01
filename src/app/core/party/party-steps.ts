// How one play is cut into requests, and how their answers are put together.
// The whole scheme stands in this file.

import { MemberResult, PartyResult } from './party-result';
import { buildRequest } from './party-request';
import { Example, mergeStories } from './party-story';
import { Enemy, Fight, Hero, SimulateRequest } from './party.model';

// Fixed sizes and seeds: the same party gives the same numbers for the same
// number of fights, and a changed party meets the same dice.
export const STEPS = [
  { runs: 50, seed: 1 },
  { runs: 150, seed: 2 },
  { runs: 300, seed: 3 },
] as const;

/** After a step, no further one is started this long after the first answer. */
export const STOP_AFTER_MS = 45_000;

export function hasNextStep(index: number, sinceFirstAnswerMs: number): boolean {
  return index + 1 < STEPS.length && sinceFirstAnswerMs < STOP_AFTER_MS;
}

/**
 * The monsters the later steps fight: those picked, or those the first answer
 * found for the challenge. `null` when the answer names none, so that nothing
 * different is mixed into the result.
 */
export function laterEnemies(fight: Fight, first: PartyResult): Enemy[] | null {
  const enemies =
    fight.kind === 'monsters'
      ? fight.picks.map((pick) => ({ monsterSlug: pick.slug, count: pick.count }))
      : first.fight.enemies.map((enemy) => ({ monsterSlug: enemy.slug, count: enemy.count }));
  return enemies.length ? enemies : null;
}

/** Whether the fight an answer names is one of those counted: a step's seed, in that step's place. */
export function wasCounted({ seed, run, number }: Example): boolean {
  let before = 0;
  for (const step of STEPS) {
    if (step.seed === seed) return run < step.runs && number === before + run + 1;
    before += step.runs;
  }
  return false;
}

/**
 * The one request that plays fights again, round by round, with what was played then.
 * Each fight is played under its own seed, which stands for the request's.
 */
export function fightsRequest(
  heroes: readonly Hero[],
  fight: Fight,
  result: PartyResult,
  picks: readonly Pick<Example, 'seed' | 'run'>[],
): SimulateRequest {
  const step = { runs: 1, seed: picks[0].seed };
  return {
    ...buildRequest(heroes, fight, step, laterEnemies(fight, result)),
    story: false,
    storyFights: picks.map(({ seed, run }) => ({ seed, run })),
  };
}

/**
 * Wins add up, means are weighted by the number of fights. What does not come
 * from counting (the fight, the heroes' gear and notes) is the first answer's.
 */
export function mergeResults(first: PartyResult, next: PartyResult): PartyResult {
  const runs = first.runs + next.runs;
  const mean = (a: number, b: number) => (a * first.runs + b * next.runs) / runs;
  return {
    runs,
    wins: first.wins + next.wins,
    fight: first.fight,
    rules: first.rules,
    story: mergeStories(first.story, next.story),
    members: first.members.map((member, i): MemberResult => {
      const other = next.members[i] ?? member;
      return {
        ...member,
        damage: mean(member.damage, other.damage),
        healing: mean(member.healing, other.healing),
        prevented: mean(member.prevented, other.prevented),
        standing: mean(member.standing, other.standing),
        alive: mean(member.alive, other.alive),
      };
    }),
  };
}
