// A character's background and feats: the simulator's list for one class and
// level, and what the page makes of it. Texts and grades are always the list's.

import { arrangedScores, choiceOf, orderOf } from './party-scores';
import { ABILITIES, AbilityKey, BackgroundPick, FeatPick, Hero } from './party.model';
import { speciesFeat } from './party-species';
import { arr, num, obj, str } from './read-json';

export interface Feat {
  slug: string;
  name: string;
  /** origin, general, fighting_style or epic_boon. */
  category: string;
  /** Whether the class and level asked for can take it. */
  fits: boolean;
  /** The level from which anybody can take it. */
  minLevel: number;
  /** Whether one character can have it more than once. */
  repeatable: boolean;
  /** What it still asks of this class and level, or of the scores, in words. */
  needs?: string;
  /** What it raises: this many points among these abilities, no score above `most`. */
  raise?: { points: number; of: AbilityKey[]; most: number };
  /** What is chosen with it: `swap` or `list`. */
  choices: string[];
  grade: string;
  text: string;
}

export interface Background {
  slug: string;
  name: string;
  abilities: AbilityKey[];
  /** The feat that comes with it. */
  feat: string;
}

export interface FeatList {
  classSlug: string;
  level: number;
  /** The levels at which the class has given a feat by now. */
  slots: number[];
  feats: Feat[];
  backgrounds: Background[];
}

/** As many feats as the simulator takes for one character. */
export const MAX_FEATS = 20;

/** The highest a score goes where the list does not say. */
const HIGHEST = 20;

const strings = (value: unknown): string[] =>
  arr(value)
    .map((entry) => str(entry))
    .filter(Boolean);

/** The abilities among these values, each as often as it stands. */
export const abilityKeys = (value: unknown): AbilityKey[] =>
  arr(value).flatMap((entry) => ABILITIES.filter((a) => a.key === entry).map((a) => a.key));

function readFeat(value: unknown): Feat {
  const feat = obj(value);
  const raise = obj(feat['raise']);
  const points = num(raise['points']);
  const most = num(raise['most']) || HIGHEST;
  const needs = str(feat['needs']);
  return {
    slug: str(feat['slug']),
    name: str(feat['name']) || str(feat['slug']),
    category: str(feat['category']),
    fits: feat['fits'] === true,
    minLevel: num(feat['minLevel']),
    repeatable: feat['repeatable'] === true,
    ...(needs && { needs }),
    ...(points > 0 && { raise: { points, of: abilityKeys(raise['of']), most } }),
    choices: strings(feat['choices']),
    grade: str(feat['grade']),
    text: str(feat['text']),
  };
}

function readBackground(value: unknown): Background {
  const background = obj(value);
  return {
    slug: str(background['slug']),
    name: str(background['name']) || str(background['slug']),
    abilities: abilityKeys(background['abilities']),
    feat: str(background['feat']),
  };
}

/** `null` when the body is not a list this page can show. */
export function readFeatList(body: unknown): FeatList | null {
  const list = obj(body);
  const { feats, backgrounds, slots } = list;
  if (!Array.isArray(feats) || !Array.isArray(backgrounds) || !Array.isArray(slots)) return null;
  return {
    classSlug: str(list['class']),
    level: num(list['level']),
    slots: slots.map((entry) => num(entry)).filter((level) => level > 0),
    feats: feats.map((entry) => readFeat(entry)).filter((feat) => feat.slug),
    backgrounds: backgrounds.map((entry) => readBackground(entry)).filter((b) => b.slug),
  };
}

// ---- What is raised ------------------------------------------------------

/** These abilities, the one the hero arranges highest first. */
export function bestFirst(hero: Hero, among: readonly AbilityKey[]): AbilityKey[] {
  const places = orderOf(hero);
  const place = (key: AbilityKey) => places[ABILITIES.findIndex((a) => a.key === key)];
  return [...among].sort((a, b) => place(a) - place(b));
}

/**
 * What a background raises until somebody says otherwise: +2 and +1 to the two
 * of its abilities that the hero arranges highest. The simulator takes no
 * background without it, unless the scores are from a sheet.
 */
