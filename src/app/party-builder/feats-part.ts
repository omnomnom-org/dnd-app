// The part "Background and feats" of a card: what its row says, and each change
// of it as a sentence. Names and grades are the simulator's, once a list is loaded.

import { sentFeats } from '../core/party/party-feats';
import { nameOfSlug } from '../core/party/party-spells';
import { asPlayed, speciesFeat } from '../core/party/party-species';
import { ABILITIES, AbilityKey, FeatPick, Hero } from '../core/party/party.model';
import { featFaults, orderOf, rowOf } from './feat-faults';
import type { HeroPart, Know } from './hero-parts';
import { listed } from './old-result';

/** A closed line names this many picks and counts the rest. */
const PICKS_NAMED = 3;
const ASI = 'ability-score-improvement';
const AGAIN = 'The background and feats are by the rules again.';

export const backgroundName = (slug: string, know: Know) =>
  know.feats.background(slug)?.name ?? nameOfSlug(slug);

export const featName = (slug: string, know: Know) =>
  know.feats.feat(slug)?.name ?? nameOfSlug(slug);

/** What these raises come to, in words: "+2 Dexterity and +1 Constitution". */
export function raisePhrase(raise: readonly AbilityKey[]): string {
  const counted = ABILITIES.map(({ key, name }) => ({
    name,
    points: raise.filter((entry) => entry === key).length,
  })).filter(({ points }) => points > 0);
  return [...new Set(counted.map(({ points }) => points))]
    .sort((a, b) => b - a)
    .map((points) => {
      const names = counted.filter((entry) => entry.points === points).map((entry) => entry.name);
      return `+${points} ${listed(names)}`;
    })
    .join(' and ');
}

/** Without a feat of a human that the choice does not offer: that one counts as not chosen. */
const played = (hero: Hero, know: Know) => asPlayed(hero, null, know.feats.listOf(hero));

/** Whether somebody picked anything here; the feat from being human is picked under Species. */
const pickedHere = (hero: Hero) =>
  !!hero.background || !!hero.feats?.some((pick) => pick.from !== 'species');

/** The feats that the fight gets: those that are given first, then by level. */
function usedFeats(hero: Hero, know: Know): { slug: string; pick?: FeatPick }[] {
  const background = hero.background && know.feats.background(hero.background.slug);
  const picks = (sentFeats(played(hero, know)).feats ?? [])
    .filter((pick) => pick.from !== 'background')
    .sort((a, b) => orderOf(a) - orderOf(b));
  return [
    ...(background ? [{ slug: background.feat }] : []),
    ...picks.map((pick) => ({ slug: pick.feat, pick })),
  ];
}

// An improvement is better named by what it raises.
export function pickName(slug: string, pick: FeatPick | undefined, know: Know): string {
  const raise = pick?.choices?.raise;
  return slug === ASI && raise?.length ? raisePhrase(raise) : featName(slug, know);
}

/**
 * The id of the row of the editor that a path of the request belongs to. An error
 * counts the feats as they were sent.
 */
export function featRow(hero: Hero, path: string): string {
  const { id } = hero;
  if (path.startsWith('background')) return `background-${id}`;
  const sent = sentFeats(hero).feats ?? [];
  const match = /^feats\[(\d+)\]/.exec(path);
  const pick = match ? sent[Number(match[1])] : undefined;
  if (!pick) return `feats-${id}`;
  if (pick.from === 'class') return `level-${id}-${pick.level}`;
  if (pick.from === 'background') return `background-${id}`;
  if (pick.from === 'species') return `human-${id}`;
  const before = sent.slice(0, sent.indexOf(pick)).filter((other) => other.from === 'other');
  return `other-${id}-${before.length}`;
}

/** The picks of one origin, to see whether a change touched them. */
const picksFrom = (hero: Hero, from: FeatPick['from']) =>
  (hero.feats ?? []).filter((pick) => pick.from === from);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The sentence for a change of the feats from elsewhere; empty when it is something else. */
function otherSaid(before: Hero, after: Hero, know: Know): string {
  const was = picksFrom(before, 'other');
  const now = picksFrom(after, 'other');
  if (now.length === was.length + 1) {
    return `${featName(now.at(-1)!.feat, know)} is added.`;
  }
  const at = was.findIndex((pick, i) => !same(pick, now[i]));
  if (at < 0) return '';
  if (now.length === was.length - 1) return `${featName(was[at].feat, know)} is taken away.`;
  if (now.length !== was.length) return '';
  const name = featName(now[at].feat, know);
  return String(now[at].choices?.raise) === String(was[at].choices?.raise)
    ? `${name} is changed.`
    : `${name}: ${raisePhrase(now[at].choices?.raise ?? [])}.`;
}

const classPick = (hero: Hero, level: number) =>
  hero.feats?.find((pick) => pick.from === 'class' && pick.level === level);

