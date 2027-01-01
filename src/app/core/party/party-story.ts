// The story of the fight, as the simulator counts it when asked with `story`:
// reading it, and putting the stories of two steps together. It is read whole or
// not at all: a count that is missing, or that does not agree with the others,
// would make a sentence on the page false.

import { Json, arr, obj, str } from './read-json';

/** The ways a fight can end, from the best for the party to the worst. */
export const LADDER_STEPS = 6;

const NODE_FIELDS = [
  'came',
  'acted',
  'attacked',
  'helpedOnly',
  'helped',
  'other',
  'lost',
  'down',
  'dead',
  'struckBack',
  'wentDownFights',
  'firstDownRoundSum',
  'downBeforeFirstTurnFights',
  'broughtDown',
  'fallen',
] as const;
/** The kinds a turn can be: every turn that came is one of them. */
const KINDS = ['attacked', 'helpedOnly', 'other', 'lost', 'down', 'dead'] as const;
export const ENDINGS = ['won', 'lost', 'undecided'] as const;
/** The rows of the ladder that each of the three endings is made of. */
const ENDING_ROWS: Record<(typeof ENDINGS)[number], [number, number]> = {
  won: [0, 3],
  undecided: [3, 4],
  lost: [4, LADDER_STEPS],
};
const LINK_FIELDS = ['damage', 'toZero', 'kills', 'healing', 'raised', 'turnsTaken'] as const;
const DEED_FIELDS = ['uses', 'damage'] as const;
/** The start of a fight and the ends of its first twelve rounds. */
const COURSE_LENGTH = 13;

/** A hero's counts over all fights, or those of all monsters of one kind together. */
export type StoryNode = Record<(typeof NODE_FIELDS)[number], number>;

/** Fights by the round they ended in. */
type ByRound = Record<string, number>;

/** What one node did to another, or to itself, over all fights. */
export type Link = { from: string; to: string } & Record<(typeof LINK_FIELDS)[number], number>;

/** Something a node used, by its name, over all fights. */
export type Deed = { by: string; name: string } & Record<(typeof DEED_FIELDS)[number], number>;

/** The Hit Points each side had left, summed over the fights of one ending: start, then rounds. */
export interface HpGroup {
  fights: number;
  party: number[];
  monsters: number[];
}

/** Who did what to whom, and the Hit Points round by round. */
export interface Flows {
  links: Link[];
  deeds: Deed[];
  hp: Record<(typeof ENDINGS)[number], HpGroup>;
  /** Each side's Hit Points at their most in one fight. */
  hpMax: { party: number; monsters: number };
  /** By node. */
  hpLost: Record<string, number>;
}

export interface Story {
  /** Fights by how they ended, best first. */
  ladder: number[];
  rounds: { sum: number; min: number; max: number };
  endedIn: Record<(typeof ENDINGS)[number], ByRound>;
  /** By the hero's id in the answer, or the monster's slug. */
  nodes: Record<string, StoryNode>;
  /** Missing where the answer has none, or one that does not agree with the rest. */
  flows?: Flows;
}

const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isObject = (value: unknown) => typeof value === 'object' && value !== null;

function nodeOf(value: unknown, runs: number): StoryNode | null {
  const raw = obj(value);
  if (!NODE_FIELDS.every((field) => count(raw[field]))) return null;
  const node = Object.fromEntries(NODE_FIELDS.map((field) => [field, raw[field]])) as StoryNode;
  const kinds = KINDS.reduce((total, kind) => total + node[kind], 0);
  return kinds === node.came && node.wentDownFights <= runs ? node : null;
}

function byRound(value: unknown): ByRound | null {
  const entries = Object.entries(obj(value));
  if (!isObject(value) || !entries.every(([, fights]) => count(fights))) return null;
  return Object.fromEntries(entries) as ByRound;
}

type Row<F extends string, K extends string> = Record<F, number> & Record<K, string>;

/** The rows of a list, each with its names and counts, or `null` if one lacks any of them. */
function rows<K extends string, F extends string>(
  value: unknown,
  names: readonly K[],
  fields: readonly F[],
): Row<F, K>[] | null {
  if (!Array.isArray(value)) return null;
  const read = value.map((item) => {
    const raw = obj(item);
    const whole =
      names.every((name) => str(raw[name])) && fields.every((field) => count(raw[field]));
    const keys: string[] = [...names, ...fields];
    return whole ? (Object.fromEntries(keys.map((key) => [key, raw[key]])) as Row<F, K>) : null;
  });
  return read.every((row) => row !== null) ? read : null;
}

