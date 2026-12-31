// A character's spells: the simulator's list for one class and level, and what
// the page computes from it. The limits are always those of the list.

import { titleCase } from '../game-data/game-format';
import { Hero, SpellListKey, SpellPicks, classOf } from './party.model';
import { arr, num, obj, str } from './read-json';

const CASTERS = new Set([
  'bard',
  'cleric',
  'druid',
  'paladin',
  'ranger',
  'sorcerer',
  'warlock',
  'wizard',
]);

export const castsSpells = (classSlug: string): boolean => CASTERS.has(classSlug);

export interface Spell {
  slug: string;
  name: string;
  /** 0 for a cantrip. */
  level: number;
  /** The classes on whose lists the spell is. */
  lists: string[];
  /** The lists of a character in which it may stand. */
  for: SpellListKey[];
  grade: string;
  text: string;
}

export interface SpellList {
  classSlug: string;
  level: number;
  highestSlot: number;
  /** The most; a list may be shorter. Mystic Arcanum: one spell of each of these levels. */
  allowed: Record<Exclude<SpellListKey, 'mysticArcanum'>, number> & {
    mysticArcanum: number[];
    fromOtherLists: number;
  };
  /** No standard list has a Mystic Arcanum. */
  standard: Record<Exclude<SpellListKey, 'mysticArcanum'>, string[]>;
  alwaysPrepared: string[];
  spells: Spell[];
}

const KEYS: readonly SpellListKey[] = [
  'cantrips',
  'prepared',
  'magicalDiscoveries',
  'mysticArcanum',
];

const slugs = (value: unknown): string[] => arr(value).map(str).filter(Boolean);

/** `null` when the body is not a list this page can show. */
export function readSpellList(body: unknown): SpellList | null {
  const list = obj(body);
  const allowed = obj(list['allowed']);
  const standard = obj(list['standard']);
  if (!Array.isArray(list['spells']) || num(allowed['prepared']) <= 0) return null;
  return {
    classSlug: str(list['class']),
    level: num(list['level']),
    highestSlot: num(list['highestSlot']),
    allowed: {
      cantrips: num(allowed['cantrips']),
      prepared: num(allowed['prepared']),
      magicalDiscoveries: num(allowed['magicalDiscoveries']),
      mysticArcanum: arr(allowed['mysticArcanum']).map((level) => num(level)),
      fromOtherLists: num(allowed['fromOtherLists']),
    },
    standard: {
      cantrips: slugs(standard['cantrips']),
      prepared: slugs(standard['prepared']),
      magicalDiscoveries: slugs(standard['magicalDiscoveries']),
    },
    alwaysPrepared: slugs(list['alwaysPrepared']),
    spells: list['spells']
      .map(obj)
      .map((spell) => ({
        slug: str(spell['slug']),
        name: str(spell['name']) || str(spell['slug']),
        level: num(spell['level']),
        lists: slugs(spell['lists']),
        for: KEYS.filter((key) => arr(spell['for']).includes(key)),
        grade: str(spell['grade']),
        text: str(spell['text']),
      }))
      .filter((spell) => spell.slug),
  };
}

// ---- What is picked, and what is sent ------------------------------------

/** How many places a list has at this level. */
const places = ({ allowed }: SpellList, key: SpellListKey): number =>
  key === 'mysticArcanum' ? allowed.mysticArcanum.length : allowed[key];

/**
 * What is played at this level: every list the class has here, the standard one
 * where nothing was picked. Spells that are always prepared are never named.
 */
export function effectivePicks(list: SpellList, picks?: SpellPicks): SpellPicks {
  const result: SpellPicks = { prepared: [] };
  for (const key of KEYS) {
    if (places(list, key) <= 0) continue;
    const standard = key === 'mysticArcanum' ? [] : list.standard[key];
    const chosen = (picks?.[key] ?? standard).filter((slug) => !list.alwaysPrepared.includes(slug));
    // An Arcanum is named or left out: a party without one sends what it always sent.
    if (key !== 'mysticArcanum' || chosen.length) result[key] = chosen;
  }
  return result;
}

/**
 * One tick. A list this level does not have stays as it was picked, for the
 * level that has it again. In the Mystic Arcanum it takes the place of the
 * spell of its level.
 */
