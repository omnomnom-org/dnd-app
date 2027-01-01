// How the story of the fights says its numbers, its lists and who is who: the one place for
// them. A share is said by `shareSaid` and a mean by `decimal`; nothing else rounds.

import { shareSaid } from '../core/party/party-result';
import { Flows, Link, StoryNode } from '../core/party/party-story';
import type { Told } from './story-words';

export { shareSaid };

/** A mean as it is said: one decimal, and what is not quite nothing is never 0.0. */
export function decimal(value: number): string {
  if (value > 0 && value < 0.05) return 'under 0.1';
  return value >= 100 ? String(Math.round(value)) : value.toFixed(1);
}

/** "Wren", "Wren and Odile", "Wren, Odile and Mira". */
export const listed = (words: readonly string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** The simulator numbers the heroes by their place: see party-request.ts. */
export const heroNode = (i: number) => (i ? `hero-${i + 1}` : 'hero');

export const inFights = (fights: number, runs: number) =>
  fights === runs ? 'every fight' : `${fights} of ${runs} fights`;

/** A hero as they went into the fight that was counted, and how they came out of it. */
export interface Fighter {
  /** Empty where they were given none. */
  name: string;
  className: string;
  level: number;
  /** Of all fights, the share they ended on their feet, and the share they lived. */
  standing: number;
  alive: number;
}

/** A card of the picture: a hero, the monsters of one kind, or the kinds too many to draw. */
export interface Card {
  id: string;
  hero: boolean;
  /** The nodes of the story it stands for. */
  ids: string[];
  /** How many stand behind it in one fight. */
  count: number;
  title: string;
  /** The title without a count: a hero's, or the kind of monster. */
  name: string;
  sub: string;
  /** As a sentence names it, in lower case where it starts with "the". */
  who: string;
  /** How they ended, over all fights. */
  ends: { mark: 'up' | 'down' | 'dead'; share: number }[];
  /** Everything the card shows, for who does not see it. */
  label: string;
}

export interface Cast {
  runs: number;
  /** Heroes in their order, then the monsters' cards. */
  cards: Card[];
  /** Every hero and every kind by itself, in the same order. */
  all: Card[];
  /** The kinds behind the card of the rest; empty without one. */
  rest: string[];
}

/** More kinds than this, and the last card takes those with the least to do with anybody. */
export const KINDS_DRAWN = 8;
export const REST = 'rest';

/** Names no two of which are the same. */
function titles(heroes: readonly Fighter[]): string[] {
  const once = (list: string[], i: number) => list.indexOf(list[i]) === list.lastIndexOf(list[i]);
  const bases = heroes.map((hero) => hero.name || hero.className);
  const classed = heroes.map((hero, i) =>
    once(bases, i) || !hero.name ? bases[i] : `${hero.name} (${hero.className})`,
  );
  return classed.map((title, i) => (once(classed, i) ? title : `${bases[i]} (hero ${i + 1})`));
}

export const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

function heroCard(hero: Fighter, title: string, i: number, runs: number): Card {
  const share = (part: number) => shareSaid(Math.round(part * runs), runs);
  const dead = 1 - hero.alive;
  const down = Math.max(0, hero.alive - hero.standing);
  const ends = [
    { mark: 'up', share: hero.standing },
    { mark: 'down', share: down },
    { mark: 'dead', share: dead },
  ] as const;
  const sub = hero.name ? `${hero.className} ${hero.level}` : `level ${hero.level}`;
  return {
    id: heroNode(i),
    hero: true,
    ids: [heroNode(i)],
    count: 1,
    title,
    name: title,
    sub,
    who: hero.name ? title : `the ${title}`,
    ends: ends.filter((end) => end.share > 0),
    label: `${title}, ${sub}. At the end standing in ${share(hero.standing)} of fights, down at 0 Hit Points in ${share(down)}, killed in ${share(dead)}.`,
  };
}

type Fallen = Pick<StoryNode, 'fallen' | 'wentDownFights'>;

/** How many of a card's monsters were brought down, in a few words; `often` where that says when. */
function downSaid(count: number, { fallen, wentDownFights }: Fallen, runs: number) {
  if (count === 1) {
    const said = wentDownFights
      ? `brought down in ${inFights(wentDownFights, runs)}`
      : 'never brought down';
    return { said, often: true };
  }
  if (!fallen) return { said: 'none brought down', often: false };
  return fallen === count * runs
    ? { said: `all ${count} brought down in every fight`, often: true }
    : { said: `${decimal(fallen / runs)} of ${count} brought down`, often: false };
}

function monsterCard(
  id: string,
  title: string,
  /** What a sentence calls them. */
  who: string,
  ids: string[],
  count: number,
  node: Fallen,
  runs: number,
): Card {
  const share = Math.min(1, node.fallen / (runs * count));
  const { said: sub, often } = downSaid(count, node, runs);
  const ends = [
    { mark: 'up', share: 1 - share },
    { mark: 'dead', share },
  ] as const;
  return {
    id,
    hero: false,
    ids,
    count,
    title,
    name: title,
    sub,
    who,
    ends: ends.filter((end) => end.share > 0),
    label: often ? `${title}. ${capital(sub)}.` : `${title}. ${sub} per fight.`,
  };
}

/** What went into a node or out of it, in Hit Points dealt. */
const exchange = (links: readonly Link[], id: string) =>
  links.reduce((sum, link) => sum + (link.from === id || link.to === id ? link.damage : 0), 0);

/** A card for each hero and one for each kind of monster, in the order of the party and the fight. */
export function cardsOf({ runs, monsters }: Told, heroes: readonly Fighter[]): Card[] {
  const names = titles(heroes);
  const heroCards = heroes.map((hero, i) => heroCard(hero, names[i], i, runs));
  const kinds = monsters.map(({ slug, name, count, node }) => {
    const title = `${count} × ${name}`;
    const who = `the ${count > 1 ? title : name}`;
    return { ...monsterCard(slug, title, who, [slug], count, node, runs), name };
  });
  return [...heroCards, ...kinds];
}

/** `null` where the story counts somebody who has no card here. */
export function castOf(told: Told, heroes: readonly Fighter[], flows: Flows): Cast | null {
  const { runs, monsters } = told;
  const { links } = flows;
  const all = cardsOf(told, heroes);
  const heroCards = all.filter((card) => card.hero);
  const kinds = all.filter((card) => !card.hero);
  if (!Object.keys(flows.hpLost).every((id) => all.some((card) => card.id === id))) return null;
  if (kinds.length <= KINDS_DRAWN) return { runs, cards: all, all, rest: [] };

  const busiest = new Set(
    monsters
      .map(({ slug }) => slug)
      .sort((a, b) => exchange(links, b) - exchange(links, a))
      .slice(0, KINDS_DRAWN - 1),
  );
  const rest = monsters.filter(({ slug }) => !busiest.has(slug));
  const count = rest.reduce((sum, monster) => sum + monster.count, 0);
  const others = monsterCard(
    REST,
    `${count} other monsters`,
    `the ${count} other monsters`,
    rest.map(({ slug }) => slug),
    count,
    { ...rest[0].node, fallen: rest.reduce((sum, monster) => sum + monster.node.fallen, 0) },
    runs,
  );
  const drawn = kinds.filter((kind) => busiest.has(kind.id));
  return { runs, cards: [...heroCards, ...drawn, others], all, rest: others.ids };
}

// ---- Who is who in a sentence --------------------------------------------

/** Hit Points or turns between a card and one node, over all fights. */
export interface Part {
  id: string;
  sum: number;
}

export const totalOf = (list: readonly Part[]) => list.reduce((sum, part) => sum + part.sum, 0);

/**
 * The sentences about one card, and whether any of them adds rounded numbers up.
 * With `sayCompanion`, that a hero is one is said with their name.
 */
export function teller(cast: Cast, card: Card, sayCompanion = false) {
  const many = card.count > 1;
  const They = card.hero || many ? 'They' : 'It';
  const alone = card.hero ? 'themselves' : 'itself';
  const own = many ? 'one another' : alone;
  let rounded = false;
  const nodeOf = (id: string) => cast.all.find((each) => each.ids[0] === id)!;
  const name = (id: string) => {
    if (card.ids.includes(id)) return own;
    const other = nodeOf(id);
    if (!sayCompanion || !card.hero || !other.hero) return other.who;
    // No second pair of brackets after a name that has one.
    return other.who.endsWith(')') ? `their companion ${other.who}` : `${other.who} (a companion)`;
  };
  const each = (value: number) => decimal(value / cast.runs);
  const spread = (list: Part[], word: string) => {
    rounded = true;
    return listed(list.map((part) => `${each(part.sum)} ${word} ${name(part.id)}`));
  };
  /** "90.0 damage per fight, all of it to X." or "…: 50.0 to X and 40.0 to Y." */
  const total = (list: Part[], what: string, word: string) => {
    const said = `${each(totalOf(list))} ${what} per fight`;
    return list.length === 1
      ? `${said}, all of it ${word} ${name(list[0].id)}.`
      : `${said}: ${spread(list, word)}.`;
  };
  return {
    They,
    themselves: many ? 'themselves' : alone,
    each,
    spread,
    total,
    name,
    nodeOf,
    wasRounded: () => rounded,
  };
}