/** A side's Hit Points after each round: none above what that many fights can have. */
function courseOf(value: unknown, fights: number, max: number): number[] | null {
  const course = arr(value);
  const whole =
    Array.isArray(value) &&
    course.length <= COURSE_LENGTH &&
    (!fights || course.length > 0) &&
    course.every((left) => count(left) && left <= fights * max);
  return whole ? (course as number[]) : null;
}

function hpOf(value: unknown, ladder: number[], max: Flows['hpMax']): Flows['hp'] | null {
  const groups = ENDINGS.map((ending) => {
    const raw = obj(obj(value)[ending]);
    const fights = ladder.slice(...ENDING_ROWS[ending]).reduce((total, n) => total + n, 0);
    const party = courseOf(raw['party'], fights, max.party);
    const monsters = courseOf(raw['monsters'], fights, max.monsters);
    return raw['fights'] === fights && party && monsters && party.length === monsters.length
      ? { fights, party, monsters }
      : null;
  });
  if (!groups.every(Boolean)) return null;
  return Object.fromEntries(ENDINGS.map((ending, i) => [ending, groups[i]])) as Flows['hp'];
}

const totalOf = <T>(list: readonly T[], of: (item: T) => number) =>
  list.reduce((total, item) => total + of(item), 0);

// The sums that two parts of an answer give of the same thing: the page says
// both, so they must be the same.
function agree(links: Link[], deeds: Deed[], hpLost: Flows['hpLost'], nodes: Story['nodes']) {
  const ids = Object.keys(nodes);
  const known = (id: string) => id in nodes;
  return (
    links.every((link) => known(link.from) && known(link.to)) &&
    deeds.every((deed) => known(deed.by)) &&
    ids.every((id) => {
      const into = links.filter((link) => link.to === id);
      const from = links.filter((link) => link.from === id);
      return (
        totalOf(into, (link) => link.damage) === hpLost[id] &&
        totalOf(from, (link) => link.damage) ===
          totalOf(
            deeds.filter((deed) => deed.by === id),
            (deed) => deed.damage,
          ) &&
        // Turns that were lost, not all of them to somebody in the fight.
        totalOf(into, (link) => link.turnsTaken) <= nodes[id].lost
      );
    })
  );
}

// The three parts that came after the rest: together or not at all, and the rest
// of the story stands without them.
function flowsOf(raw: Json, ladder: number[], nodes: Story['nodes']): Flows | null {
  const links = rows(raw['links'], ['from', 'to'], LINK_FIELDS);
  const deeds = rows(raw['deeds'], ['by', 'name'], DEED_FIELDS);
  const most = obj(obj(raw['hp'])['hpMax']);
  const [party, monsters] = [most['party'], most['monsters']];
  if (!links || !deeds || !count(party) || !count(monsters) || !party || !monsters) return null;
  const lost = Object.keys(nodes).map((id) => [id, obj(obj(raw['nodes'])[id])['hpLost']] as const);
  if (!lost.every(([, hp]) => count(hp))) return null;
  const hpLost = Object.fromEntries(lost) as Flows['hpLost'];
  const hpMax = { party, monsters };
  const hp = hpOf(raw['hp'], ladder, hpMax);
  return hp && agree(links, deeds, hpLost, nodes) ? { links, deeds, hp, hpMax, hpLost } : null;
}

/** `null` where the answer has no story, or one at odds with its `runs` fights and `wins`. */
export function readStory(value: unknown, runs: number, wins: number): Story | null {
  const raw = obj(value);
  const ladder = arr(raw['ladder']);
  const rounds = obj(raw['rounds']);
  const [sum, min, max] = [rounds['sum'], rounds['min'], rounds['max']];
  const ended = ENDINGS.map((ending) => byRound(obj(raw['endedIn'])[ending]));
  const nodes = Object.entries(obj(raw['nodes'])).map(
    ([id, node]) => [id, nodeOf(node, runs)] as const,
  );
  const whole =
    ladder.length === LADDER_STEPS &&
    ladder.every(count) &&
    ladder.reduce((total, fights) => total + fights, 0) === runs &&
    // The first three rows are the fights the party won.
    ladder.slice(0, 3).reduce((total, fights) => total + fights, 0) === wins &&
    count(sum) &&
    count(min) &&
    count(max) &&
    ended.every(Boolean) &&
    nodes.every(([, node]) => node);
  if (!whole) return null;
  const story: Story = {
    ladder: ladder as number[],
    rounds: { sum, min, max },
    endedIn: Object.fromEntries(ENDINGS.map((ending, i) => [ending, ended[i]])) as Story['endedIn'],
    nodes: Object.fromEntries(nodes) as Story['nodes'],
  };
  const flows = flowsOf(raw, story.ladder, story.nodes);
  return flows ? { ...story, flows } : story;
}

