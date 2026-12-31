// What a character is made of: one entry for each part that a card shows and the
// editor opens. A new part is one more entry here, with its editor.

import { InjectionToken, inject } from '@angular/core';
import { FeatLists } from '../core/party/feat-lists';
import { ItemLists } from '../core/party/item-lists';
import { SpeciesLists } from '../core/party/species-lists';
import { choiceOf, ownFault, ownOf, scoreIssue, scoresLine } from '../core/party/party-scores';
import { castsSpells, effectivePicks, overLimits, unfitting } from '../core/party/party-spells';
import {
  ABILITIES,
  Hero,
  ROLE_NAMES,
  ScoreWay,
  SpellPicks,
  classOf,
} from '../core/party/party.model';
import { SpellLists } from '../core/party/spell-lists';
import { featsPart } from './feats-part';
import { itemsPart } from './items-part';
import { called } from './old-result';
import { speciesPart } from './species-part';

export type PartId = 'basics' | 'species' | 'feats' | 'scores' | 'weapon' | 'spells' | 'items';

/** `blocks`: the fight cannot be played with it. */
export interface Issue {
  text: string;
  blocks: boolean;
  /** The id of the control that gets the focus when somebody goes to set it right. */
  field?: string;
}

/** A reason from outside the part that stands with it on the card. */
export interface PartReason {
  part: PartId;
  /** The id of the control it is about. */
  field?: string;
  text: string;
}

/** What the editor is opened on; with `field`, at that control. */
export interface EditAt {
  part: PartId;
  field?: string;
}

/** What has been loaded. A list that has not gives no issue and no count. */
export type Know = Pick<SpellLists, 'listOf' | 'spell'> & {
  feats: Pick<FeatLists, 'listOf' | 'feat' | 'background'>;
  items: Pick<ItemLists, 'listOf' | 'item'>;
  species: Pick<SpeciesLists, 'listOf' | 'species'>;
};

export function injectKnow(): Know {
  const spells = inject(SpellLists);
  return {
    listOf: spells.listOf,
    spell: spells.spell,
    feats: inject(FeatLists),
    items: inject(ItemLists),
    species: inject(SpeciesLists),
  };
}

/**
 * The lists that name a character's own choices and say what of them a fight can use. A fight
 * that is asked without them sends choices that are not on them.
 */
export function injectHeroLists() {
  return [
    // Somebody who picked spells has them checked against the list, open or not.
    {
      lists: inject(SpellLists),
      needs: (hero: Hero) => castsSpells(hero.classSlug) && !!hero.spells,
    },
    // A background or feats are named by their list.
    { lists: inject(FeatLists), needs: (hero: Hero) => !!hero.background || !!hero.feats },
    // Magic items too: their list says which of them a fight can use.
    { lists: inject(ItemLists), needs: (hero: Hero) => !!hero.items },
    // A species is named by its list, which also says whether a choice is missing.
    { lists: inject(SpeciesLists), needs: (hero: Hero) => !!hero.species },
  ];
}

