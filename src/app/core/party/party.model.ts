// What the Party Builder sends and reads. Field names follow the simulator's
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
}

export const CLASSES: readonly PartyClass[] = [
  { slug: 'barbarian', name: 'Barbarian', roles: ['tank', 'sustained-dps'] },
  { slug: 'bard', name: 'Bard', roles: ['buffer', 'healer', 'controller'] },
  { slug: 'cleric', name: 'Cleric', roles: ['healer'] },
  { slug: 'druid', name: 'Druid', roles: ['healer'] },
  { slug: 'fighter', name: 'Fighter', roles: ['tank', 'sustained-dps'] },
  { slug: 'monk', name: 'Monk', roles: ['burst', 'controller'] },
  { slug: 'paladin', name: 'Paladin', roles: ['tank', 'burst', 'buffer'] },
  { slug: 'ranger', name: 'Ranger', roles: ['sustained-dps', 'tank'] },
  { slug: 'rogue', name: 'Rogue', roles: ['burst', 'sustained-dps'] },
  { slug: 'sorcerer', name: 'Sorcerer', roles: ['burst', 'controller'] },
  { slug: 'warlock', name: 'Warlock', roles: ['sustained-dps', 'controller'] },
  { slug: 'wizard', name: 'Wizard', roles: ['controller', 'burst'] },
];

export function classOf(slug: string): PartyClass {
  return CLASSES.find((c) => c.slug === slug) ?? CLASSES[0];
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
}

export type SpellListKey = 'cantrips' | 'prepared' | 'magicalDiscoveries';

/** Slugs. A list that is left out means the standard one, `[]` means none. */
export interface SpellPicks {
  cantrips?: string[];
  prepared: string[];
  magicalDiscoveries?: string[];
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
  genome: { classSlug: string };
  /** One entry for the one class. */
  spells?: SpellPicks[];
}

/** A difficulty with its percentage, or a Challenge Rating, which takes none. */
export type Challenge = { shape: Shape } & (
  | { difficulty: Difficulty; percent: number; cr?: never }
  | { cr: number; difficulty?: never; percent?: never }
);

/**
 * The body of POST /api/party/simulate. The Function accepts these five fields
 * at the top and refuses every other one, a `level` too.
 */
export type SimulateRequest = {
  party: Member[];
  runs: number;
  seed: number;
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