export function changePick(
  list: SpellList,
  picks: SpellPicks | undefined,
  key: SpellListKey,
  slug: string,
  on: boolean,
): SpellPicks {
  const base = { ...effectivePicks(list, picks), ...picks };
  const levelOf = (of: string) => list.spells.find((spell) => spell.slug === of)?.level;
  const makesWay = (other: string) =>
    on && key === 'mysticArcanum' && levelOf(other) === levelOf(slug);
  const others = (base[key] ?? []).filter((other) => other !== slug && !makesWay(other));
  return { ...base, [key]: on ? [...others, slug] : others };
}

export function withoutPick(picks: SpellPicks, key: SpellListKey, slug: string): SpellPicks {
  return { ...picks, [key]: (picks[key] ?? []).filter((other) => other !== slug) };
}

/** The party as it is sent: picks cut to what the loaded list of their level has. */
export function sentHeroes(
  heroes: readonly Hero[],
  listOf: (hero: Hero) => SpellList | null,
): Hero[] {
  return heroes.map((hero) => {
    const list = hero.spells && listOf(hero);
    return list ? { ...hero, spells: effectivePicks(list, hero.spells) } : hero;
  });
}

// ---- What no longer fits -------------------------------------------------

export interface Unfit {
  key: SpellListKey;
  slug: string;
  name: string;
  message: string;
}

/**
 * Picks that the list of this level does not offer. `find` knows the spells of
 * other levels, so that they keep their names.
 */
export function unfitting(
  list: SpellList,
  picks: SpellPicks,
  find: (slug: string) => Spell | undefined,
): Unfit[] {
  const here = `level ${list.level}`;
  const who = `a ${classOf(list.classSlug).name.toLowerCase()} of ${here}`;
  return KEYS.flatMap((key) =>
    (picks[key] ?? []).flatMap((slug) => {
      if (list.alwaysPrepared.includes(slug)) return [];
      const row = list.spells.find((spell) => spell.slug === slug);
      if (places(list, key) > 0 && row?.for.includes(key)) return [];
      const known = row ?? find(slug);
      const name = known?.name ?? nameOfSlug(slug);
      const borrowed =
        key === 'prepared' &&
        list.classSlug === 'bard' &&
        !!known &&
        !known.lists.includes('bard') &&
        list.allowed.magicalDiscoveries + list.allowed.fromOtherLists <= 0;
      let message = `${name} cannot be chosen at ${here}`;
      if (key === 'mysticArcanum') {
        const highest = Math.max(...list.allowed.mysticArcanum);
        if (places(list, key) <= 0) {
          message = `${name}: there is no Mystic Arcanum at ${here}`;
        } else if (known && known.level > highest) {
          // In the simulator's words, so that its refusal is not said a second time.
          message = `${name} is a level ${known.level} spell; ${who} has Mystic Arcanum up to level ${highest}`;
        }
      } else if (known && known.level > list.highestSlot) {
        message = `${name} is a level ${known.level} spell; ${who} has slots up to level ${list.highestSlot}`;
      } else if (key === 'magicalDiscoveries' && list.allowed[key] <= 0) {
        message = `${name}: there are no Magical Discoveries at ${here}`;
      } else if (borrowed) {
        // The one level the page knows itself: no list of a lower level can say it.
        message = `${name} is not a bard spell; a bard gets spells of other classes from level 6`;
      }
      return [{ key, slug, name, message }];
    }),
  );
}

const fromOtherLists = (list: SpellList, spell: Spell) =>
  list.allowed.fromOtherLists > 0 &&
  !spell.lists.includes(list.classSlug) &&
  !list.alwaysPrepared.includes(spell.slug);

function otherCount(list: SpellList, picked: SpellPicks): number {
  return picked.prepared.filter((slug) =>
    list.spells.some((spell) => spell.slug === slug && fromOtherLists(list, spell)),
  ).length;
}

/** The spells chosen for the Mystic Arcanum of one spell level. */
const arcanumOf = (list: SpellList, picked: SpellPicks, level: number): Spell[] =>
  list.spells.filter(
    (spell) =>
      spell.level === level &&
      spell.for.includes('mysticArcanum') &&
      picked.mysticArcanum?.includes(spell.slug),
  );

