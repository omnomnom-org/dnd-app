import {
  ABILITIES,
  BackgroundPick,
  CHALLENGE_RATINGS,
  CLASSES,
  DEFAULT_FIGHT,
  DEFAULT_LEVEL,
  DIFFICULTIES,
  FEAT_SOURCES,
  FeatChoices,
  FeatPick,
  ItemPick,
  FightSettings,
  HandOrder,
  Hero,
  MAGIC_LISTS,
  MAX_LEVEL,
  MAX_MONSTERS,
  MAX_PARTY,
  MIN_LEVEL,
  MODES,
  MonsterPick,
  NAME_MAX,
  PERCENTS,
  PartyClass,
  ROLE_NAMES,
  SCORE_WAYS,
  SHAPES,
  ScoreChoice,
  SpeciesPick,
  SpellPicks,
} from './party.model';
import { MAX_FEATS, abilityKeys, sentFeats } from './party-feats';
import { MAX_ITEMS } from './party-items';
import { choiceOf, sentScores } from './party-scores';
import { arr, obj, str } from './read-json';

/** The party as the browser keeps it. Results, undo and what is open are not kept. */
export interface PartyDraft {
  heroes: Hero[];
  fight: FightSettings;
  /** The level of the whole party, for the next character. */
  level: number;
}

export interface ReadDraft {
  draft: PartyDraft;
  /** Stored characters that are left out. */
  lost: number;
  /** Of those, the ones that can be read and only do not fit. */
  over: number;
}

export const STORAGE_KEY = 'party-builder';
const VERSION = 1;
const MAX_PICKS = 60;
/** No stored slug, typed number or monster name is longer than this. */
const MAX_TEXT = 80;

export const writeDraft = ({ heroes, fight, level }: PartyDraft): string =>
  JSON.stringify({ v: VERSION, level, heroes, fight });

const whole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

const oneOf = <T>(choices: readonly { value: T }[], value: unknown, fallback: T): T =>
  choices.find((choice) => choice.value === value)?.value ?? fallback;

/** `null` when nothing is stored, `'unreadable'` when it is not a party this page wrote. */
export function readDraft(raw: string | null): ReadDraft | 'unreadable' | null {
  if (raw === null) return null;
  let stored: unknown;
  try {
    stored = JSON.parse(raw);
  } catch {
    return 'unreadable';
  }
  const { v, level, heroes, fight } = obj(stored);
  if (v !== VERSION || !Array.isArray(heroes)) return 'unreadable';
  const readable = heroes.flatMap((hero) => readHero(hero) ?? []);
  const read = readable.slice(0, MAX_PARTY);
  return {
    draft: {
      heroes: read.map((hero, i) => ({ ...hero, id: i + 1 })),
      fight: readFight(fight),
      level: whole(level, MIN_LEVEL, MAX_LEVEL) ? level : DEFAULT_LEVEL,
    },
    lost: heroes.length - read.length,
    over: readable.length - read.length,
  };
}

/** `null` without a class this page knows; any other bad field falls back. */
function readHero(value: unknown): Omit<Hero, 'id'> | null {
  const raw = obj(value);
  const found = CLASSES.find((c) => c.slug === raw['classSlug']);
  if (!found) return null;
  const { level, role } = raw;
  const spells = readSpells(raw['spells']);
  const scores = readScores(raw['scores']);
  const weapon = found.weapons?.find((w) => w === raw['weapon']);
  const background = readBackground(raw['background']);
  const feats = arr(raw['feats'])
    .flatMap((pick) => readFeat(pick) ?? [])
    // More than a character can have is said on the card, never dropped. This bound is
    // above all the page itself lets anybody pick.
    .slice(0, 2 * MAX_FEATS);
  const items = arr(raw['items'])
    .flatMap((pick) => readItemPick(pick) ?? [])
    .slice(0, 2 * MAX_ITEMS);
  const species = readSpeciesPick(raw['species']);
  return {
    name: str(raw['name']).slice(0, NAME_MAX),
    classSlug: found.slug,
    role: found.roles.find((r) => r === role) ?? found.roles[0],
    level: whole(level, MIN_LEVEL, MAX_LEVEL) ? level : DEFAULT_LEVEL,
    ...(spells && { spells }),
    ...(scores && { scores }),
    ...(weapon && { weapon }),
    ...(background && { background }),
    ...(feats.length && { feats }),
    ...(items.length && { items }),
    ...(species && { species }),
  };
}

