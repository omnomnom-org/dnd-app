// What the simulator would refuse of the picked feats, said before Play, and what
// the lists of the editor do not offer for the same reason.

import {
  Feat,
  FeatList,
  MAX_FEATS,
  RaiseAt,
  raisedBefore,
  sentFeats,
} from '../core/party/party-feats';
import { choiceOf } from '../core/party/party-scores';
import { speciesFeat } from '../core/party/party-species';
import { nameOfSlug } from '../core/party/party-spells';
import {
  ABILITIES,
  FeatPick,
  Hero,
  MAGIC_LISTS,
  MAX_SHEET_SCORE,
  MIN_SHEET_SCORE,
  wholeIn,
} from '../core/party/party.model';

const MAGIC_INITIATE = 'magic-initiate';
/** The list of a background's own Magic Initiate. The simulator's backgrounds do not say it. */
const BACKGROUND_LISTS: Record<string, (typeof MAGIC_LISTS)[number]> = {
  acolyte: 'cleric',
  sage: 'wizard',
};
const TWO_LISTS = 'Two Magic Initiates need two different spell lists';

export const TAKEN = 'already taken';

export interface FeatFault {
  /** The id of the row of the editor where it can be put right. */
  field: string;
  text: string;
}

/** Where a pick stands in the page's order: from being human, by level, from elsewhere. */
export const orderOf = (pick: FeatPick) => (pick.from === 'species' ? 0 : (pick.level ?? 99));

/** The picks that the fight gets, in that order. */
function sent(hero: Hero): FeatPick[] {
  const human = speciesFeat(hero);
  return (hero.feats ?? [])
    .filter(
      (p) => p === human || p.from === 'other' || (p.from === 'class' && p.level! <= hero.level),
    )
    .sort((a, b) => orderOf(a) - orderOf(b));
}

/** The id of the row of the editor where a pick stands. */
export function rowOf(hero: Hero, pick: FeatPick): string {
  if (pick.from === 'class') return `level-${hero.id}-${pick.level}`;
  if (pick.from === 'species') return `human-${hero.id}`;
  const others = (hero.feats ?? []).filter((p) => p.from === 'other');
  return `other-${hero.id}-${others.indexOf(pick)}`;
}

/** The score a feat asks for, where the list's words name one. */
function askedScore(needs: string | undefined): { of: number[]; least: number } | null {
  const [, first, second, least] = /^(\w+) or (\w+) (\d+)$/.exec(needs ?? '') ?? [];
  const of = [first, second].map((name) => ABILITIES.findIndex((a) => a.name === name));
  return of.includes(-1) ? null : { of, least: Number(least) };
}

/** Whose scores are short of what a feat asks for. */
const SHEET_SHORT = 'their sheet has less in both';
const SHORT = 'they have less in both';

/**
 * Why the scores a feat asks for are not there at its place, or ''. A sheet says
 * them, and so do six numbers of the page's own, once a background is picked and
 * no level before the place is left to the rules. All else the simulator judges.
 */
function scoreShort(hero: Hero, list: FeatList, feat: Feat, place: RaiseAt): string {
  const { way, sheet } = choiceOf(hero);
  const asked = feat.fits ? askedScore(feat.needs) : null;
  if (!asked) return '';
  if (way === 'sheet') {
    const short = asked.of.every((ability) => {
      const score = wholeIn(sheet[ability], MIN_SHEET_SCORE, MAX_SHEET_SCORE);
      return score !== null && score < asked.least;
    });
    return short ? SHEET_SHORT : '';
  }
  const { scores, exact } = raisedBefore(hero, list, place);
  return exact && asked.of.every((ability) => scores[ability] < asked.least) ? SHORT : '';
}

const featOf = (list: FeatList, slug: string) => list.feats.find((f) => f.slug === slug);

const backgroundOf = (hero: Hero, list: FeatList) =>
  list.backgrounds.find((b) => b.slug === hero.background?.slug);

/**
 * Why a feat of the list cannot be chosen at a place, by slug: the level of the
 * class that gives it, or none from elsewhere. `own` is the pick that stands
 * there now: it is not held against itself.
 */