export function backgroundRaise(hero: Hero, abilities: readonly AbilityKey[]): AbilityKey[] {
  const [first, second] = bestFirst(hero, abilities);
  return [first, first, second];
}

// ---- Room for a feat's raise ---------------------------------------------

/** The best score as the array and a background make it, where the page does not know it. */
const USUAL_BEST = 17;

/** What the page knows of the scores before a feat raises them. */
export interface Before {
  /**
   * Strength to Charisma. Where the six numbers are not the page's own, counted
   * from 0, but for the best one once the rules have raised it.
   */
  scores: number[];
  /** The six numbers are the page's own: the array or dice. */
  arranged: boolean;
  /** Nothing before this step is left to the rules: these are the simulator's scores. */
  exact: boolean;
  /** Each ability that another feat raises, once for each such feat. */
  named: AbilityKey[];
}

/** Nothing is known and nothing else is raised. */
const NOTHING: Before = { scores: [0, 0, 0, 0, 0, 0], arranged: false, exact: false, named: [] };

/** The place of a feat: a level of the class, or from elsewhere. `own` is the pick that stands there. */
export interface RaiseAt {
  level?: number;
  own?: FeatPick;
}

const at = (key: AbilityKey) => ABILITIES.findIndex((a) => a.key === key);

/** Adds one point to the highest score below `most`, ties as the hero arranges them. */
function addToBest(hero: Hero, scores: number[], most: number): void {
  const open = bestFirst(
    hero,
    ABILITIES.map((a) => a.key),
  ).filter((key) => scores[at(key)] < most);
  open.sort((a, b) => scores[at(b)] - scores[at(a)]);
  const [best] = open;
  if (best) scores[at(best)]++;
}

/** The feats of the class levels the character has. */
const classPicksOf = (hero: Hero) =>
  (hero.feats ?? []).filter((p) => p.from === 'class' && p.level! <= hero.level);

/** The feats that have raised their scores by the time of the feat at this place. */
function earlierPicks(hero: Hero, { level, own }: RaiseAt): FeatPick[] {
  const classPicks = classPicksOf(hero);
  if (level) return classPicks.filter((p) => p.level! < level);
  const others = (hero.feats ?? []).filter((p) => p.from === 'other');
  return [...classPicks, ...(own ? others.slice(0, others.indexOf(own)) : others)];
}

/** How many improvements before this place are left to the rules. */
function leftToRules(hero: Hero, slots: readonly number[], level: number | undefined): number {
  const classPicks = classPicksOf(hero);
  const upTo = level ?? hero.level + 1;
  return slots.filter((slot) => slot < upTo && !classPicks.some((p) => p.level === slot)).length;
}

/** What the page starts from: the hero's own six numbers, or what is usual. */
function startScores(hero: Hero, arranged: readonly number[] | null, byRules: number): number[] {
  const scores = arranged ? [...arranged] : [...NOTHING.scores];
  if (!arranged && byRules) {
    const best = bestFirst(
      hero,
      ABILITIES.map((a) => a.key),
    )[0];
    scores[at(best)] = Math.min(HIGHEST, USUAL_BEST + 2 * byRules);
  }
  return scores;
}

/** What the rules add to the hero's own six numbers: without a background +2 and +1, each level left to them two points. */
function raiseByRules(hero: Hero, scores: number[], byRules: number): void {
  if (!hero.background?.raise) {
    const order = [...ABILITIES.keys()];
    order.sort((a, b) => scores[b] - scores[a]);
    const [first, second] = order;
    scores[first] += 2;
    scores[second] += 1;
  }
  for (let point = 0; point < byRules * 2; point++) addToBest(hero, scores, HIGHEST);
}

/** Adds what the picked feats raise, each only as far as it may. */
function addRaises(scores: number[], list: Pick<FeatList, 'feats'>, picks: FeatPick[]): void {
  for (const pick of picks) {
    const most = list.feats.find((f) => f.slug === pick.feat)?.raise?.most ?? HIGHEST;
    for (const key of pick.choices?.raise ?? []) {
      scores[at(key)] = Math.min(most, scores[at(key)] + 1);
    }
  }
}

