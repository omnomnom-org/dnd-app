// A character's magic items: the simulator's list for one class and level, and
// what the page makes of it. Names, texts and grades are always the list's.

import type { ItemReport } from './party-result';
import { Hero, ItemPick } from './party.model';
import { arr, num, obj, str } from './read-json';

/** One of the forms an item comes in, such as a +2. */
export interface ItemKind {
  slug: string;
  label: string;
  rarity: string;
  text: string;
}

export interface Item {
  slug: string;
  name: string;
  /** Whether one of them has to be attuned to. */
  attunement: boolean;
  /** Whether the class and level asked for can use it. */
  fits: boolean;
  grade: string;
  text: string;
  /** The one place on the body it takes, where there is just one. */
  place?: string;
  /** Why it does not fit, in words. */
  needs?: string;
  /** Empty for an item that is taken as it stands. */
  kinds: ItemKind[];
  /** Where a magic weapon can be held: `main`, or also `second`. */
  hands: string[];
  /** The armors it can be made of. */
  bases: string[];
}

export interface ItemList {
  classSlug: string;
  level: number;
  /** How many items this character can attune to. */
  attunement: number;
  items: Item[];
}

/** As many items as the simulator takes for one character. */
export const MAX_ITEMS = 20;

/** As many as anybody can attune to where the list does not say. */
const ATTUNED = 3;

const strings = (value: unknown): string[] =>
  arr(value)
    .map((entry) => str(entry))
    .filter(Boolean);

function readKind(value: unknown): ItemKind {
  const kind = obj(value);
  return {
    slug: str(kind['slug']),
    label: str(kind['label']) || str(kind['slug']),
    rarity: str(kind['rarity']),
    text: str(kind['text']),
  };
}

function readItem(value: unknown): Item {
  const item = obj(value);
  const choices = obj(item['choices']);
  const place = str(item['place']);
  const needs = str(item['needs']);
  return {
    slug: str(item['slug']),
    name: str(item['name']) || str(item['slug']),
    attunement: item['attunement'] === true,
    fits: item['fits'] === true,
    grade: str(item['grade']),
    text: str(item['text']),
    ...(place && { place }),
    ...(needs && { needs }),
    kinds: arr(item['kinds'])
      .map((entry) => readKind(entry))
      .filter((kind) => kind.slug),
    hands: strings(choices['on']),
    bases: strings(choices['base']),
  };
}

export function readItemList(body: unknown): ItemList | null {
  const list = obj(body);
  const { items } = list;
  if (!Array.isArray(items)) return null;
  return {
    classSlug: str(list['class']),
    level: num(list['level']),
    attunement: num(list['attunement']) || ATTUNED,
    items: items.map((entry) => readItem(entry)).filter((item) => item.slug),
  };
}

/** What a slug names in a list: an item, and which of its kinds where it has some. */
export interface Found {
  item: Item;
  kind?: ItemKind;
}

export function findItem(list: ItemList, slug: string): Found | undefined {
  for (const item of list.items) {
    if (item.slug === slug) return { item };
    const kind = item.kinds.find((k) => k.slug === slug);
    if (kind) return { item, kind };
  }
  return undefined;
}

/** `Weapon +2`, `Belt of Giant Strength (Hill Giant)`, or the item's own name. */
export function itemName({ item, kind }: Found): string {
  if (!kind) return item.name;
  // The list's name of an item with a bonus counts them all: "Weapon, +1, +2, or +3".
  const [name] = item.name.split(', +1');
  return kind.label.startsWith('+') ? `${name} ${kind.label}` : `${name} (${kind.label})`;
}

/**
 * Why this class and level cannot use a pick, in words; empty when they can. A
 * pick the list does not know is left to the simulator.
 */
export function unusedBecause(list: ItemList, pick: ItemPick): string {
  const found = findItem(list, pick.item);
  if (!found) return '';
  const { item } = found;
  if (item.fits) return '';
  // Some reasons begin with the name, which the sentence has already.
  return (item.needs ?? 'another class or level').replace(`${item.name}: `, '');
}

/**
 * Whether a pick has a form that the list does not offer, as a kept party that was
 * changed by hand can: no kind of an item that comes in kinds, or a choice that
 * the item does not have.
 */
export function unoffered(list: ItemList, { item: slug, choices }: ItemPick): boolean {
  const found = findItem(list, slug);
  if (!found) return false;
  const { item, kind } = found;
  const base = choices?.base;
  return (
    (!kind && item.kinds.length > 0) ||
    (!!base && !item.bases.includes(base)) ||
    (!!choices?.on && !item.hands.length)
  );
}

