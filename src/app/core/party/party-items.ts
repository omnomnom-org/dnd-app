// A character's magic items: the simulator's list for one class and level, and
// what the page makes of it. Names, texts and grades are always the list's.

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