export interface HeroPart {
  id: PartId;
  title: string;
  /** The paths of the simulator's errors that belong here, as they stand after `party[n].`. */
  paths: readonly string[];
  /** A path under another part's name that is about this one for this character. */
  claims?(hero: Hero, path: string): boolean;
  /** The id of the control that says what is wrong at such a path. */
  control?(hero: Hero, path: string): string | undefined;
  /** Absent: every character has it. */
  shown?(hero: Hero): boolean;
  /**
   * `yours`: somebody chose it. `short` names the choice in a few words. `act` is
   * the word of the row where it is not "Change".
   */
  line(hero: Hero, know: Know): { text: string; yours: boolean; short?: string; act?: string };
  issues(hero: Hero, know: Know): Issue[];
  notPlayed?(hero: Hero, know: Know): { n: number; of: number };
  /** The way back to what the rules and the role choose. */
  back?: { label: string; decided: string; apply(hero: Hero): Partial<Hero> };
  /**
   * Where focus goes, the first that is there, after the way back or Undo: near what changed.
   * Without it, to the top of the editor.
   */
  near?(hero: Hero): string[];
  /** One change of this part, as a sentence. */
  said(before: Hero, after: Hero, know: Know): string;
  /** A key: changes with the same key in a row are one step to undo. */
  typing?(before: Hero, after: Hero): string | undefined;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const roleName = (hero: Hero) => ROLE_NAMES[hero.role].toLowerCase();

/** Where the editor says what it cannot put at one of its fields. */
export const OTHER_FAULTS = 'hero-faults';

export const NAME_CHANGED = 'The name is changed.';

const basics: HeroPart = {
  id: 'basics',
  title: 'Name, class, level and role',
  paths: ['name', 'level', 'role', 'classSlug', 'type'],
  control(hero, path) {
    if (path === 'name') return 'hero-name';
    if (path === 'level') return 'hero-level';
    if (path === 'role') return `hero-role-${hero.role}`;
    return path === 'classSlug' || path === 'type' ? 'hero-class' : OTHER_FAULTS;
  },
  line: (hero) => ({
    text: `${classOf(hero.classSlug).name}, level ${hero.level}, ${roleName(hero)}`,
    yours: false,
  }),
  issues: (hero) =>
    hero.name.trim()
      ? []
      : [{ text: 'Every character needs a name.', blocks: true, field: 'hero-name' }],
  said(before, after) {
    if (after.name !== before.name) return NAME_CHANGED;
    if (after.level !== before.level) return `${called(after)} is level ${after.level}.`;
    return `${called(after)}: ${roleName(after)}.`;
  },
  typing: (before, after) => (after.name !== before.name ? `name ${before.id}` : undefined),
};

const WAY_SAID: Record<ScoreWay, string> = {
  role: 'The scores are the role’s again.',
  array: 'The standard array.',
  rolled: 'Rolled scores.',
  sheet: 'The scores from the sheet.',
};

const SHORT_WAY: Partial<Record<ScoreWay, string>> = {
  array: 'standard array',
  rolled: 'rolled scores',
  sheet: 'scores from the sheet',
};

// An ability's own field; otherwise where what is said of all six stands.
function scoreControl(hero: Hero, path: string): string {
  const { way, typed } = choiceOf(hero);
  const named = ABILITIES.find(({ key }) => path.endsWith(`.${key}`))?.key;
  if (named) return `${way === 'sheet' ? 'sheet' : 'place'}-${hero.id}-${named}`;
  if (way !== 'rolled' || path !== 'baseScores') return `unplaced-${hero.id}`;
  const faulty = typed ? ownOf(hero).findIndex((raw, i) => ownFault(raw, i) !== '') : -1;
  return faulty < 0 ? `roll-${hero.id}` : `own-${hero.id}-${faulty}`;
}

const scores: HeroPart = {
  id: 'scores',
  title: 'Ability scores',
  paths: ['abilityScores', 'abilityAssignment', 'baseScores'],
  control: scoreControl,
  line(hero) {
    const { way } = choiceOf(hero);
    if (way === 'role') return { text: 'By the role', yours: false };
    return { text: capital(scoresLine(hero)), yours: true, short: SHORT_WAY[way] };
  },
  issues(hero) {
    const issue = scoreIssue(hero);
    return issue
      ? [{ text: issue.message, blocks: true, field: scoreControl(hero, issue.part) }]
      : [];
  },
  said(before, after) {
    const was = choiceOf(before);
    const now = choiceOf(after);
    if (now.way !== was.way) return WAY_SAID[now.way];
    const typed = now.sheet.findIndex((raw, i) => raw !== was.sheet[i]);
    if (typed >= 0) return `${ABILITIES[typed].name} is ${now.sheet[typed].trim() || 'empty'}.`;
    if (now.dice !== was.dice) return was.dice ? 'Rolled again.' : 'Rolled.';
    if (Boolean(now.typed) !== Boolean(was.typed)) {
      return now.typed ? 'Type in your own numbers.' : 'The rolled dice count again.';
    }
    if (now.own !== was.own) return 'The typed numbers are changed.';
    return 'The scores are arranged anew.';
  },
  typing(before, after) {
    const was = choiceOf(before);
    const now = choiceOf(after);
    if (now.way !== was.way) return undefined;
    if (now.sheet !== was.sheet) return `sheet ${before.id}`;
    return now.own !== was.own && now.typed === was.typed ? `own ${before.id}` : undefined;
  },
};

const weapon: HeroPart = {
  id: 'weapon',
  title: 'Weapon',
  paths: ['weaponName'],
  control: (hero) => `weapon-${hero.id}`,
  shown: (hero) => !!classOf(hero.classSlug).weapons,
  line: (hero) => ({
    text: hero.weapon ?? 'By the role',
    yours: !!hero.weapon,
    short: hero.weapon,
  }),
  issues: () => [],
  back: {
    label: 'Back to the role’s weapon',
    decided: 'By the role.',
    apply: () => ({ weapon: undefined }),
  },
  said: (_before, after) =>
    after.weapon ? `${after.weapon} is chosen.` : 'The weapon is the role’s again.',
};

/** What another class takes from the weapon, in a sentence; empty when it takes nothing. */
export function droppedWeapon(before: Hero, after: Hero): string {
  const { weapon: named } = before;
  if (!named || after.weapon) return '';
  const { name, weapons } = classOf(after.classSlug);
  const who = name.toLowerCase();
  return weapons
    ? `A ${who} cannot use the ${named}, so the weapon is chosen by the role again.`
    : `The weapon of a ${who} is chosen by the role, so the ${named} is no longer picked.`;
}

const STANDARD_AGAIN = 'The spells are the standard list again.';
const slugsOf = (picks: SpellPicks | undefined): string[] => Object.values(picks ?? {}).flat();
const counted = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);

