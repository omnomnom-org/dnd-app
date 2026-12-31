// A character's background and feats: the simulator's list for one class and
// level, and what the page makes of it. Texts and grades are always the list's.

import { choiceOf, orderOf } from './party-scores';
import { ABILITIES, AbilityKey, BackgroundPick, FeatPick, Hero } from './party.model';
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
  /** What it raises: this many points, among these abilities. */
  raise?: { points: number; of: AbilityKey[] };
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

const strings = (value: unknown): string[] => arr(value).map(str).filter(Boolean);

/** The abilities among these values, each as often as it stands. */
export const abilityKeys = (value: unknown): AbilityKey[] =>
  arr(value).flatMap((entry) => ABILITIES.filter((a) => a.key === entry).map((a) => a.key));

function readFeat(value: unknown): Feat {
  const feat = obj(value);
  const raise = obj(feat['raise']);
  const points = num(raise['points']);
  return {
    slug: str(feat['slug']),
    name: str(feat['name']) || str(feat['slug']),
    category: str(feat['category']),
    fits: feat['fits'] === true,
    minLevel: num(feat['minLevel']),
    ...(points > 0 && { raise: { points, of: abilityKeys(raise['of']) } }),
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
    slots: slots.map(num).filter((level) => level > 0),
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

/**
 * What a feat raises until somebody says otherwise: all its points to the
 * ability that the hero arranges highest among those it names.
 */
export function featRaise(hero: Hero, raise: NonNullable<Feat['raise']>): AbilityKey[] {
  const [first] = bestFirst(hero, raise.of);
  return Array<AbilityKey>(raise.points).fill(first);
}

// ---- What is sent --------------------------------------------------------

/**
 * Background and feats as they are sent. Scores from a sheet hold what these
 * raised, so nothing is raised then. A feat of a class level the character no
 * longer has is kept, not sent.
 */
export function sentFeats(hero: Hero): { background?: BackgroundPick; feats?: FeatPick[] } {
  const sheet = choiceOf(hero).way === 'sheet';
  const { background } = hero;
  const feats = (hero.feats ?? []).flatMap((pick): FeatPick[] => {
    if (pick.from === 'class' && pick.level! > hero.level) return [];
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
