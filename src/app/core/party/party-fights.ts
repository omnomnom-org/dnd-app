// The fights the simulator tells round by round, when asked with `storyFights`:
// reading them, and holding each against the fight that was asked for. A fight
// is shown whole and as it was counted, or not at all.

import { Json, arr, obj, str } from './read-json';
import { Example, count } from './party-story';
import { Enemy } from './party.model';

/** The kinds a turn can be, as `story` counts them. */
const KINDS = ['attacked', 'helpedOnly', 'other', 'lost', 'down', 'dead'] as const;
const STATES = ['up', 'down', 'dead'] as const;
const SIDES = ['party', 'enemy'] as const;
/** The step of `story.ladder` that nobody won; those before it the party won. */
const UNDECIDED = 3;

export type TurnKind = (typeof KINDS)[number];
export type State = (typeof STATES)[number];

/** What a deed did to one creature. */
export interface Hit {
  on: string;
  /** The Hit Points it lost by it. */
  taken: number;
  toZero: boolean;
  kill: boolean;
  missed: boolean;
  /** A saving throw succeeded against it. */
  saved: boolean;
  /** Death saves failed by being hit at 0 Hit Points. */
  failedSaves: number;
}

export interface Heal {
  on: string;
  amount: number;
  /** Back up from 0 Hit Points. */
  raised: boolean;
}

export interface Condition {
  on: string;
  what: string;
}

export interface FightDeed {
  by: string;
  name: string;
  /** False for what nobody chose to do: Regeneration, lasting damage, an aura. */
  used: boolean;
  /** Not on the turn of the one it is by. */
  outOfTurn: boolean;
  hits: Hit[];
  healed: Heal[];
  conditions: Condition[];
}

export interface Turn {
  id: string;
  kind: TurnKind;
  /** Who held them, and with what, where that can be named. */
  lostTo: { by: string; with: string } | null;
  died: boolean;
  deeds: FightDeed[];
}

export interface Round {
  turns: Turn[];
  /** By creature, as they stood at the end of it. */
  hp: Record<string, number>;
  state: Record<string, State>;
}

export interface Creature {
  id: string;
  name: string;
  /** The hero's id, or the monster's slug: the node of the story. */
  node: string;
  side: (typeof SIDES)[number];
  maxHp: number;
}

export interface ToldFight {
  /** What it was asked for as. */
  example: Example;
  /** In the order of Initiative. */
  creatures: Creature[];
  rounds: Round[];
}

/** What the fights must agree with: those that were counted, and who was in them. */
export interface Counted {
  /** The ids of the heroes' nodes. */
  heroes: readonly string[];
  enemies: readonly Enemy[];
  rules: number | null;
}

type Ids = ReadonlySet<string>;

/** Every item read, or `null` if one cannot be. */
function all<T>(value: unknown, read: (item: Json) => T | null): T[] | null {
  if (!Array.isArray(value)) return null;
  const list = value.map((item) => read(obj(item)));
  return list.every((item) => item !== null) ? list : null;
}

const isBool = (value: unknown) => typeof value === 'boolean';
const maybeBool = (value: unknown) => value === undefined || isBool(value);
const oneOf = <T extends string>(words: readonly T[], value: unknown): value is T =>
  (words as readonly unknown[]).includes(value);

function hitOf(raw: Json, ids: Ids): Hit | null {
  const { taken, toZero, kill, missed, saved } = raw;
  const failedSaves = raw['failedSaves'] ?? 0;
  const on = str(raw['on']);
  const whole =
    ids.has(on) &&
    count(taken) &&
    count(failedSaves) &&
    [toZero, kill].every(isBool) &&
    [missed, saved].every(maybeBool);
  if (!whole) return null;
  const flags = { toZero: !!toZero, kill: !!kill, missed: !!missed, saved: !!saved };
  return { on, taken, failedSaves, ...flags };
}

function healOf(raw: Json, ids: Ids): Heal | null {
  const { amount, raised } = raw;
  const on = str(raw['on']);
  return ids.has(on) && count(amount) && isBool(raised) ? { on, amount, raised: !!raised } : null;
}

function conditionOf(raw: Json, ids: Ids): Condition | null {
  const [on, what] = [str(raw['on']), str(raw['what'])];
  return ids.has(on) && what ? { on, what } : null;
}

function deedOf(raw: Json, ids: Ids): FightDeed | null {
  const [by, name] = [str(raw['by']), str(raw['name'])];
  const { used, outOfTurn } = raw;
  const hits = all(raw['hits'], (hit) => hitOf(hit, ids));
  const healed = all(raw['healed'], (heal) => healOf(heal, ids));
  const conditions = all(raw['conditions'], (condition) => conditionOf(condition, ids));
  const whole = ids.has(by) && name && isBool(used) && isBool(outOfTurn);
  if (!whole || !hits || !healed || !conditions) return null;
  return { by, name, used: !!used, outOfTurn: !!outOfTurn, hits, healed, conditions };
}

