// A character's background and feats: the simulator's list for one class and
// level, and what the page makes of it. Texts and grades are always the list's.

import { ABILITIES, AbilityKey } from './party.model';
import { arr, num, obj, str } from './read-json';

export interface Feat {
  slug: string;
  name: string;
  /** origin, general, fighting_style or epic_boon. */
  category: string;
  /** Whether the class and level asked for can take it. */
  fits: boolean;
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