/** A stored slug, or '' where there is none. */
const slugOf = (value: unknown): string => str(value).slice(0, MAX_TEXT);

function readSpeciesPick(value: unknown): SpeciesPick | undefined {
  const raw = obj(value);
  const species = slugOf(raw['species']);
  if (!species) return undefined;
  const option = slugOf(raw['option']);
  const cantrip = slugOf(raw['cantrip']);
  return { species, ...(option && { option }), ...(cantrip && { cantrip }) };
}

function readItemPick(value: unknown): ItemPick | null {
  const raw = obj(value);
  const item = slugOf(raw['item']);
  if (!item) return null;
  const choices = obj(raw['choices']);
  const base = slugOf(choices['base']);
  const second = choices['on'] === 'second';
  return {
    item,
    ...((second || base) && {
      choices: { ...(second && { on: 'second' }), ...(base && { base }) },
    }),
  };
}

function readBackground(value: unknown): BackgroundPick | undefined {
  const raw = obj(value);
  const slug = slugOf(raw['slug']);
  if (!slug) return undefined;
  const raise = abilityKeys(raw['raise']).slice(0, 3);
  return { slug, ...(raise.length && { raise }) };
}

function readFeat(value: unknown): FeatPick | null {
  const raw = obj(value);
  const feat = slugOf(raw['feat']);
  const from = FEAT_SOURCES.find((source) => source === raw['from']);
  const level = from === 'class' ? raw['level'] : undefined;
  if (!feat || !from || (from === 'class' && !whole(level, MIN_LEVEL, MAX_LEVEL))) return null;
  const choices = readChoices(raw['choices']);
  return {
    feat,
    from,
    ...(from === 'class' && { level: level as number }),
    ...(choices && { choices }),
  };
}

function readChoices(value: unknown): FeatChoices | undefined {
  const raw = obj(value);
  const raise = abilityKeys(raw['raise']).slice(0, 2);
  const list = MAGIC_LISTS.find((name) => name === raw['list']);
  const choices: FeatChoices = {
    ...(raise.length && { raise }),
    ...(raw['swap'] === 'never' && { swap: 'never' }),
    ...(list && { list }),
  };
  return Object.keys(choices).length ? choices : undefined;
}

const slugs = (value: unknown): string[] =>
  [
    ...new Set(
      arr(value)
        .filter((slug): slug is string => typeof slug === 'string' && !!slug)
        .map((slug) => slug.slice(0, MAX_TEXT)),
    ),
  ].slice(0, MAX_PICKS);

function readSpells(value: unknown): SpellPicks | undefined {
  const raw = obj(value);
  if (!Array.isArray(raw['prepared'])) return undefined;
  return {
    ...(Array.isArray(raw['cantrips']) && { cantrips: slugs(raw['cantrips']) }),
    prepared: slugs(raw['prepared']),
    ...(Array.isArray(raw['magicalDiscoveries']) && {
      magicalDiscoveries: slugs(raw['magicalDiscoveries']),
    }),
    ...(Array.isArray(raw['mysticArcanum']) && { mysticArcanum: slugs(raw['mysticArcanum']) }),
  };
}

/** Six typed fields, or `undefined` when it is something else. */
function readSix(value: unknown): string[] | undefined {
  const six = arr(value);
  return six.length === ABILITIES.length && six.every((raw) => typeof raw === 'string')
    ? six.map((raw) => (raw as string).slice(0, MAX_TEXT))
    : undefined;
}

function readDice(value: unknown): number[][] | undefined {
  const dice = arr(value).map(arr);
  return dice.length === ABILITIES.length &&
    dice.every((four) => four.length === 4 && four.every((die) => whole(die, 1, 6)))
    ? (dice as number[][])
    : undefined;
}