/** `undefined` where what is there names nobody in the fight. */
function holdOf(value: unknown, ids: Ids): Turn['lostTo'] | undefined {
  if (value === undefined) return null;
  const by = str(obj(value)['by']);
  return ids.has(by) ? { by, with: str(obj(value)['with']) } : undefined;
}

function turnOf(raw: Json, ids: Ids): Turn | null {
  const id = str(raw['id']);
  const { kind, died } = raw;
  const lostTo = holdOf(raw['lostTo'], ids);
  const deeds = all(raw['deeds'], (deed) => deedOf(deed, ids));
  const whole = ids.has(id) && oneOf(KINDS, kind) && maybeBool(died);
  if (!whole || lostTo === undefined || !deeds) return null;
  return { id, kind, lostTo, died: !!died, deeds };
}

/** A value for every creature, or `null`. */
function forAll<T>(value: unknown, ids: Ids, whole: (item: unknown) => item is T) {
  const raw = obj(value);
  const entries = [...ids].map((id) => [id, raw[id]] as const);
  return entries.every(([, item]) => whole(item))
    ? (Object.fromEntries(entries) as Record<string, T>)
    : null;
}

function roundOf(raw: Json, number: number, ids: Ids): Round | null {
  const turns = all(raw['turns'], (turn) => turnOf(turn, ids));
  const hp = forAll(raw['hpAtEnd'], ids, count);
  const state = forAll(raw['stateAtEnd'], ids, (item): item is State => oneOf(STATES, item));
  return raw['round'] === number && turns && hp && state ? { turns, hp, state } : null;
}

/** Everybody in the fight, each once, in the order of Initiative. */
function creaturesOf(raw: Json): Creature[] | null {
  const creatures = obj(raw['creatures']);
  const order = arr(raw['order']).map(str);
  const once =
    order.length === Object.keys(creatures).length &&
    new Set(order).size === order.length &&
    order.every((id) => Object.hasOwn(creatures, id));
  if (!once) return null;
  const list = order.map((id): Creature | null => {
    const of = obj(creatures[id]);
    const [name, node] = [str(of['name']), str(of['node'])];
    const { side } = of;
    const maxHp = obj(raw['maxHp'])[id];
    const whole = name && node && oneOf(SIDES, side) && count(maxHp) && maxHp > 0;
    return whole ? { id, name, node, side, maxHp } : null;
  });
  return list.every((creature) => creature !== null) ? list : null;
}

// The same names as often, in any order.
function sameNames(a: readonly string[], b: readonly string[]): boolean {
  const listed = (names: readonly string[]) =>
    JSON.stringify([...names].sort((one, other) => one.localeCompare(other)));
  return listed(a) === listed(b);
}

// The heroes and as many monsters of each kind as were fought, and nobody else.
function areThose(creatures: readonly Creature[], { heroes, enemies }: Counted): boolean {
  const named = (side: Creature['side']) =>
    creatures.filter((creature) => creature.side === side).map((creature) => creature.node);
  const foes = enemies.flatMap((enemy) =>
    Array.from({ length: enemy.count }, () => enemy.monsterSlug),
  );
  return sameNames(named('party'), heroes) && sameNames(named('enemy'), foes);
}

// A lost fight in which the last of both sides fell at once is won by nobody, as told.
const winnersOf = (ending: number) => {
  if (ending === UNDECIDED) return [null];
  return ending < UNDECIDED ? ['party'] : ['enemy', null];
};

// The fight that was asked for, by all that both sides say of it.
function isAsked(raw: Json, rounds: number, { seed, run, step, rounds: counted }: Example) {
  return (
    raw['seed'] === seed &&
    raw['run'] === run &&
    raw['ending'] === step &&
    winnersOf(step).includes(raw['winner'] as string | null) &&
    raw['roundCount'] === rounds &&
    rounds === counted
  );
}

function fightOf(raw: Json, example: Example, counted: Counted): ToldFight | null {
  const creatures = creaturesOf(raw);
  if (!creatures || !areThose(creatures, counted)) return null;
  const ids = new Set(creatures.map((creature) => creature.id));
  const list = arr(raw['rounds']);
  const rounds = list.map((round, i) => roundOf(obj(round), i + 1, ids));
  const whole = isAsked(raw, list.length, example) && rounds.every((round) => round !== null);
  return whole ? { example, creatures, rounds } : null;
}

/**
 * Those of the fights asked for that are the fight counted, in the order asked.
 * `absent` where the answer tells none at all, from a simulator that does not know
 * the question; `changed` where the rules are no longer those played with.
 */
export function readFights(
  body: unknown,
  picks: readonly Example[],
  counted: Counted,
): ToldFight[] | 'absent' | 'changed' {
  const answer = obj(body);
  const told = answer['storyFights'];
  if (!Array.isArray(told)) return 'absent';
  const version = obj(answer['engine'])['rulesVersion'];
  const rules = typeof version === 'number' ? version : null;
  if (rules !== counted.rules) return 'changed';
  return picks.flatMap((example, i) => fightOf(obj(told[i]), example, counted) ?? []);
}
