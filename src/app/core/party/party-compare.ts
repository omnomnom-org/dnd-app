// The better fights set against the worse ones, by what the simulator counts of
// them (`facts`). Compared is only what nobody chose: who acted first (`before`),
// and of the fights with an opening whether it worked (`landed`, `caught2`). Which
// opening somebody chose (`open`) depends on how the fight stands, so it is not
// compared: it is only what those two are a share of. A difference is kept only
// where it is large, and larger than chance alone would give among all that were
// looked at.

import { Fact, Facts, LADDER_STEPS } from './party-story';

/** A share of a group counts where the thing could happen in this many of its fights. */
export const LEAST = 30;
/** Fifteen points, said in whole fights so that no rounding decides. */
const MIN_POINTS = 15;
const ALPHA = 0.05;
/** The first row of the ladder that the party did not win. */
const NOT_WON = 3;
/** What is shown at most: lines of one side of "who acted first", creatures, openings of each. */
const MOST_FIRST = 3;
const MOST_CREATURES = 4;
const MOST_OPENINGS = 2;

const logs = [0];
function logFactorial(n: number): number {
  while (logs.length <= n) logs.push(logs[logs.length - 1] + Math.log(logs.length));
  return logs[n];
}
const logChoose = (n: number, k: number) => logFactorial(n) - logFactorial(k) - logFactorial(n - k);

/** Fisher's exact test of the table [[a, b], [c, d]], two-sided. */
export function fisher(a: number, b: number, c: number, d: number): number {
  const [first, second, column] = [a + b, c + d, a + c];
  const chance = (x: number) =>
    Math.exp(
      logChoose(first, x) + logChoose(second, column - x) - logChoose(first + second, column),
    );
  const seen = chance(a) * (1 + 1e-9);
  let sum = 0;
  for (let x = Math.max(0, column - second); x <= Math.min(first, column); x++) {
    const p = chance(x);
    if (p <= seen) sum += p;
  }
  return Math.min(1, sum);
}

/** Holm: of all that were tested, those that are still there once each test is paid for. */
export function holm<T extends { p: number }>(tests: readonly T[]): T[] {
  const sorted = [...tests].sort((a, b) => a.p - b.p);
  const end = sorted.findIndex((test, i) => test.p > ALPHA / (sorted.length - i));
  return end < 0 ? sorted : sorted.slice(0, end);
}

const total = (list: readonly number[]) => list.reduce((sum, n) => sum + n, 0);

/**
 * Where the ladder is cut into the better and the worse fights, as the first row
 * of the worse: won against not won when both hold enough fights, else wherever
 * the smaller group is largest, else nowhere.
 */
export function cutOf(ladder: readonly number[]): number | null {
  const smaller = (cut: number) => Math.min(total(ladder.slice(0, cut)), total(ladder.slice(cut)));
  if (smaller(NOT_WON) >= LEAST) return NOT_WON;
  const cuts = Array.from({ length: LADDER_STEPS - 1 }, (_, i) => i + 1);
  const best = cuts.reduce((a, b) => (smaller(b) > smaller(a) ? b : a));
  return smaller(best) >= LEAST ? best : null;
}

/** In how many fights of a group something was so, of those in which it could be. */
export interface Share {
  n: number;
  of: number;
}

export interface Contrast {
  fact: Fact;
  better: Share;
  worse: Share;
  p: number;
}

const apart = ({ better, worse }: Contrast) => better.n / better.of - worse.n / worse.of;
const byDifference = (a: Contrast, b: Contrast) =>
  Math.abs(apart(b)) - Math.abs(apart(a)) || a.p - b.p;

const keyOf = ({ a, b }: Fact) => JSON.stringify([a, b]);

/** What a compared fact is a share of, row by row of the ladder. */
function wholes({ list }: Facts, ladder: readonly number[]) {
  const openings = new Map(list.filter((f) => f.kind === 'open').map((f) => [keyOf(f), f.n]));
  return (fact: Fact): readonly number[] =>
    fact.kind === 'before' ? ladder : openings.get(keyOf(fact))!;
}