const spellControl = (hero: Hero) => `spells-${hero.id}`;

const spells: HeroPart = {
  id: 'spells',
  title: 'Spells',
  paths: ['spells'],
  control: spellControl,
  shown: (hero) => castsSpells(hero.classSlug),
  line(hero, know) {
    if (!hero.spells) return { text: 'The class’s standard list', yours: false };
    const list = know.listOf(hero);
    if (!list) return { text: 'Your own list', yours: true, short: 'own spells' };
    const picks = effectivePicks(list, hero.spells);
    const cantrips = picks.cantrips?.length ?? 0;
    const others = picks.prepared.length + (picks.magicalDiscoveries?.length ?? 0);
    const arcanum = picks.mysticArcanum?.length ?? 0;
    const parts = [
      ...(list.allowed.cantrips > 0 ? [counted(cantrips, 'cantrip')] : []),
      counted(others, 'prepared spell'),
      ...(arcanum ? [counted(arcanum, 'Mystic Arcanum spell')] : []),
    ];
    return {
      text: `Your own list: ${parts.join(', ')}`,
      yours: true,
      short: counted(cantrips + others + arcanum, 'spell'),
    };
  },
  issues(hero, know) {
    const list = hero.spells && know.listOf(hero);
    if (!list) return [];
    return [
      ...unfitting(list, hero.spells!, know.spell).map((spell) => spell.message),
      ...overLimits(list, effectivePicks(list, hero.spells)),
    ].map((message) => ({ text: `${message}.`, blocks: true, field: spellControl(hero) }));
  },
  notPlayed(hero, know) {
    const list = know.listOf(hero);
    const picked = list ? slugsOf(effectivePicks(list, hero.spells)) : [];
    const n = picked.filter((slug) =>
      list!.spells.some((spell) => spell.slug === slug && spell.grade === 'not-played'),
    ).length;
    return { n, of: picked.length };
  },
  back: {
    label: 'Back to the standard list',
    decided: 'The class’s standard list.',
    apply: () => ({ spells: undefined }),
  },
  said(before, after, know) {
    if (!after.spells) return STANDARD_AGAIN;
    const list = know.listOf(after);
    const was = slugsOf(before.spells ?? (list ? effectivePicks(list) : undefined));
    const now = slugsOf(after.spells);
    const nameOf = (slug: string) => know.spell(slug)?.name ?? slug;
    // Of each level there is one: the spell that was there makes way.
    const arcanum = after.spells.mysticArcanum ?? [];
    const held = before.spells?.mysticArcanum ?? [];
    const taken = arcanum.find((slug) => !held.includes(slug));
    const left = held.find((slug) => !arcanum.includes(slug));
    if (taken && left) return `${nameOf(taken)} takes the place of ${nameOf(left)}.`;
    const added = now.find((slug) => !was.includes(slug));
    if (added) return `${nameOf(added)} is chosen.`;
    const gone = was.find((slug) => !now.includes(slug));
    return gone ? `${nameOf(gone)} is removed.` : 'The spells are changed.';
  },
};

/** The order in which a card shows them and the editor goes through them. */
export const PARTS: readonly HeroPart[] = [
  basics,
  speciesPart,
  featsPart,
  scores,
  weapon,
  spells,
  itemsPart,
];

export const HERO_PARTS = new InjectionToken<readonly HeroPart[]>('HERO_PARTS', {
  providedIn: 'root',
  factory: () => PARTS,
});

export const partsOf = (parts: readonly HeroPart[], hero: Hero): HeroPart[] =>
  parts.filter((part) => part.shown?.(hero) ?? true);

/**
 * The part that a path of the simulator's errors belongs to. What no part of this
 * character claims stands with their name, class, level and role.
 */
export function partAt(parts: readonly HeroPart[], hero: Hero, path: string): HeroPart {
  const first = /^\w*/.exec(path)![0];
  const theirs = partsOf(parts, hero);
  return (
    theirs.find((part) => part.claims?.(hero, path)) ??
    theirs.find((part) => part.paths.includes(first)) ??
    parts.find((part) => part.id === 'basics')!
  );
}