/** A sentence for every list with more in it than places. `picked` is effective. */
export function overLimits(list: SpellList, picked: SpellPicks): string[] {
  const { allowed } = list;
  const counts: [number, number, string][] = [
    [picked.cantrips?.length ?? 0, allowed.cantrips, 'cantrips'],
    [picked.prepared.length, allowed.prepared, 'prepared spells'],
    [otherCount(list, picked), allowed.fromOtherLists, 'spells from other classes'],
    [picked.magicalDiscoveries?.length ?? 0, allowed.magicalDiscoveries, 'Magical Discoveries'],
    ...allowed.mysticArcanum.map((level): [number, number, string] => [
      arcanumOf(list, picked, level).length,
      1,
      `level ${level} spells for Mystic Arcanum`,
    ]),
  ];
  return counts
    .filter(([chosen, places]) => chosen > places && places > 0)
    .map(([chosen, places, what]) => {
      const room = places === 1 ? 'is 1 place' : `are ${places} places`;
      return `${chosen} ${what} chosen, there ${room}`;
    });
}

// ---- What the choice shows -----------------------------------------------

/** The simulator's usual text for a spell it has no rules for. */
const USUAL_NOT_PLAYED = 'The simulator does not play this spell yet.';

const played = (grade: string) => grade === 'full' || grade === 'partial';

/** What stands beside a spell: nothing for one that is played in full. */
export function gradeNote(grade: string, text: string): string {
  if (grade === 'full') return '';
  if (grade === 'not-played' && (!text || text === USUAL_NOT_PLAYED)) return 'Not played yet.';
  return text;
}

const SMALL_WORDS = new Set(['and', 'from', 'in', 'of', 'or', 'the', 'to', 'with']);

/** A readable name when no list is loaded that knows the spell: `cure-wounds` is "Cure Wounds". */
export function nameOfSlug(slug: string): string {
  return slug
    .split('-')
    .map((word, i) => (i && SMALL_WORDS.has(word) ? word : titleCase(word)))
    .join(' ');
}

export type SectionId = 'cantrips' | 'prepared' | 'other' | 'discoveries' | 'arcanum';

export interface SpellRow {
  slug: string;
  name: string;
  checked: boolean;
  /** Always prepared: ticked, and not to be changed. */
  fixed: boolean;
  note: string;
}

export interface SpellGroup {
  /** 0 for cantrips. */
  level: number;
  rows: SpellRow[];
}

export interface SpellSection {
  id: SectionId;
  key: SpellListKey;
  title: string;
  chosen: number;
  allowed: number;
  /** For the Mystic Arcanum, counted by level: what is chosen of each. */
  byLevel?: { level: number; names: string[] }[];
  groups: SpellGroup[];
  /** How many stand behind the button for spells the simulator does not play. */
  behind: number;
  /** Those spells, while the button is open. */
  more: SpellGroup[];
}

export interface SpellView {
  /**
   * Sections whose not-played spells are asked for, each with what was pinned
   * then: the number on the button stays, and no row moves when it opens.
   */
  open: ReadonlyMap<SectionId, ReadonlySet<string>>;
  /** Ticked at some time while looking: kept in sight, so that no row jumps away. */
  pinned: ReadonlySet<string>;
  query: string;
}

function grouped(spells: readonly Spell[], row: (spell: Spell) => SpellRow): SpellGroup[] {
  const levels = [...new Set(spells.map((spell) => spell.level))].sort((a, b) => a - b);
  return levels.map((level) => ({
    level,
    rows: spells.filter((spell) => spell.level === level).map(row),
  }));
}

/** Whether every word of a search stands somewhere in the text. */
export function hasWords(text: string, search: string): boolean {
  const lower = text.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => lower.includes(word));
}