export function barred(
  hero: Hero,
  list: FeatList,
  { level, own }: RaiseAt = {},
): ReadonlyMap<string, string> {
  const had = sent(hero)
    .filter((pick) => pick !== own)
    .map((pick) => pick.feat);
  const given = backgroundOf(hero, list)?.feat;
  if (given) had.push(given);
  return new Map(
    list.feats.flatMap((feat): [string, string][] => {
      if (feat.slug === own?.feat) return [];
      if (!feat.repeatable && had.includes(feat.slug)) return [[feat.slug, TAKEN]];
      const short = scoreShort(hero, list, feat, { level, own });
      return short ? [[feat.slug, short]] : [];
    }),
  );
}

/** Why a feat does not fit its place any more, or ''. */
function unfit(hero: Hero, list: FeatList, pick: FeatPick, feat: Feat): string {
  if (pick.from === 'class' && !list.slots.includes(pick.level!)) {
    return `${feat.name} cannot stand here: they get no feat from their class at level ${pick.level}.`;
  }
  const early = (pick.level ?? hero.level) < feat.minLevel;
  if (feat.fits && !early) return '';
  const needs = early ? `level ${feat.minLevel}` : (feat.needs ?? 'another class or level');
  return `${feat.name} does not fit: it needs ${needs}.`;
}

interface Had {
  /** The spell list of a Magic Initiate, if one is named. */
  list?: string;
  /** Where it was had, in words that end a sentence about it. */
  where: string;
  /** Who has it there, for a sentence about its spell list. */
  who: string;
}

/** What the background already gives, as a feat that is had. */
function givenByBackground(background: ReturnType<typeof backgroundOf>): Map<string, Had[]> {
  const had = new Map<string, Had[]>();
  if (background) {
    had.set(background.feat, [
      {
        list: BACKGROUND_LISTS[background.slug],
        where: `${background.name} already gives it`,
        who: background.name,
      },
    ]);
  }
  return had;
}

/** Why a second Magic Initiate cannot stand as it is; empty when it can. */
function initiateClash(own: string | undefined, earlier: Had[]): string {
  if (!own) return `${TWO_LISTS}. Name the list of this one.`;
  const clash = earlier.find((other) => other.list === own);
  if (!clash) return '';
  return `${TWO_LISTS}, and ${clash.who} already takes the ${nameOfSlug(own)} list.`;
}

/** The one fault of a pick; empty when the simulator takes it. */
function faultOf(
  hero: Hero,
  list: FeatList,
  { pick, feat }: { pick: FeatPick; feat: Feat },
  { earlier, twoInitiates }: { earlier: Had[]; twoInitiates: boolean },
): string {
  const text = unfit(hero, list, pick, feat);
  if (text) return text;
  if (earlier.length && !feat.repeatable)
    return `${feat.name} is taken twice: ${earlier[0].where}.`;
  const short = scoreShort(hero, list, feat, { level: pick.level, own: pick });
  if (short) return `${feat.name} needs ${feat.needs}, and ${short}.`;
  if (feat.slug !== MAGIC_INITIATE || !twoInitiates) return '';
  return initiateClash(pick.choices?.list, earlier);
}

/** Where a pick was had, in words that end a sentence. */
function placeOf({ from, level }: FeatPick): string {
  if (from === 'species') return 'from being human';
  return from === 'class' ? `at level ${level}` : 'from elsewhere';
}

/**
 * Each pick the simulator would refuse, with the row where it can be put right.
 * A pick has one fault at most; of two of a kind the later one has it.
 */
export function featFaults(hero: Hero, list: FeatList): FeatFault[] {
  const faults: FeatFault[] = [];
  const had = givenByBackground(backgroundOf(hero, list));
  const picks = sent(hero);
  const twoInitiates =
    picks.filter((p) => p.feat === MAGIC_INITIATE).length + (had.has(MAGIC_INITIATE) ? 1 : 0) > 1;

  for (const pick of picks) {
    const feat = featOf(list, pick.feat);
    // A feat the list does not know is said where the other unknown names are.
    if (!feat) continue;
    const earlier = had.get(feat.slug) ?? [];
    const text = faultOf(hero, list, { pick, feat }, { earlier, twoInitiates });
    if (text) faults.push({ field: rowOf(hero, pick), text });
    const at = placeOf(pick);
    had.set(feat.slug, [
      ...earlier,
      { list: pick.choices?.list, where: `they have it ${at}`, who: `the one ${at}` },
    ]);
  }

  const count = sentFeats(hero).feats?.length ?? 0;
  if (count > MAX_FEATS) {
    faults.push({
      field: `feats-${hero.id}`,
      text: `${count} feats are named, and a character has at most ${MAX_FEATS}. Take ${count - MAX_FEATS} away.`,
    });
  }
  return faults;
}