/**
 * The list of items is asked by class and level, and knows of no species; the
 * simulator lets a dwarf attune to this one all the same.
 */
const OF_A_SPECIES: Record<string, string> = { 'dwarven-thrower': 'dwarf' };

const forSpeciesOf = new WeakMap<ItemList, Map<string, ItemList>>();

/** The list as it stands for somebody of this species. */
export function forSpecies(list: ItemList, species: string | undefined): ItemList {
  const theirs = (item: Item) => !item.fits && OF_A_SPECIES[item.slug] === species;
  if (!species || !list.items.some((item) => theirs(item))) return list;
  const known = forSpeciesOf.get(list) ?? new Map<string, ItemList>();
  forSpeciesOf.set(list, known);
  const items = list.items.map((item) =>
    theirs(item) ? { ...item, fits: true, needs: undefined } : item,
  );
  const made = known.get(species) ?? { ...list, items };
  known.set(species, made);
  return made;
}

/** The picks that a fight gets: those the list of this class and level can use. */
export const usedItems = (list: ItemList, picks: readonly ItemPick[]): ItemPick[] =>
  picks.filter((pick) => !unusedBecause(list, pick));

/** The party as it is sent: without the items that a loaded list says cannot be used. */
export function withUsedItems(
  heroes: readonly Hero[],
  listOf: (hero: Hero) => ItemList | null,
): Hero[] {
  return heroes.map((hero) => {
    const list = hero.items && listOf(hero);
    return list ? { ...hero, items: usedItems(list, hero.items!) } : hero;
  });
}

/**
 * The path of a refusal with the place of the pick in the character's own list:
 * the simulator counts those that were sent.
 */
export function ownItemField(field: string, sent: Hero, hero: Hero): string {
  return field.replace(/\bitems\[(\d+)\]/, (all, index: string) => {
    const pick = sent.items?.[Number(index)];
    const own = pick ? (hero.items?.indexOf(pick) ?? -1) : -1;
    return own < 0 ? all : `items[${own}]`;
  });
}

/**
 * The answer's word on each pick. It names those that were sent, in the order in
 * which they were sent.
 */
export function answersOf(
  list: ItemList,
  picks: readonly ItemPick[],
  reports: readonly ItemReport[],
): Map<ItemPick, ItemReport> {
  const left = [...reports];
  const answers = new Map<ItemPick, ItemReport>();
  for (const pick of usedItems(list, picks)) {
    const at = left.findIndex((report) => report.slug === pick.item);
    if (at >= 0) answers.set(pick, left.splice(at, 1)[0]);
  }
  return answers;
}

const MARKS: Record<string, string> = {
  partial: 'Partly played',
  'not-played': 'Not played yet',
  'no-effect': 'No effect in a fight',
};

/** How far the simulator plays an item, in a few words; empty when it is played in full. */
export const gradeMark = (grade: string): string =>
  Object.hasOwn(MARKS, grade) ? MARKS[grade] : '';

const sentence = (words: string) => {
  const whole = words.endsWith('.') ? words : `${words}.`;
  return whole.charAt(0).toUpperCase() + whole.slice(1);
};

/** The list's words about an item or a kind of it, without the name they may begin with. */
export function saidOf({ name }: Pick<Item, 'name'>, text: string): string {
  const colon = text.indexOf(': ');
  const named = colon > 0 && name.startsWith(text.slice(0, colon));
  const said = named ? text.slice(colon + 2) : text;
  // The mark beside it says that already.
  return sentence(said.replace(/^not played yet\. /, ''));
}

/** What a kind says that the item's own words do not: a warning stands there once. */
export function addedBy(item: Item, text: string): string {
  const known = saidOf(item, item.text);
  const sentences = saidOf(item, text).split(/(?<=\.) /);
  return sentences.filter((one) => !known.includes(one)).join(' ');
}

const ABILITY = '(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)';
const CHANGES_SCORE = new RegExp(String.raw`: (sets ${ABILITY}\b|${ABILITY} \+\d)`);

/** Whether the list says that an item sets or raises an ability score. */
export const changesScore = ({ text }: Item): boolean => CHANGES_SCORE.test(text);

/** Whether an item that a fight gets sets or raises a score. */
export const wornScores = (list: ItemList, picks: readonly ItemPick[]): boolean =>
  usedItems(list, picks).some((pick) => {
    const found = findItem(list, pick.item);
    return !!found && changesScore(found.item);
  });