/** The lists of the choice. `picked` is effective: see `effectivePicks`. */
export function sectionsOf(list: SpellList, picked: SpellPicks, view: SpellView): SpellSection[] {
  const { allowed, alwaysPrepared } = list;
  const fixed = (spell: Spell) => alwaysPrepared.includes(spell.slug);
  const chosen = (key: SpellListKey, slug: string) => picked[key]?.includes(slug) ?? false;
  // A spell chosen as a discovery is not offered again, and the other way round.
  const offered = (key: SpellListKey, spell: Spell) => {
    if (chosen(key, spell.slug)) return true;
    return key === 'magicalDiscoveries'
      ? !chosen('cantrips', spell.slug) && !chosen('prepared', spell.slug)
      : !chosen('magicalDiscoveries', spell.slug);
  };
  const prepares = (spell: Spell) =>
    spell.level > 0 && (spell.for.includes('prepared') || fixed(spell));
  const query = view.query.trim().toLowerCase();

  const section = (
    id: SectionId,
    key: SpellListKey,
    title: string,
    count: number,
    places: number,
    belongs: (spell: Spell) => boolean,
  ): SpellSection => {
    const spells = list.spells.filter(
      (spell) => belongs(spell) && offered(key, spell) && hasWords(spell.name, query),
    );
    const row = (spell: Spell): SpellRow => ({
      slug: spell.slug,
      name: spell.name,
      checked: fixed(spell) || chosen(key, spell.slug),
      fixed: fixed(spell),
      note: [
        fixed(spell) ? 'Always prepared, takes no place.' : '',
        gradeNote(spell.grade, spell.text),
      ]
        .filter(Boolean)
        .join(' '),
    });
    const open = view.open.has(id);
    const pinned = view.open.get(id) ?? view.pinned;
    // A search shows all it finds.
    const inSight = (spell: Spell) =>
      !!query || played(spell.grade) || fixed(spell) || pinned.has(spell.slug);
    const rest = spells.filter((spell) => !inSight(spell));
    return {
      id,
      key,
      title,
      chosen: count,
      allowed: places,
      groups: grouped(spells.filter(inSight), row),
      behind: rest.length,
      more: open ? grouped(rest, row) : [],
    };
  };

  const sections: SpellSection[] = [];
  if (allowed.cantrips > 0) {
    sections.push(
      section(
        'cantrips',
        'cantrips',
        'Cantrips',
        picked.cantrips?.length ?? 0,
        allowed.cantrips,
        (spell) => spell.level === 0 && spell.for.includes('cantrips'),
      ),
    );
  }
  sections.push(
    section(
      'prepared',
      'prepared',
      'Prepared spells',
      picked.prepared.length,
      allowed.prepared,
      (spell) => prepares(spell) && !fromOtherLists(list, spell),
    ),
  );
  if (allowed.fromOtherLists > 0) {
    sections.push(
      section(
        'other',
        'prepared',
        'From other classes',
        otherCount(list, picked),
        allowed.fromOtherLists,
        (spell) => prepares(spell) && fromOtherLists(list, spell),
      ),
    );
  }
  if (allowed.magicalDiscoveries > 0) {
    sections.push(
      section(
        'discoveries',
        'magicalDiscoveries',
        'Magical Discoveries',
        picked.magicalDiscoveries?.length ?? 0,
        allowed.magicalDiscoveries,
        (spell) => spell.for.includes('magicalDiscoveries') && !fixed(spell),
      ),
    );
  }
  if (allowed.mysticArcanum.length) {
    sections.push({
      ...section(
        'arcanum',
        'mysticArcanum',
        'Mystic Arcanum',
        picked.mysticArcanum?.length ?? 0,
        allowed.mysticArcanum.length,
        (spell) => spell.for.includes('mysticArcanum') && !fixed(spell),
      ),
      byLevel: allowed.mysticArcanum.map((level) => ({
        level,
        names: arcanumOf(list, picked, level).map((spell) => spell.name),
      })),
    });
  }
  return sections.filter((s) => !query || s.groups.length);
}

const SECTION_IDS: readonly SectionId[] = [
  'cantrips',
  'prepared',
  'other',
  'discoveries',
  'arcanum',
];

/** How many spells the sections offer, folded away or not, each counted once. */
export function offeredCount(list: SpellList): number {
  const open = new Map(SECTION_IDS.map((id) => [id, new Set<string>()]));
  const view = { open, pinned: new Set<string>(), query: '' };
  const rows = sectionsOf(list, effectivePicks(list), view).flatMap((section) =>
    [...section.groups, ...section.more].flatMap((group) => group.rows),
  );
  return new Set(rows.map((row) => row.slug)).size;
}

export function countText({ chosen, allowed }: Pick<SpellSection, 'chosen' | 'allowed'>): string {
  const over = chosen > allowed ? `, ${chosen - allowed} too many` : '';
  return `${chosen} of ${allowed} chosen${over}`;
}
