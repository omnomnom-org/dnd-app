// What the Encounter Simulator sends and reads. Field names follow the simulator's
// contract; answers are read defensively (see party-result.ts).

export const MAX_PARTY = 6;
export const MAX_MONSTERS = 30;
export const NAME_MAX = 40;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 20;
export const DEFAULT_LEVEL = 5;

export const ROLE_NAMES = {
  tank: 'Tank',
  'sustained-dps': 'Steady damage',
  burst: 'Burst damage',
  healer: 'Healer',
  controller: 'Controller',
  buffer: 'Support',
} as const;

export type PartyRole = keyof typeof ROLE_NAMES;

export interface PartyClass {
  slug: string;
  name: string;
  /** The roles the simulator offers for this class; the first is the default. */
  roles: readonly PartyRole[];
  /** How each role arranges six numbers: see `ScoreOrder`. */
  orders: Partial<Record<PartyRole, ScoreOrder>>;
  /** The weapons a person may name; left out where the simulator takes none. */
  weapons?: readonly string[];
  // What the hands of one hold: see party-hands.ts.
  /** The roles whose own weapon takes both hands. */
  bothHands?: readonly PartyRole[];
  /** The roles that carry a shield by themselves, where that costs the second weapon. */
  ownShield?: readonly PartyRole[];
  /**
   * When they carry a second weapon that can be magic: always, with a bow only, or
   * unless they have a one-handed weapon and a shield. Left out: never.
   */
  second?: 'always' | 'with-bow' | 'unless-shield';
}

/** For Strength to Charisma the place of each one's number, the highest number first. */
export type ScoreOrder = readonly number[];

/** The weapons the simulator has. */
export const WEAPONS = [
  'Greataxe',
  'Greatsword',
  'Longsword',
  'Rapier',
  'Shortsword',
  'Handaxe',
  'Longbow',
  'Shortbow',
] as const;

// A rogue is refused the others.
const ROGUE_WEAPONS = ['Rapier', 'Shortsword', 'Handaxe', 'Shortbow'];

// The orders of the simulator's own scores by role, which are the same for every
// role of a class today.
const STRENGTH: ScoreOrder = [0, 2, 1, 5, 3, 4];
const CHARISMA: ScoreOrder = [5, 1, 2, 4, 3, 0];

export const CLASSES: readonly PartyClass[] = [
  {
    slug: 'barbarian',
    name: 'Barbarian',
    roles: ['tank', 'sustained-dps'],
    orders: { tank: STRENGTH, 'sustained-dps': STRENGTH },
    weapons: WEAPONS,
    bothHands: ['sustained-dps'],
  },
  {
    slug: 'bard',
    name: 'Bard',
    roles: ['buffer', 'healer', 'controller'],
    orders: { buffer: CHARISMA, healer: CHARISMA, controller: CHARISMA },
  },
  {
    slug: 'cleric',
    name: 'Cleric',
    roles: ['healer'],
    orders: { healer: [2, 3, 1, 5, 0, 4] },
  },
  {
    slug: 'druid',
    name: 'Druid',
    roles: ['healer'],
    orders: { healer: [5, 2, 1, 3, 0, 4] },
  },
  {
    slug: 'fighter',
    name: 'Fighter',
    roles: ['tank', 'sustained-dps'],
    orders: { tank: STRENGTH, 'sustained-dps': STRENGTH },
    weapons: WEAPONS,
    bothHands: ['sustained-dps'],
    second: 'with-bow',
  },
  {
    slug: 'monk',
    name: 'Monk',
    roles: ['burst', 'controller'],
    orders: { burst: [3, 0, 2, 4, 1, 5], controller: [3, 0, 2, 4, 1, 5] },
  },
  {
    slug: 'paladin',
    name: 'Paladin',
    roles: ['tank', 'burst', 'buffer'],
    orders: { tank: [0, 4, 1, 5, 3, 2], burst: [0, 4, 1, 5, 3, 2], buffer: [0, 4, 1, 5, 3, 2] },
    weapons: WEAPONS,
    bothHands: ['burst'],
  },
  {
    slug: 'ranger',
    name: 'Ranger',
    roles: ['sustained-dps', 'tank'],
    orders: { 'sustained-dps': [3, 0, 1, 4, 2, 5], tank: [3, 0, 1, 4, 2, 5] },
    weapons: WEAPONS,
    bothHands: ['sustained-dps'],
    ownShield: ['tank'],
    second: 'unless-shield',
  },
  {
    slug: 'rogue',
    name: 'Rogue',
    roles: ['burst', 'sustained-dps'],
    orders: { burst: [5, 0, 1, 3, 2, 4], 'sustained-dps': [5, 0, 1, 3, 2, 4] },
    weapons: ROGUE_WEAPONS,
    second: 'always',
  },
  {
    slug: 'sorcerer',
    name: 'Sorcerer',
    roles: ['burst', 'controller'],
    orders: { burst: CHARISMA, controller: CHARISMA },
  },
  {
    slug: 'warlock',
    name: 'Warlock',
    roles: ['sustained-dps', 'controller'],
    orders: { 'sustained-dps': [5, 2, 1, 4, 3, 0], controller: [5, 2, 1, 4, 3, 0] },
  },
  {
    slug: 'wizard',
    name: 'Wizard',
    roles: ['controller', 'burst'],
    orders: { controller: [5, 2, 1, 0, 3, 4], burst: [5, 2, 1, 0, 3, 4] },
  },
];

