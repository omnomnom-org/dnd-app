// The story of the fight, as the simulator counts it when asked with `story`:
// reading it, and putting the stories of two steps together. It is read whole or
// not at all: a count that is missing would make a sentence on the page false.

import { arr, obj } from './read-json';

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
const ENDINGS = ['won', 'lost', 'undecided'] as const;

/** A hero's counts over all fights, or those of all monsters of one kind together. */
export type StoryNode = Record<(typeof NODE_FIELDS)[number], number>;

/** Fights by the round they ended in. */
type ByRound = Record<string, number>;

export interface Story {
  /** Fights by how they ended, best first. */
  ladder: number[];
  rounds: { sum: number; min: number; max: number };
  endedIn: Record<(typeof ENDINGS)[number], ByRound>;
  /** By the hero's id in the answer, or the monster's slug. */
  nodes: Record<string, StoryNode>;
}

const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isObject = (value: unknown) => typeof value === 'object' && value !== null;

function nodeOf(value: unknown): StoryNode | null {
  const raw = obj(value);
  if (!NODE_FIELDS.every((field) => count(raw[field]))) return null;
  return Object.fromEntries(NODE_FIELDS.map((field) => [field, raw[field]])) as StoryNode;
}

function byRound(value: unknown): ByRound | null {
  const entries = Object.entries(obj(value));
  if (!isObject(value) || !entries.every(([, fights]) => count(fights))) return null;
  return Object.fromEntries(entries) as ByRound;
}

/** `null` where the answer has no story, or one that does not add up to its `runs` fights. */
export function readStory(value: unknown, runs: number): Story | null {
  const raw = obj(value);
  const ladder = arr(raw['ladder']);
  const rounds = obj(raw['rounds']);
  const [sum, min, max] = [rounds['sum'], rounds['min'], rounds['max']];
  const ended = ENDINGS.map((ending) => byRound(obj(raw['endedIn'])[ending]));
  const nodes = Object.entries(obj(raw['nodes'])).map(([id, node]) => [id, nodeOf(node)] as const);
  const whole =
    ladder.length === LADDER_STEPS &&
    ladder.every(count) &&
    ladder.reduce((total, fights) => total + fights, 0) === runs &&
    count(sum) &&
    count(min) &&
    count(max) &&
    ended.every(Boolean) &&
    nodes.every(([, node]) => node);
  if (!whole) return null;
  return {
    ladder: ladder as number[],
    rounds: { sum, min, max },
    endedIn: Object.fromEntries(ENDINGS.map((ending, i) => [ending, ended[i]])) as Story['endedIn'],
    nodes: Object.fromEntries(nodes) as Story['nodes'],
  };
}

function addByRound(a: ByRound, b: ByRound): ByRound {
  const sum = { ...a };
  for (const [round, fights] of Object.entries(b)) sum[round] = (sum[round] ?? 0) + fights;
  return sum;
}

function addNode(a: StoryNode, b: StoryNode): StoryNode {
  return Object.fromEntries(NODE_FIELDS.map((field) => [field, a[field] + b[field]])) as StoryNode;
}

function addNodes(a: Story['nodes'], b: Story['nodes']): Story['nodes'] {
  const sum = { ...a };
  for (const [id, node] of Object.entries(b)) sum[id] = sum[id] ? addNode(sum[id], node) : node;
  return sum;
}

/** The story of both steps' fights; `null` when one of the two came without its own. */
export function mergeStories(a: Story | null, b: Story | null): Story | null {
  if (!a || !b) return null;
  return {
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
}