function addByRound(a: ByRound, b: ByRound): ByRound {
  const sum = { ...a };
  for (const [round, fights] of Object.entries(b)) sum[round] = (sum[round] ?? 0) + fights;
  return sum;
}

function addNode(a: StoryNode, b: StoryNode): StoryNode {
  return Object.fromEntries(NODE_FIELDS.map((field) => [field, a[field] + b[field]])) as StoryNode;
}

// A node that only one step counted would be divided by the fights of both.
function sameIds(a: Story['nodes'], b: Story['nodes']): boolean {
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length && ids.every((id) => id in b);
}

function addNodes(a: Story['nodes'], b: Story['nodes']): Story['nodes'] {
  return Object.fromEntries(Object.entries(a).map(([id, node]) => [id, addNode(node, b[id])]));
}

/** Two lists as one, the rows with the same names added up. */
function addRows<K extends string, F extends string>(
  list: readonly Row<F, K>[],
  names: readonly K[],
  fields: readonly F[],
): Row<F, K>[] {
  const sums = new Map<string, Row<F, K>>();
  for (const row of list) {
    const key = JSON.stringify(names.map((name) => row[name]));
    const so = sums.get(key);
    sums.set(
      key,
      so
        ? {
            ...so,
            ...Object.fromEntries(fields.map((field) => [field, so[field] + row[field]])),
          }
        : row,
    );
  }
  return [...sums.values()];
}

// A fight that is over keeps what it had, so a shorter course goes on with its last value.
function addCourses(a: number[], b: number[]): number[] {
  const at = (course: number[], i: number) => course[i] ?? course.at(-1) ?? 0;
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => at(a, i) + at(b, i));
}

function addGroup(a: HpGroup, b: HpGroup): HpGroup {
  return {
    fights: a.fights + b.fights,
    party: addCourses(a.party, b.party),
    monsters: addCourses(a.monsters, b.monsters),
  };
}

// Shares of the Hit Points are of one fight's most, which the steps must have in common.
function addFlows(a: Flows, b: Flows): Flows | null {
  if (a.hpMax.party !== b.hpMax.party || a.hpMax.monsters !== b.hpMax.monsters) return null;
  return {
    links: addRows([...a.links, ...b.links], ['from', 'to'], LINK_FIELDS),
    deeds: addRows([...a.deeds, ...b.deeds], ['by', 'name'], DEED_FIELDS),
    hp: {
      won: addGroup(a.hp.won, b.hp.won),
      lost: addGroup(a.hp.lost, b.hp.lost),
      undecided: addGroup(a.hp.undecided, b.hp.undecided),
    },
    hpMax: a.hpMax,
    hpLost: Object.fromEntries(Object.entries(a.hpLost).map(([id, hp]) => [id, hp + b.hpLost[id]])),
  };
}

/**
 * The story of both steps' fights; `null` when one of the two came without its
 * own, or the two do not count the same heroes and monsters.
 */
export function mergeStories(a: Story | null, b: Story | null): Story | null {
  if (!a || !b || !sameIds(a.nodes, b.nodes)) return null;
  const flows = a.flows && b.flows && addFlows(a.flows, b.flows);
  const story: Story = {
    ladder: a.ladder.map((fights, i) => fights + b.ladder[i]),
    rounds: {
      sum: a.rounds.sum + b.rounds.sum,
      min: Math.min(a.rounds.min, b.rounds.min),
      max: Math.max(a.rounds.max, b.rounds.max),
    },
    endedIn: {
      won: addByRound(a.endedIn.won, b.endedIn.won),
      lost: addByRound(a.endedIn.lost, b.endedIn.lost),
      undecided: addByRound(a.endedIn.undecided, b.endedIn.undecided),
    },
    nodes: addNodes(a.nodes, b.nodes),
  };
  return flows ? { ...story, flows } : story;
}