/** What is proposed looks at every other feat, the later ones too. */
function raisedByOthers(hero: Hero, own: FeatPick | undefined): AbilityKey[] {
  const others = (hero.feats ?? []).filter(
    (p) => p !== own && !(p.from === 'class' && p.level! > hero.level),
  );
  return others.flatMap((p) => [...new Set(p.choices?.raise ?? [])]);
}

/**
 * The scores before the raise of the feat at this place. A level that is left to
 * the rules counts as an improvement of the best score there is room for: an
 * estimate, good enough for what is proposed and never said as a number.
 */
export function raisedBefore(
  hero: Hero,
  list: Pick<FeatList, 'feats' | 'slots'>,
  place: RaiseAt,
): Before {
  const byRules = leftToRules(hero, list.slots, place.level);
  const arranged = arrangedScores(hero);
  const scores = startScores(hero, arranged, byRules);
  const background = hero.background?.raise;
  for (const key of background ?? []) scores[at(key)] = Math.min(HIGHEST, scores[at(key)] + 1);
  if (arranged) raiseByRules(hero, scores, byRules);
  addRaises(scores, list, earlierPicks(hero, place));
  return {
    scores,
    arranged: !!arranged,
    exact: !!arranged && !!background && !byRules,
    named: raisedByOthers(hero, place.own),
  };
}

/**
 * The abilities a raise can go to, the one to propose first: those with room for
 * all of it, then for some. Where the page does not know the scores, each gets
 * one feat before any gets a second.
 */
export function proposed(
  hero: Hero,
  raise: NonNullable<Feat['raise']>,
  before: Before = NOTHING,
): AbilityKey[] {
  const room = (key: AbilityKey) => Math.max(0, raise.most - before.scores[at(key)]);
  const fits = (key: AbilityKey) => Math.min(raise.points, room(key));
  const uses = (key: AbilityKey) =>
    before.arranged ? 0 : before.named.filter((named) => named === key).length;
  return bestFirst(hero, raise.of).sort((a, b) => fits(b) - fits(a) || uses(a) - uses(b));
}

/**
 * What a feat raises until somebody says otherwise: all its points to one
 * ability. With the page's own numbers, a point that would be lost goes to the
 * next ability instead.
 */
export function featRaise(
  hero: Hero,
  raise: NonNullable<Feat['raise']>,
  before: Before = NOTHING,
): AbilityKey[] {
  const [first] = proposed(hero, raise, before);
  if (!before.arranged) return new Array<AbilityKey>(raise.points).fill(first);
  const order = bestFirst(hero, raise.of);
  const chosen: AbilityKey[] = [];
  for (let point = 0; point < raise.points; point++) {
    const open = order.find(
      (key) => before.scores[at(key)] + chosen.filter((c) => c === key).length < raise.most,
    );
    chosen.push(open ?? first);
  }
  return chosen;
}

// ---- What is sent --------------------------------------------------------

/**
 * Background and feats as they are sent. Scores from a sheet hold what these
 * raised, so nothing is raised then. A feat of a class level the character no
 * longer has is kept, not sent; nor is one from being human without a human.
 */
export function sentFeats(hero: Hero): { background?: BackgroundPick; feats?: FeatPick[] } {
  const sheet = choiceOf(hero).way === 'sheet';
  const { background } = hero;
  const feats = (hero.feats ?? []).flatMap((pick): FeatPick[] => {
    if (pick.from === 'class' && pick.level! > hero.level) return [];
    if (pick.from === 'species' && pick !== speciesFeat(hero)) return [];
    const choices = { ...pick.choices };
    if (sheet) delete choices.raise;
    const chosen = Object.keys(choices).length > 0;
    // The background's feat comes by itself; an entry for it only says what is chosen.
    if (pick.from === 'background' && !(background && chosen)) return [];
    return [{ ...pick, choices: chosen ? choices : undefined }];
  });
  return {
    ...(background && { background: sheet ? { slug: background.slug } : background }),
    ...(feats.length && { feats }),
  };
}