export function classOf(slug: string): PartyClass {
  return CLASSES.find((c) => c.slug === slug) ?? CLASSES[0];
}

/** A magic item of a character: the item, or the kind of it, as the simulator names it. */
export interface ItemPick {
  item: string;
  /** `on`: the hand of a magic weapon, left out for the main one. `base`: what armor it is. */
  choices?: { on?: 'second'; base?: string };
}

export interface Hero {
  /** Page-local; the simulator numbers heroes by their place in the party. */
  id: number;
  name: string;
  classSlug: string;
  role: PartyRole;
  level: number;
  /** Spells the person picked; left out while the class's standard list is played. */
  spells?: SpellPicks;
  /** Left out until somebody chooses; the role gives the scores then. */
  scores?: ScoreChoice;
  /** The weapon the person named; left out while the role picks it. */
  weapon?: string;
  /** Left out until somebody picks one; the two best scores get +2 and +1 then. */
  background?: BackgroundPick;
  /** The feats somebody picked, and what is chosen about them. */
  feats?: FeatPick[];
  /** The magic items somebody picked, in the order they were picked. */
  items?: ItemPick[];
  /** Left out until somebody picks one: they play without a species' traits. */
  species?: SpeciesPick;
}

/** A species, and the ancestor, lineage, gift or legacy where it has them. */
export interface SpeciesPick {
  species: string;
  option?: string;
  /** The cantrip of a high elf; none is Prestidigitation. */
  cantrip?: string;
}

export interface BackgroundPick {
  slug: string;
  /** Three names, each +1: one ability twice and another once, or three once each. */
  raise?: AbilityKey[];
}

/** A level of the class, the background (only its choices stand here), being human, or somebody else. */
export const FEAT_SOURCES = ['class', 'background', 'species', 'other'] as const;

export interface FeatPick {
  feat: string;
  from: (typeof FEAT_SOURCES)[number];
  /** The class level that gives it, with `class` alone. */
  level?: number;
  choices?: FeatChoices;
}

/** Whose spells Magic Initiate takes. */
export const MAGIC_LISTS = ['cleric', 'druid', 'wizard'] as const;

export interface FeatChoices {
  /** Each name +1: the same one twice for +2. */
  raise?: AbilityKey[];
  /** Alert: never trade places in the turn order. */
  swap?: 'never';
  list?: (typeof MAGIC_LISTS)[number];
}