function readOrder(value: unknown): HandOrder | undefined {
  const raw = obj(value);
  const places = arr(raw['places']);
  const known: PartyClass | undefined = CLASSES.find((c) => c.slug === raw['classSlug']);
  const role = known && Object.keys(ROLE_NAMES).find((r) => r === raw['role']);
  // Every place from 0 to 5, each once.
  if (!role || places.length !== ABILITIES.length) return undefined;
  if (!ABILITIES.every((_, place) => places.includes(place))) return undefined;
  return {
    places: places as number[],
    classSlug: known.slug,
    role: role as HandOrder['role'],
  };
}

function readScores(value: unknown): ScoreChoice | undefined {
  const raw = obj(value);
  const way = SCORE_WAYS.find((w) => w.value === raw['way'])?.value;
  if (!way) return undefined;
  const order = readOrder(raw['order']);
  const dice = readDice(raw['dice']);
  const own = readSix(raw['own']);
  const rolledOrder = readOrder(raw['rolledOrder']);
  const ownOrder = readOrder(raw['ownOrder']);
  return {
    way,
    sheet: readSix(raw['sheet']) ?? ABILITIES.map(() => ''),
    ...(order && { order }),
    ...(dice && { dice }),
    ...(own && { own }),
    ...(typeof raw['typed'] === 'boolean' && { typed: raw['typed'] }),
    ...(rolledOrder && { rolledOrder }),
    ...(ownOrder && { ownOrder }),
  };
}

// A monster's rating is the list's own: it can be 0, which no fight is built from, or none at all.
const monsterRating = (cr: unknown): cr is number | null =>
  cr === null || (typeof cr === 'number' && Number.isFinite(cr) && cr >= 0);

function readPick(value: unknown): MonsterPick | null {
  const { slug, name, cr, count } = obj(value);
  if (!str(slug) || !str(name) || !monsterRating(cr)) return null;
  if (!whole(count, 1, MAX_MONSTERS)) return null;
  return {
    slug: str(slug).slice(0, MAX_TEXT),
    name: str(name).slice(0, MAX_TEXT),
    cr,
    count,
  };
}

function readFight(value: unknown): FightSettings {
  const raw = obj(value);
  const rating = (cr: unknown) =>
    CHALLENGE_RATINGS.includes(cr as number) ? (cr as number) : DEFAULT_FIGHT.cr;
  return {
    mode: oneOf(MODES, raw['mode'], DEFAULT_FIGHT.mode),
    difficulty: oneOf(DIFFICULTIES, raw['difficulty'], DEFAULT_FIGHT.difficulty),
    percent: oneOf(PERCENTS, raw['percent'], DEFAULT_FIGHT.percent),
    shape: oneOf(SHAPES, raw['shape'], DEFAULT_FIGHT.shape),
    cr: rating(raw['cr']),
    crShape: oneOf(SHAPES, raw['crShape'], DEFAULT_FIGHT.crShape),
    picks: arr(raw['picks'])
      .flatMap((pick) => readPick(pick) ?? [])
      .slice(0, MAX_MONSTERS),
  };
}

/** What a fight is played with: everything of a character but its name and its id. */
const played = ({ classSlug, role, level, weapon, spells, ...hero }: Hero) => {
  const whole = { ...hero, classSlug, role, level };
  return [
    classSlug,
    role,
    level,
    weapon ?? '',
    spells?.cantrips ?? null,
    spells?.prepared ?? null,
    spells?.magicalDiscoveries ?? null,
    // None is what is sent for no list, too.
    spells?.mysticArcanum?.length ? spells.mysticArcanum : null,
    choiceOf(whole).way,
    sentScores(whole),
    sentFeats(whole),
    whole.items?.length ? whole.items : null,
    whole.species ?? null,
  ];
};

export const sameHero = (a: Hero, b: Hero): boolean =>
  JSON.stringify(played(a)) === JSON.stringify(played(b));
