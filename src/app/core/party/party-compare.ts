// The better fights set against the worse ones, by what the simulator counts of
// them (`facts`). A difference is kept only where it is large, and larger than
// chance alone would give among all that were looked at.

import { Fact, Facts, LADDER_STEPS } from './party-story';

/** A share of a group counts where the thing could happen in this many of its fights. */
export const LEAST = 30;
/** Fifteen points, said in whole fights so that no rounding decides. */
const MIN_POINTS = 15;
const ALPHA = 0.05;
/** The first row of the ladder that the party did not win. */
const NOT_WON = 3;
/** What is shown at most: sides of "who acted first", creatures, openings of each. */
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

/** What each kind of fact is a share of, row by row of the ladder. */
function wholes({ list, firstTurn }: Facts, ladder: readonly number[]) {
  const openings = new Map(list.filter((f) => f.kind === 'open').map((f) => [keyOf(f), f.n]));
  return (fact: Fact): readonly number[] => {
    if (fact.kind === 'before') return ladder;
    return fact.kind === 'open' ? firstTurn[fact.a] : openings.get(keyOf(fact))!;
  };
}

/** The facts that set the two groups apart, the furthest apart first. */
export function contrasts(facts: Facts, ladder: readonly number[], cut: number): Contrast[] {
  const wholeOf = wholes(facts, ladder);
  const tested = facts.list.flatMap((fact) => {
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

/** An opening of a creature: how often it was taken, and what it did then. */
export interface Opening {
  deed: string;
  open?: Contrast;
  /** `landed` or `caught2` of the fights with this opening, whichever differs more. */
  outcome?: Contrast;
}

export interface Comparison {
  cut: number;
  /** Fights in each group. */
  better: number;
  worse: number;
  /** Who acted first: what was seen more often in the better, and in the worse fights. */
  first: { better: Contrast[]; worse: Contrast[] };
  openings: { node: string; list: Opening[] }[];
}

const same = (a: Share, b: Share) => a.n === b.n && a.of === b.of;
const rest = (a: Share, b: Share) => a.n + b.n === a.of && a.of === b.of;
/** Whether the second says nothing that the first did not: it, or all but it. */
const saysTheSame = (a: Contrast, b: Contrast) =>
  (same(a.better, b.better) && same(a.worse, b.worse)) ||
  (rest(a.better, b.better) && rest(a.worse, b.worse));

// Openings that both differ by 15 points and leave out at most one fight in
// twenty between them are one thing said forwards and backwards.
const nearlyAll = (a: Share, b: Share) => a.of === b.of && (a.n + b.n) * 20 >= a.of * 19;
const filled = (a: Contrast, b: Contrast) =>
  nearlyAll(a.better, b.better) && nearlyAll(a.worse, b.worse);

const held = ({ better, worse }: Contrast) => better.n + worse.n;

const commoner = (a: Contrast, b: Contrast) =>
  held(a) > held(b) || (held(a) === held(b) && a.fact.b < b.fact.b);

// Who acted first is settled before an opening is, and stays. Of two openings of
// one creature that are each other's complement, the more common one stays.
function openingsLeft(kept: readonly Contrast[], first: readonly Contrast[]): Contrast[] {
  const open = kept.filter((c) => c.fact.kind === 'open');
  const twice = (c: Contrast) =>
    first.some((shown) => saysTheSame(shown, c)) ||
    open.some((other) => other.fact.a === c.fact.a && commoner(other, c) && filled(other, c));
  return open.filter((c) => !twice(c));
}

/** One for each hero, and a few for each side. */
function firstOf(kept: readonly Contrast[]): Comparison['first'] {
  const before = kept.filter((c) => c.fact.kind === 'before');
  const one = before.filter((c, i) => before.findIndex((other) => other.fact.a === c.fact.a) === i);
  const side = (sign: number) => one.filter((c) => apart(c) * sign > 0).slice(0, MOST_FIRST);
  return { better: side(1), worse: side(-1) };
}

function creaturesOf(
  kept: readonly Contrast[],
  first: Comparison['first'],
): Comparison['openings'] {
  const open = openingsLeft(kept, [...first.better, ...first.worse]);
  const told = [...open, ...kept.filter((c) => c.fact.kind !== 'before' && c.fact.kind !== 'open')];
  // The furthest apart first: so come the creatures, and each one's openings.
  const creatures = new Map<string, Map<string, Opening>>();
  for (const contrast of [...told].sort(byDifference)) {
    const { a, b, kind } = contrast.fact;
    const deeds = creatures.get(a) ?? new Map<string, Opening>();
    const opening = deeds.get(b) ?? { deed: b };
    const part = kind === 'open' ? 'open' : 'outcome';
    creatures.set(a, deeds.set(b, { ...opening, [part]: opening[part] ?? contrast }));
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
  const first = firstOf(kept);
  return {
    cut,
    better: total(ladder.slice(0, cut)),
    worse: total(ladder.slice(cut)),
    first,
    openings: creaturesOf(kept, first),
  };
}