/** Strength to Charisma: the order of every list of six on this page. */
export const ABILITIES = [
  { key: 'str', name: 'Strength' },
  { key: 'dex', name: 'Dexterity' },
  { key: 'con', name: 'Constitution' },
  { key: 'int', name: 'Intelligence' },
  { key: 'wis', name: 'Wisdom' },
  { key: 'cha', name: 'Charisma' },
] as const;

export type AbilityKey = (typeof ABILITIES)[number]['key'];
export type AbilityScores = Record<AbilityKey, number>;

export const STANDARD_ARRAY: readonly number[] = [15, 14, 13, 12, 10, 8];
export const MIN_SHEET_SCORE = 1;
export const MAX_SHEET_SCORE = 30;
/** What three d6 can give. */
export const MIN_ROLLED_SCORE = 3;
export const MAX_ROLLED_SCORE = 18;

/** The ways to choose the ability scores, in the order the page offers them. */
export const SCORE_WAYS = [
  { value: 'role', label: 'By the role' },
  { value: 'array', label: 'Standard array' },
  { value: 'rolled', label: 'Rolled' },
  { value: 'sheet', label: 'From my sheet' },
] as const;

export type ScoreWay = (typeof SCORE_WAYS)[number]['value'];

/** Every way keeps its own while another one is chosen. */
export interface ScoreChoice {
  way: ScoreWay;
  /** The six fields of the sheet as typed; '' while empty. */
  sheet: readonly string[];
  /** The standard array as arranged by hand; left out while the role's order stands. */
  order?: HandOrder;
  /** Four dice for each of the six numbers, once rolled. */
  dice?: readonly (readonly number[])[];
  /** Numbers typed in, and whether they are the ones taken instead of the dice. */
  own?: readonly string[];
  typed?: boolean;
  /** The rolled numbers arranged by hand: places in the list from the highest down. */
  rolledOrder?: HandOrder;
  /** The typed numbers arranged by hand, apart from the dice. */
  ownOrder?: HandOrder;
}

/** An order set by hand belongs to the class and role it was set for. */
export interface HandOrder {
  places: ScoreOrder;
  classSlug: string;
  role: PartyRole;
}

export type SpellListKey = 'cantrips' | 'prepared' | 'magicalDiscoveries' | 'mysticArcanum';

/** Slugs. A list that is left out means the standard one, `[]` means none. */
export interface SpellPicks {
  cantrips?: string[];
  prepared: string[];
  magicalDiscoveries?: string[];
  mysticArcanum?: string[];
}

export type Difficulty = 'low' | 'moderate' | 'high';
export type Shape = 'single' | 'pack' | 'swarm' | 'mixed';

export const DIFFICULTIES: readonly { value: Difficulty; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'high', label: 'High' },
];

export const SHAPES: readonly { value: Shape; label: string }[] = [
  { value: 'single', label: 'One big monster' },
  { value: 'pack', label: 'A few alike' },
  { value: 'swarm', label: 'A swarm' },
  { value: 'mixed', label: 'Mixed' },
];

/** Harder or easier than the book's fight: more or less experience budget. */
export const PERCENTS: readonly { value: number; label: string }[] = [
  { value: -50, label: '50% less' },
  { value: -25, label: '25% less' },
  { value: 0, label: 'As the book says' },
  { value: 25, label: '25% more' },
  { value: 50, label: '50% more' },
  { value: 100, label: '100% more' },
];

/** A rating is asked for as the XP of one such monster; the simulator has none of 0, 18 and 25 to 29. */
export const CHALLENGE_RATINGS: readonly number[] = [
  0.125,
  0.25,
  0.5,
  ...Array.from({ length: 24 }, (_, i) => i + 1).filter((cr) => cr !== 18),
  30,
];