/** The facts that set the two groups apart, the furthest apart first. */
export function contrasts(facts: Facts, ladder: readonly number[], cut: number): Contrast[] {
  const wholeOf = wholes(facts, ladder);
  // What is not compared is not tested either, so Holm does not pay for `open`.
  const compared = facts.list.filter((fact) => fact.kind !== 'open');
  const tested = compared.flatMap((fact) => {
    const whole = wholeOf(fact);
    const better = { n: total(fact.n.slice(0, cut)), of: total(whole.slice(0, cut)) };
    const worse = { n: total(fact.n.slice(cut)), of: total(whole.slice(cut)) };
    const [held, fights] = [better.n + worse.n, better.of + worse.of];
    // Too few fights to say, or the same in none or all of them: nothing to test.
    if (Math.min(better.of, worse.of) < LEAST || !held || held === fights) return [];
    const p = fisher(better.n, better.of - better.n, worse.n, worse.of - worse.n);
    return [{ fact, better, worse, p }];
  });
  return holm(tested)
    .filter(
      ({ better, worse }) =>
        Math.abs(better.n * worse.of - worse.n * better.of) * 100 >=
        MIN_POINTS * better.of * worse.of,
    )
    .sort(byDifference);
}

export interface Comparison {
  cut: number;
  /** Fights in each group. */
  better: number;
  worse: number;
  /** Who acted first: what was seen more often in the better, and in the worse fights. */
  first: { better: Contrast[]; worse: Contrast[] };
  /**
   * By creature, of each of its openings `landed` or `caught2` of the fights with that
   * opening, whichever differs more; only what worked more often when its own side did
   * better.
   */
  worked: { node: string; list: Contrast[] }[];
  /** Whether an opening differed enough and is left out for running against its own side. */
  backwards: boolean;
}

/** One for each hero, and a few for each side. */
function firstOf(kept: readonly Contrast[]): Comparison['first'] {
  const before = kept.filter((c) => c.fact.kind === 'before');
  const one = before.filter((c, i) => before.findIndex((other) => other.fact.a === c.fact.a) === i);
  const side = (sign: number) => one.filter((c) => apart(c) * sign > 0).slice(0, MOST_FIRST);
  return { better: side(1), worse: side(-1) };
}

/** The simulator numbers the heroes' nodes `hero`, `hero-2`, …; a monster's is its slug. */
const isHero = (node: string) => /^hero(-\d+)?$/.test(node);

/** Whether an opening worked more often when the side of who made it did better. */
const forItsSide = (c: Contrast) => apart(c) * (isHero(c.fact.a) ? 1 : -1) > 0;

function workedOf(openings: readonly Contrast[]): Comparison['worked'] {
  // The furthest apart come first: so come the creatures, and each one's openings.
  const creatures = new Map<string, Map<string, Contrast>>();
  // How often an opening works depends on how the fight stood (a Fireball catches one foe where
  // another spell already holds the rest), so one that runs against its own side is not told.
  for (const contrast of openings.filter(forItsSide)) {
    const { a, b } = contrast.fact;
    const deeds = creatures.get(a) ?? new Map<string, Contrast>();
    creatures.set(a, deeds.set(b, deeds.get(b) ?? contrast));
  }
  return [...creatures]
    .slice(0, MOST_CREATURES)
    .map(([node, deeds]) => ({ node, list: [...deeds.values()].slice(0, MOST_OPENINGS) }));
}

/** `null` where the fights do not split into two groups large enough. */
export function compare(facts: Facts, ladder: readonly number[]): Comparison | null {
  const cut = cutOf(ladder);
  if (cut === null) return null;
  const kept = contrasts(facts, ladder, cut);
  const openings = kept.filter((c) => c.fact.kind !== 'before');
  return {
    cut,
    better: total(ladder.slice(0, cut)),
    worse: total(ladder.slice(cut)),
    first: firstOf(kept),
    worked: workedOf(openings),
    backwards: !openings.every(forItsSide),
  };
}
