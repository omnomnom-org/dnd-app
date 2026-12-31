// Adding and changing characters. Pure: each function returns a new value.

import { Hero, MAX_PARTY, NAME_MAX, classOf } from './party.model';

const NUMBERED = / \d+$/;

/** The lowest free "<base> n" from `from` on, cut to the length a name may have. */
export function nextName(heroes: readonly Hero[], base: string, from = 1): string {
  const taken = new Set(heroes.map((hero) => hero.name.trim()));
  for (let n = from; ; n++) {
    const suffix = ` ${n}`;
    const name = base.slice(0, NAME_MAX - suffix.length).trimEnd() + suffix;
    if (!taken.has(name)) return name;
  }
}

// `taken`: the highest id that something else still knows a character by.
const nextId = (heroes: readonly Hero[], taken: number) =>
  Math.max(taken, ...heroes.map((hero) => hero.id)) + 1;

export function addHero(
  heroes: readonly Hero[],
  classSlug: string,
  level: number,
  taken = 0,
): Hero[] {
  if (heroes.length >= MAX_PARTY) return [...heroes];
  const { slug, name, roles } = classOf(classSlug);
  return [
    ...heroes,
    {
      id: nextId(heroes, taken),
      name: nextName(heroes, name),
      classSlug: slug,
      role: roles[0],
      level,
    },
  ];
}

export function copyHero(heroes: readonly Hero[], source: Hero, taken = 0): Hero[] {
  if (heroes.length >= MAX_PARTY) return [...heroes];
  const name = source.name.trim();
  // "Agent 47" is followed by "Agent 48". A number too long to count stays part of the name.
  const numbered = / (\d{1,6})$/.exec(name);
  const base = name.slice(0, numbered?.index) || classOf(source.classSlug).name;
  const from = numbered ? Number(numbered[1]) + 1 : 1;
  return [...heroes, { ...source, id: nextId(heroes, taken), name: nextName(heroes, base, from) }];
}

export function fillParty(heroes: readonly Hero[], source: Hero, taken = 0): Hero[] {
  let filled = [...heroes];
  while (filled.length < MAX_PARTY) filled = copyHero(filled, source, taken);
  return filled;
}

/**
 * The new class brings its first role. A name the page made up follows the class,
 * a name somebody typed stays.
 */
export function withClass(heroes: readonly Hero[], hero: Hero, classSlug: string): Hero {
  const before = classOf(hero.classSlug).name;
  const after = classOf(classSlug);
  const madeUp = NUMBERED.test(hero.name) && hero.name.replace(NUMBERED, '') === before;
  const name = madeUp ? nextName(heroes, after.name) : hero.name;
  // Spells picked for one class, and the feats of its levels, mean nothing to
  // another. Background, scores and the other feats belong to the person and stay;
  // a weapon stays where the new class can use it.
  const weapon = after.weapons?.find((w) => w === hero.weapon);
  const feats = hero.feats?.filter((pick) => pick.from !== 'class');
  return {
    ...hero,
    classSlug: after.slug,
    role: after.roles[0],
    name,
    spells: undefined,
    weapon,
    feats: feats?.length ? feats : undefined,
  };
}

/** One place up (-1) or down (1); the party as it was where there is no further place. */
export function moveHero(heroes: readonly Hero[], hero: Hero, by: -1 | 1): Hero[] {
  const from = heroes.findIndex((h) => h.id === hero.id);
  const to = from + by;
  const moved = [...heroes];
  if (from < 0 || to < 0 || to >= heroes.length) return moved;
  [moved[from], moved[to]] = [moved[to], moved[from]];
  return moved;
}
