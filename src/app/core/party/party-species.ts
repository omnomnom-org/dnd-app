// A character's species: the simulator's list for one class and level, and what
// the page makes of it. Names, texts and grades are always the list's.

import { FeatList } from './party-feats';
import { FeatPick, Hero } from './party.model';
import { arr, num, obj, str } from './read-json';

/**
 * The one species that gets a feat. The list does not say it; the simulator
 * refuses the feat with any other.
 */
export const HUMAN = 'human';

export interface Trait {
  name: string;
  grade: string;
  text: string;
  /** The level it starts at, where that is above 1. */
  fromLevel?: number;
}

export interface SpeciesOption {
  slug: string;
  name: string;
  /** Its own speed, where it differs or the list says it for each. */
  speedFt?: number;
  traits: Trait[];
}

export interface Species {
  slug: string;
  name: string;
  speedFt: number;
  /** What the choice is called: `Elven Lineage`. */
  optionName?: string;
  options: SpeciesOption[];
  traits: Trait[];
}

export interface SpeciesList {
  classSlug: string;
  level: number;
  species: Species[];
}

function readTrait(value: unknown): Trait {
  const trait = obj(value);
  const fromLevel = num(trait['fromLevel']);
  return {
    name: str(trait['name']),
    grade: str(trait['grade']),
    text: str(trait['text']),
    ...(fromLevel && { fromLevel }),
  };
}

const traits = (value: unknown): Trait[] =>
  arr(value)
    .map((entry) => readTrait(entry))
    .filter((trait) => trait.name);

function readOption(value: unknown): SpeciesOption {
  const option = obj(value);
  const slug = str(option['slug']);
  const speedFt = num(option['speedFt']);
  return {
    slug,
    name: str(option['name']) || slug,
    ...(speedFt && { speedFt }),
    traits: traits(option['traits']),
  };
}

function readSpecies(value: unknown): Species {
  const species = obj(value);
  const slug = str(species['slug']);
  const optionName = str(species['optionName']);
  return {
    slug,
    name: str(species['name']) || slug,
    speedFt: num(species['speedFt']),
    ...(optionName && { optionName }),
    options: arr(species['options'])
      .map((entry) => readOption(entry))
      .filter((option) => option.slug),
    traits: traits(species['traits']),
  };
}

export function readSpeciesList(body: unknown): SpeciesList | null {
  const list = obj(body);
  const { species } = list;
  if (!Array.isArray(species)) return null;
  return {
    classSlug: str(list['class']),
    level: num(list['level']),
    species: species.map((entry) => readSpecies(entry)).filter((one) => one.slug),
  };
}

/** The Origin feat somebody chose for a human; none for anybody else. */
export const speciesFeat = (hero: Hero): FeatPick | undefined =>
  hero.species?.species === HUMAN ? hero.feats?.find((pick) => pick.from === 'species') : undefined;

/** The picks without the feat from being human: it goes with the species. */
export function withoutSpeciesFeat(feats: readonly FeatPick[] | undefined): FeatPick[] | undefined {
  const kept = feats?.filter((pick) => pick.from !== 'species');
  return kept?.length ? kept : undefined;
}

/** Whether a species has a choice that is not made. */
export const optionMissing = (species: Species, option: string | undefined): boolean =>
  species.options.length > 0 && !species.options.some((entry) => entry.slug === option);

const ask = (word: string) => `Choose ${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;

/** "Choose a lineage", in the last word of what the list calls the choice. */
export function optionAsk({ optionName }: Species): string {
  return ask(optionName?.split(' ').at(-1)?.toLowerCase() ?? 'option');
}

/**
 * The feat of a human that is no Origin feat. The choice offers none such, so only a kept party
 * that was edited holds one.
 */
export function strayFeat(hero: Hero, list: FeatList | null | undefined): FeatPick | undefined {
  const pick = speciesFeat(hero);
  const feat = pick && list?.feats.find(({ slug }) => slug === pick.feat);
  return feat && feat.category !== 'origin' ? pick : undefined;
}

/** A choice kept on a species that has none, likewise. */
export function strayOption(hero: Hero, list: SpeciesList | null | undefined): string | undefined {
  const pick = hero.species;
  const species = pick && list?.species.find(({ slug }) => slug === pick.species);
  return species && !species.options.length ? pick!.option : undefined;
}

/**
 * The character as the page plays them: what is stray counts as not chosen. Nothing can be
 * told of that before the list has loaded.
 */
export function asPlayed(
  hero: Hero,
  species: SpeciesList | null | undefined,
  feats: FeatList | null | undefined,
): Hero {
  const feat = strayFeat(hero, feats);
  const option = strayOption(hero, species);
  if (!feat && !option) return hero;
  const rest = feat && hero.feats!.filter((pick) => pick !== feat);
  return {
    ...hero,
    ...(option && { species: { species: hero.species!.species } }),
    ...(rest && { feats: rest.length ? rest : undefined }),
  };
}

/**
 * "Choose a lineage", from the simulator's "an elf has a lineage: name drow, ...", for when the
 * list is not there to say it. Null for any other reason.
 */
export function optionAskIn(message: string): string | null {
  const match = /^an? [\w-]+ has an? (?:[\w-]+ )*?([\w-]+): name /.exec(message);
  return match ? ask(match[1]) : null;
}

/** Those a fight hears of first: played, then in part, then not yet. */
const ORDER = ['full', 'partial', 'not-played'];
const rankOf = (grade: string) => (ORDER.includes(grade) ? ORDER.indexOf(grade) : ORDER.length);

/** The traits to show first, and those that do nothing in a fight. */
export function sortedTraits(list: readonly Trait[]): { shown: Trait[]; idle: Trait[] } {
  const shown = list.filter((trait) => trait.grade !== 'no-effect');
  return {
    shown: [...shown].sort((a, b) => rankOf(a.grade) - rankOf(b.grade)),
    idle: list.filter((trait) => trait.grade === 'no-effect'),
  };
}

export const playedGrade = (grade: string) => grade === 'full' || grade === 'partial';

/** Whether a fight hears of a trait at this level. */
const counts = ({ grade, fromLevel }: Trait, level: number) =>
  playedGrade(grade) && (fromLevel ?? 1) <= level;

/**
 * What counts in a fight, by name, each once: the traits, and those inside the choices without
 * the choice's own name. Once one is chosen, only that one is looked at.
 */
export function inFight(species: Species, level: number, chosen?: string): string[] {
  const played = (list: readonly Trait[]) => list.filter((trait) => counts(trait, level));
  const picked = species.options.find((option) => option.slug === chosen);
  const within = (picked ? [picked] : species.options).flatMap((option) =>
    played(option.traits).map(({ name }) => name.replace(`: ${option.name}`, '')),
  );
  return [...new Set([...played(species.traits).map(({ name }) => name), ...within])];
}