/** The ways to choose the fight, in the order the page offers them. */
export const MODES: readonly { value: Fight['kind']; label: string }[] = [
  { value: 'difficulty', label: 'By difficulty' },
  { value: 'cr', label: 'By Challenge Rating' },
  { value: 'monsters', label: 'Pick monsters' },
];

export interface MonsterPick {
  slug: string;
  name: string;
  cr: number | null;
  count: number;
}

/** What is chosen in the fight panel; every way keeps its own while switching. */
export interface FightSettings {
  mode: Fight['kind'];
  difficulty: Difficulty;
  percent: number;
  shape: Shape;
  cr: number;
  /** The kind of group of the Challenge Rating way; `shape` is that of the difficulty way. */
  crShape: Shape;
  picks: readonly MonsterPick[];
}

export const DEFAULT_FIGHT: FightSettings = {
  mode: 'difficulty',
  difficulty: 'moderate',
  percent: 0,
  shape: 'mixed',
  cr: DEFAULT_LEVEL,
  crShape: 'single',
  picks: [],
};

export type Fight =
  | { kind: 'difficulty'; difficulty: Difficulty; percent: number; shape: Shape }
  | { kind: 'cr'; cr: number; shape: Shape }
  | { kind: 'monsters'; picks: readonly MonsterPick[] };

/** A row of GET /api/party/monsters. */
export interface MonsterInfo {
  slug: string;
  name: string;
  cr: number | null;
  hasAttack: boolean;
}

export interface Enemy {
  monsterSlug: string;
  count: number;
}

export interface Member {
  type: 'build';
  level: number;
  name: string;
  role: PartyRole;
  /** `abilityAssignment` is a `ScoreOrder` of the standard array. */
  genome: { classSlug: string; abilityAssignment?: number[]; weaponName?: string };
  /** The scores as they are played; never beside an `abilityAssignment`. */
  abilityScores?: AbilityScores;
  /** Six rolled numbers, arranged, before anything is added to them. */
  baseScores?: AbilityScores;
  /** One entry for the one class. */
  spells?: SpellPicks[];
  background?: BackgroundPick;
  feats?: FeatPick[];
  items?: ItemPick[];
  species?: SpeciesPick;
}

/** A difficulty with its percentage, or a Challenge Rating, which takes none. */
export type Challenge = { shape: Shape } & (
  | { difficulty: Difficulty; percent: number; cr?: never }
  | { cr: number; difficulty?: never; percent?: never }
);

/**
 * The body of POST /api/party/simulate. The Function accepts these fields at
 * the top and refuses every other one, a `level` too.
 */
export type SimulateRequest = {
  party: Member[];
  runs: number;
  seed: number;
  /** Asks for the counts behind the story of the fight. */
  story: boolean;
  /** Asks for one to three of these fights round by round. */
  storyFights?: { seed: number; run: number }[];
} & ({ enemies: Enemy[]; challenge?: never } | { challenge: Challenge; enemies?: never });

export function fightOf(settings: FightSettings): Fight {
  const { mode, difficulty, percent, shape, cr, crShape, picks } = settings;
  if (mode === 'monsters') return { kind: 'monsters', picks };
  if (mode === 'cr') return { kind: 'cr', cr, shape: crShape };
  return { kind: 'difficulty', difficulty, percent, shape };
}

/** A typed whole number inside the range, or `null` while it is not one yet. */
export function wholeIn(raw: string, min: number, max: number): number | null {
  const value = Number(raw);
  return raw.trim() !== '' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : null;
}

/** What a number field shows after it is left: in range, else the value before. */
export function clampWhole(raw: string, min: number, max: number, before: number): number {
  const value = Math.floor(Number(raw));
  return raw.trim() === '' || Number.isNaN(value) ? before : Math.min(max, Math.max(min, value));
}

/** "1/4" for the small challenge ratings, "—" when unknown. */
export function crText(cr: number | null): string {
  if (cr === null) return '—';
  if (cr > 0 && cr < 1) return `1/${Math.round(1 / cr)}`;
  return String(cr);
}