/** The sentence for a change at one level of the class; empty when it is something else. */
function levelSaid(before: Hero, after: Hero, know: Know): string {
  const levels = new Set(
    [...(before.feats ?? []), ...(after.feats ?? [])]
      .filter((pick) => pick.from === 'class')
      .map((pick) => pick.level!),
  );
  const changed = [...levels].filter(
    (level) => JSON.stringify(classPick(before, level)) !== JSON.stringify(classPick(after, level)),
  );
  if (changed.length !== 1) return '';
  const [level] = changed;
  const was = classPick(before, level);
  const now = classPick(after, level);
  if (!now) return `By the rules at level ${level}.`;
  if (now.feat !== was?.feat) return `${featName(now.feat, know)} at level ${level}.`;
  if (String(now.choices?.raise) !== String(was.choices?.raise)) {
    return `${raisePhrase(now.choices?.raise ?? [])} at level ${level}.`;
  }
  return `${featName(now.feat, know)} at level ${level} is changed.`;
}

export const featsPart: HeroPart = {
  id: 'feats',
  title: 'Background and feats',
  paths: ['background', 'feats'],
  control: featRow,
  line(hero, know) {
    const { background } = hero;
    if (!pickedHere(hero)) {
      const human = speciesFeat(played(hero, know));
      const given = human ? `, and ${pickName(human.feat, human, know)} from being human` : '';
      return { text: `By the rules${given}`, yours: false };
    }
    const feats = usedFeats(hero, know);
    const from = background ? [backgroundName(background.slug, know)] : [];
    const names = [...from, ...feats.map(({ slug, pick }) => pickName(slug, pick, know))];
    const rest = names.length - PICKS_NAMED;
    // The background is named already: its own feat is not counted again, nor is one that was
    // picked under Species.
    const picked = feats.filter(({ pick }) => pick && pick.from !== 'species').length;
    const count = `${picked} ${picked === 1 ? 'feat' : 'feats'}`;
    return {
      text:
        rest > 0
          ? `${names.slice(0, PICKS_NAMED).join(', ')} and ${rest} more`
          : names.join(', ') || 'By the rules',
      yours: true,
      short: [...from, ...(picked ? [count] : [])].join(', ') || undefined,
    };
  },
  issues(hero, know) {
    const list = know.feats.listOf(hero);
    if (!list) return [];
    const unknown = (text: string, field: string) => ({ text, blocks: true, field });
    const slug = hero.background?.slug;
    const issues =
      slug && !list.backgrounds.some((entry) => entry.slug === slug)
        ? [
            unknown(
              `${nameOfSlug(slug)} is not a background the simulator knows.`,
              `background-${hero.id}`,
            ),
          ]
        : [];
    for (const pick of hero.feats ?? []) {
      // The background's feat is the list's own; the one from being human stands under Species.
      if (pick.from === 'background' || pick.from === 'species') continue;
      if (pick.from === 'class' && pick.level! > hero.level) {
        issues.push({
          text: `${featName(pick.feat, know)} is not used: they get a feat at level ${pick.level}, and they are level ${hero.level}.`,
          blocks: false,
          field: `feats-${hero.id}`,
        });
      } else if (!list.feats.some((feat) => feat.slug === pick.feat)) {
        issues.push(
          unknown(`${nameOfSlug(pick.feat)} is not a feat the simulator knows.`, rowOf(hero, pick)),
        );
      }
    }
    issues.push(
      ...featFaults(played(hero, know), list)
        .filter(({ field }) => field !== `human-${hero.id}`)
        .map(({ text, field }) => ({ text, field, blocks: true })),
    );
    return issues;
  },
  notPlayed(hero, know) {
    const feats = usedFeats(hero, know);
    const n = feats.filter(({ slug }) => know.feats.feat(slug)?.grade === 'not-played').length;
    return { n, of: feats.length };
  },
  back: {
    label: 'Back to the rules',
    decided: 'By the rules.',
    apply: (hero) => ({
      background: undefined,
      feats: hero.feats?.some((pick) => pick.from === 'species')
        ? picksFrom(hero, 'species')
        : undefined,
    }),
  },
  said(before, after, know) {
    const unmoved = (from: FeatPick['from']) =>
      same(picksFrom(before, from), picksFrom(after, from));
    if (after.background?.slug === before.background?.slug) {
      const one =
        (unmoved('other') && levelSaid(before, after, know)) ||
        (unmoved('class') && otherSaid(before, after, know));
      if (one) return one;
    }
    if (!pickedHere(after) && before.feats?.some((pick) => pick.from !== 'species')) return AGAIN;
    const was = before.background;
    const now = after.background;
    if (now?.slug !== was?.slug) {
      return now ? `${backgroundName(now.slug, know)} is chosen.` : 'No background is chosen.';
    }
    if (now && String(now.raise) !== String(was?.raise)) {
      return `${backgroundName(now.slug, know)}: ${raisePhrase(now.raise ?? [])}.`;
    }
    const never = (hero: Hero) =>
      !!hero.feats?.some((pick) => pick.from === 'background' && pick.choices?.swap);
    if (never(after) !== never(before)) {
      return never(after)
        ? 'They never trade places in the turn order.'
        : 'They trade places in the turn order again.';
    }
    return 'The feats are changed.';
  },
};
