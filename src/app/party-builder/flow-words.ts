// Who did what to whom, in cards, bands, words and rows. "Per fight" is the sum
// over all fights divided by their number; the bands of the picture and the
// sentences beside it are made from the same sums.

import { shareSaid } from '../core/party/party-result';
import { Deed, Flows, Link, StoryNode } from '../core/party/party-story';
import { listed } from './old-result';
import { Told, broughtDown, decimal, fateSaid, heroNode, inFights } from './story-words';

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

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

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
    sub,
    who,
    ends: ends.filter((end) => end.share > 0),
    label: often ? `${title}. ${capital(sub)}.` : `${title}. ${sub} per fight.`,
  };
}

/** What went into a node or out of it, in Hit Points dealt. */
const exchange = (links: readonly Link[], id: string) =>
  links.reduce((sum, link) => sum + (link.from === id || link.to === id ? link.damage : 0), 0);

/** `null` where the story counts somebody who has no card here. */
export function castOf(told: Told, heroes: readonly Fighter[], flows: Flows): Cast | null {
  const { runs, monsters } = told;
  const { links } = flows;
  const names = titles(heroes);
  const heroCards = heroes.map((hero, i) => heroCard(hero, names[i], i, runs));
  const kinds = monsters.map(({ slug, name, count, node }) => {
    const title = `${count} × ${name}`;
    const who = `the ${count > 1 ? title : name}`;
    return monsterCard(slug, title, who, [slug], count, node, runs);
  });
  const all = [...heroCards, ...kinds];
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

// ---- The bands of the picture --------------------------------------------

/** Damage and lost turns go across, from one side to the other; healing stays among the heroes. */
export interface Band {
  /** Cards. */
  from: string;
  to: string;
  kind: 'damage' | 'heal' | 'turns';
  /** Whether the party did it. */
  party: boolean;
  /** Per fight. */
  value: number;
  /** Times per fight the target was brought to 0 Hit Points by it. */
  zero: number;
}

const cardOf = (cast: Cast, node: string) => cast.cards.find((card) => card.ids.includes(node))!;

export function bandsOf(cast: Cast, links: readonly Link[]): Band[] {
  const bands = new Map<string, Band>();
  const add = (from: Card, to: Card, kind: Band['kind'], value: number, zero: number) => {
    if (!value) return;
    const key = `${kind} ${from.id} ${to.id}`;
    const so = bands.get(key);
    bands.set(key, {
      from: from.id,
      to: to.id,
      kind,
      party: from.hero,
      value: (so?.value ?? 0) + value / cast.runs,
      zero: (so?.zero ?? 0) + zero / cast.runs,
    });
  };
  for (const link of links) {
    const [from, to] = [cardOf(cast, link.from), cardOf(cast, link.to)];
    if (from.hero !== to.hero) {
      add(from, to, 'damage', link.damage, link.toZero);
      add(from, to, 'turns', link.turnsTaken, 0);
    } else if (from.hero && from !== to) {
      add(from, to, 'heal', link.healing, 0);
    }
  }
  return [...bands.values()];
}

/** Whether something happened that no band can show: the words and the table tell it. */
export function leftOut(cast: Cast, links: readonly Link[]): boolean {
  return links.some((link) => {
    const [from, to] = [cardOf(cast, link.from), cardOf(cast, link.to)];
    const own = from.hero === to.hero;
    const healsDrawn = from.hero && own && from !== to;
    return (own && link.damage + link.turnsTaken > 0) || (!healsDrawn && link.healing > 0);
  });
}

// ---- The words beside the picture ----------------------------------------

export type Show = 'all' | 'party' | 'monsters';

export const shown = (show: Show, party: boolean) => show === 'all' || (show === 'party') === party;

function widest(cast: Cast, band: Band): string {
  const [from, to] = [band.from, band.to].map((id) => cast.cards.find((card) => card.id === id)!);
  const said = `${capital(from.who)} dealt ${decimal(band.value)} damage per fight to ${to.who}`;
  if (!band.zero) return `${said}.`;
  if (to.hero) return `${said} and brought them to 0 Hit Points ${decimal(band.zero)} times.`;
  const times = Math.round(band.zero * cast.runs);
  if (to.count > 1) return `${said} and brought down ${decimal(band.zero)} of them.`;
  return times > cast.runs
    ? `${said} and brought it down ${decimal(band.zero)} times.`
    : `${said} and brought it down in ${inFights(times, cast.runs)}.`;
}

/** What is said while no card is chosen: the widest bands, and what the picture cannot show. */
export function overview(cast: Cast, links: readonly Link[], show: Show): string[] {
  const top = bandsOf(cast, links)
    .filter((band) => band.kind === 'damage' && shown(show, band.party))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
  const lines = top.map((band) => widest(cast, band));
  if (!top.length) {
    lines.push(
      {
        all: 'Neither side took Hit Points from the other in any fight.',
        party: 'The party took no Hit Points from the monsters in any fight.',
        monsters: 'The monsters took no Hit Points from the party in any fight.',
      }[show],
    );
  }
  for (const party of [true, false]) {
    const own = links.reduce((sum, link) => {
      const from = cardOf(cast, link.from);
      return from.hero === party && cardOf(cast, link.to).hero === party ? sum + link.damage : sum;
    }, 0);
    if (own && shown(show, party)) {
      const [who, whose] = party ? ['The party', 'its'] : ['The monsters', 'their'];
      lines.push(
        `${who} also dealt ${decimal(own / cast.runs)} damage per fight to ${whose} own side.`,
      );
    }
  }
  return lines;
}

export interface DeedRow {
  name: string;
  used: string;
  damage: string;
  /** Of the most damaging of them, in percent. */
  width: number;
}

export interface CardStory {
  heading: string;
  lines: string[];
  deedsHeading: string;
  deeds: DeedRow[];
}

/** Hit Points or turns between a card and one node, over all fights. */
interface Part {
  id: string;
  sum: number;
}

/**
 * One field of the links, gathered by the node at the other end, the most first. The kinds that
 * stand on the card itself count as one: the words call all of them "one another".
 */
function parts(
  links: readonly Link[],
  card: Card,
  other: 'from' | 'to',
  field: keyof Link,
): Part[] {
  const sums = new Map<string, number>();
  for (const link of links) {
    const value = link[field] as number;
    const id = card.ids.includes(link[other]) ? card.ids[0] : link[other];
    if (value) sums.set(id, (sums.get(id) ?? 0) + value);
  }
  return [...sums].map(([id, sum]) => ({ id, sum })).sort((a, b) => b.sum - a.sum);
}

const totalOf = (list: readonly Part[]) => list.reduce((sum, part) => sum + part.sum, 0);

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

/** With it, whether a total stands beside its parts. */
function damageLines(cast: Cast, card: Card, links: readonly Link[]): [string[], boolean] {
  // Who hit a companion did not mean to; who healed one did.
  const said = teller(cast, card, true);
  const Who = capital(card.who);
  const sameSide = (id: string) => said.nodeOf(id).hero === card.hero;
  const dealt = parts(
    links.filter((link) => card.ids.includes(link.from)),
    card,
    'to',
    'damage',
  );
  const across = dealt.filter((part) => !sameSide(part.id));
  const amongThem = dealt.filter((part) => sameSide(part.id));
  const took = parts(
    links.filter((link) => card.ids.includes(link.to)),
    card,
    'from',
    'damage',
  );
  const otherSide = card.hero ? 'monsters' : 'party';
  const lines = [
    across.length
      ? `${Who} dealt ${said.total(across, 'damage', 'to')}`
      : `${Who} dealt no damage to the ${otherSide}.`,
  ];
  if (amongThem.length) {
    const also = `${said.They} also dealt ${said.each(totalOf(amongThem))} damage per fight to`;
    const side = card.hero || card.count > 1 ? 'their' : 'its';
    lines.push(
      amongThem.length === 1
        ? `${also} ${said.name(amongThem[0].id)}.`
        : `${also} ${side} own side: ${said.spread(amongThem, 'to')}.`,
    );
  }
  lines.push(
    took.length
      ? `${said.They} took ${said.total(took, 'damage', 'from')}`
      : `${said.They} took no damage.`,
  );
  return [lines, said.wasRounded()];
}

export const ROUNDED =
  'Each number is rounded by itself, so the parts can differ a little from the total.';

function healLines(cast: Cast, card: Card, links: readonly Link[]): string[] {
  const said = teller(cast, card);
  const mine = (id: string) => card.ids.includes(id);
  const gave = links.filter((link) => mine(link.from) && !mine(link.to));
  const self = links.filter((link) => mine(link.from) && mine(link.to));
  const got = links.filter((link) => !mine(link.from) && mine(link.to));
  const lines: string[] = [];
  const given = parts(gave, card, 'to', 'healing');
  if (given.length) {
    lines.push(`${said.They} gave back Hit Points: ${said.spread(given, 'to')} per fight.`);
  }
  const raised = totalOf(parts(gave, card, 'to', 'raised'));
  if (raised) {
    lines.push(
      `${said.They} brought companions back up from 0 Hit Points ${said.each(raised)} times per fight.`,
    );
  }
  const healed = totalOf(parts(self, card, 'to', 'healing'));
  if (healed) {
    lines.push(
      `${said.They} healed ${said.themselves} for ${said.each(healed)} Hit Points per fight.`,
    );
  }
  const rose = totalOf(parts(self, card, 'to', 'raised'));
  if (rose) {
    lines.push(
      `${said.They} got back up from 0 Hit Points by ${said.themselves === 'itself' ? 'its' : 'their'} own means ${said.each(rose)} times per fight.`,
    );
  }
  const received = parts(got, card, 'from', 'healing');
  if (received.length) {
    const from = listed(received.map((part) => said.name(part.id)));
    lines.push(
      `${said.They} got back ${said.each(totalOf(received))} Hit Points per fight from ${from}.`,
    );
  }
  return lines;
}

function turnLines(cast: Cast, card: Card, links: readonly Link[]): string[] {
  const said = teller(cast, card);
  const took = parts(
    links.filter((link) => card.ids.includes(link.from)),
    card,
    'to',
    'turnsTaken',
  );
  const lost = parts(
    links.filter((link) => card.ids.includes(link.to)),
    card,
    'from',
    'turnsTaken',
  );
  const lines: string[] = [];
  if (took.length) {
    const from = took.map((part) => `${said.name(part.id)} lost ${said.each(part.sum)} turns`);
    lines.push(`${said.They} kept the other side from acting: ${listed(from)} per fight.`);
  }
  if (lost.length) {
    const to = listed(lost.map((part) => said.name(part.id)));
    lines.push(`${said.They} lost ${said.each(totalOf(lost))} turns per fight to ${to}.`);
  }
  return lines;
}

/** How they came through the fights, in the words of the list further down the page. */
function fateLine(cast: Cast, card: Card, told: Told): string {
  if (card.hero) {
    const node = told.heroes[cast.cards.indexOf(card)];
    const fate = fateSaid(node, cast.runs);
    return node.came ? fate : `No turn came to them: every fight was over before one did. ${fate}`;
  }
  const nodes = told.monsters
    .filter((monster) => card.ids.includes(monster.slug))
    .map((monster) => monster.node);
  const fallen = nodes.reduce((sum, node) => sum + node.fallen, 0);
  return broughtDown(card.count, { ...nodes[0], fallen }, cast.runs);
}

const DEEDS_SHOWN = 5;

function deedRows(cast: Cast, card: Card, deeds: readonly Deed[]): DeedRow[] {
  const byName = new Map<string, { uses: number; damage: number }>();
  for (const { by, name, uses, damage } of deeds) {
    if (!card.ids.includes(by) || (!uses && !damage)) continue;
    const so = byName.get(name) ?? { uses: 0, damage: 0 };
    byName.set(name, { uses: so.uses + uses, damage: so.damage + damage });
  }
  const top = [...byName]
    .sort(([, a], [, b]) => b.damage - a.damage || b.uses - a.uses)
    .slice(0, DEEDS_SHOWN);
  const most = Math.max(1, ...top.map(([, deed]) => deed.damage));
  return top.map(([name, { uses, damage }]) => ({
    name,
    used: uses ? `used ${decimal(uses / cast.runs)} times` : '',
    damage: damage ? `${decimal(damage / cast.runs)} damage` : 'no damage',
    width: (100 * damage) / most,
  }));
}

/** True of the rows as `deedRows` sorts them; the simulator counts no healing by the deed. */
function deedsHeading(deeds: readonly DeedRow[], card: Card): string {
  const alone = card.hero || card.count > 1 ? 'they' : 'it';
  if (!deeds.length) return `${capital(alone)} used nothing in any fight.`;
  if (deeds.some((deed) => deed.width)) return 'What did the most damage, per fight';
  return `What ${alone} used most, per fight`;
}

export function cardStory(cast: Cast, card: Card, told: Told, flows: Flows): CardStory {
  const said = teller(cast, card);
  const rest = card.id === REST;
  const deeds = deedRows(cast, card, flows.deeds);
  const members = card.ids.map((id) => said.nodeOf(id).who.replace(/^the /, ''));
  const [damage, rounded] = damageLines(cast, card, flows.links);
  return {
    heading: card.hero ? `${card.title}, ${card.sub}` : card.title,
    lines: [
      ...(rest ? [`These are ${listed(members)}.`] : []),
      ...damage,
      ...healLines(cast, card, flows.links),
      ...turnLines(cast, card, flows.links),
      fateLine(cast, card, told),
      ...(rounded ? [ROUNDED] : []),
    ],
    deedsHeading: deedsHeading(deeds, card),
    deeds,
  };
}

// ---- The table -----------------------------------------------------------

export const COLUMNS = [
  { field: 'damage', head: 'Damage' },
  { field: 'toZero', head: 'Brought to 0 Hit Points' },
  { field: 'healing', head: 'Hit Points given back' },
  { field: 'raised', head: 'Brought back up from 0' },
  { field: 'turnsTaken', head: 'Turns the other side lost to them' },
] as const;

export interface TableRow {
  who: string;
  whom: string;
  cells: string[];
}

/** Everything the links hold that the columns show, kind by kind, however small. */
export function tableRows(cast: Cast, links: readonly Link[]): TableRow[] {
  const place = (id: string) => cast.all.findIndex((card) => card.ids[0] === id);
  return links
    .filter((link) => COLUMNS.some(({ field }) => link[field]))
    .sort((a, b) => place(a.from) - place(b.from) || place(a.to) - place(b.to))
    .map((link) => ({
      who: cast.all[place(link.from)].title,
      whom: cast.all[place(link.to)].title,
      cells: COLUMNS.map(({ field }) => (link[field] ? decimal(link[field] / cast.runs) : '0')),
    }));
}
