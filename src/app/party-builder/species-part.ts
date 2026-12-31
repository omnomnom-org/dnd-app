// The part "Species" of a card: what its row says, what the simulator would
// refuse of it, and each change of it as a sentence.

import { sentFeats } from '../core/party/party-feats';
import {
  DEFAULT_CANTRIP,
  HUMAN,
  Species,
  asPlayed,
  cantripsOf,
  optionAsk,
  optionMissing,
  speciesFeat,
  strayCantrip,
  strayFeat,
  strayOption,
  withoutSpeciesFeat,
} from '../core/party/party-species';
import { nameOfSlug } from '../core/party/party-spells';
import { Hero, SpeciesPick } from '../core/party/party.model';
import { featFaults } from './feat-faults';
import { pickName } from './feats-part';
import type { HeroPart, Issue, Know } from './hero-parts';
import { listed } from './old-result';

export const NO_SPECIES = 'They play without a species’ traits.';

export const speciesName = (slug: string, know: Know) =>
  know.species.species(slug)?.name ?? nameOfSlug(slug);

/** The name of the ancestor, lineage, gift or legacy; empty where none is chosen. */
export function optionName({ species, option }: SpeciesPick, know: Know): string {
  if (!option) return '';
  const found = know.species.species(species)?.options.find((entry) => entry.slug === option);
  return found?.name ?? nameOfSlug(option);
}

/** The name of a high elf's cantrip; empty where their pick names none. */
function cantripName(hero: Hero, know: Know, slug = hero.species?.cantrip): string {
  if (!slug) return '';
  const offered = cantripsOf(hero.species!, know.species.listOf(hero));
  return offered.find((entry) => entry.slug === slug)?.name ?? nameOfSlug(slug);
}

const featSaid = (hero: Hero, know: Know) => {
  const pick = speciesFeat(hero);
  return pick ? pickName(pick.feat, pick, know) : '';
};

/** The id of the control that a path of the request belongs to. */
function speciesControl(hero: Hero, path: string): string {
  if (path.startsWith('feats')) return `human-${hero.id}`;
  if (path === 'species.cantrip') return `cantrip-${hero.id}`;
  return path === 'species.option' ? `option-${hero.id}` : `species-${hero.id}`;
}

/** Whether a path of the request is about the feat that being human gives. */
function humanFeatAt(hero: Hero, path: string): boolean {
  const match = /^feats\[(\d+)\]/.exec(path);
  return !!match && sentFeats(hero).feats?.[Number(match[1])]?.from === 'species';
}

/** What is kept and counts as not chosen: it is said, and stands in nobody's way. */
export function strays(hero: Hero, know: Know): Issue[] {
  const said = (slug: string, why: string, field: string): Issue => ({
    text: `${slug} ${why}, so it is not used.`,
    blocks: false,
    field,
  });
  const option = strayOption(hero, know.species.listOf(hero));
  const cantrip = strayCantrip(hero, know.species.listOf(hero));
  const feat = strayFeat(hero, know.feats.listOf(hero));
  const species = () => speciesName(hero.species!.species, know);
  return [
    ...(option
      ? [said(nameOfSlug(option), `is no choice of the species ${species()}`, `species-${hero.id}`)]
      : []),
    ...(cantrip
      ? [said(nameOfSlug(cantrip), 'is no cantrip they can choose', `species-${hero.id}`)]
      : []),
    ...(feat
      ? [said(pickName(feat.feat, feat, know), 'is no Origin feat', `human-${hero.id}`)]
      : []),
  ];
}

/** The species and its choice, as far as the list of this class and level tells. */
function choiceIssues(hero: Hero, list: readonly Species[]): Issue[] {
  const pick = hero.species!;
  const species = list.find((entry) => entry.slug === pick.species);
  if (!species) {
    const text = `${nameOfSlug(pick.species)} is not a species the simulator knows.`;
    return [{ text, blocks: true, field: `species-${hero.id}` }];
  }
  if (!optionMissing(species, pick.option)) return [];
  return [{ text: `${optionAsk(species)}.`, blocks: true, field: `option-${hero.id}` }];
}

/** The feat of a human: not chosen yet, or one that the simulator would refuse. */
function featIssues(hero: Hero, know: Know): Issue[] {
  if (hero.species!.species !== HUMAN) return [];
  const field = `human-${hero.id}`;
  const pick = speciesFeat(hero);
  if (!pick) return [{ text: 'They have one more feat to choose.', blocks: false, field }];
  const list = know.feats.listOf(hero);
  if (!list) return [];
  if (!list.feats.some((feat) => feat.slug === pick.feat)) {
    const text = `${nameOfSlug(pick.feat)} is not a feat the simulator knows.`;
    return [{ text, blocks: true, field }];
  }
  return featFaults(hero, list)
    .filter((fault) => fault.field === field)
    .map(({ text }) => ({ text, blocks: true, field }));
}

/** What goes with a change, as the end of its sentence; empty when nothing does. */
function goneSaid(names: readonly string[]): string {
  const gone = names.filter(Boolean);
  if (!gone.length) return '';
  return `, and ${listed(gone)} ${gone.length === 1 ? 'is' : 'are'} taken off`;
}

/** What a new species takes with it. */
function takenOff(before: Hero, know: Know): string {
  const option = before.species ? optionName(before.species, know) : '';
  return goneSaid([option, cantripName(before, know), featSaid(before, know)]);
}

/** The sentence for a change within one species: its choice, a cantrip, or the feat of a human. */
function withinSaid(before: Hero, after: Hero, know: Know): string {
  const chosen = after.species!;
  if (chosen.option !== before.species!.option) {
    return `${optionName(chosen, know)} is chosen${goneSaid([cantripName(before, know)])}.`;
  }
  if (chosen.cantrip !== before.species!.cantrip) {
    return `${cantripName(after, know, chosen.cantrip ?? DEFAULT_CANTRIP)} is chosen.`;
  }
  const was = speciesFeat(before);
  const now = speciesFeat(after);
  if (!now) return `${featSaid(before, know)} is taken off.`;
  return `${featSaid(after, know)} is ${now.feat === was?.feat ? 'changed' : 'chosen'}.`;
}

export const speciesPart: HeroPart = {
  id: 'species',
  title: 'Species',
  paths: ['species'],
  // The feat of a human is sent among the feats, and put right here.
  claims: humanFeatAt,
  control: speciesControl,
  line(hero, know) {
    const played = asPlayed(hero, know.species.listOf(hero), know.feats.listOf(hero));
    const pick = played.species;
    if (!pick) return { text: `Not chosen. ${NO_SPECIES}`, yours: false, act: 'Choose' };
    const name = speciesName(pick.species, know);
    const theirs = [optionName(pick, know), cantripName(played, know), featSaid(played, know)];
    const rest = theirs.filter(Boolean);
    return { text: [name, ...rest].join(', '), yours: true, short: name };
  },
  issues(hero, know) {
    if (!hero.species) return [];
    const list = know.species.listOf(hero);
    const played = asPlayed(hero, list, know.feats.listOf(hero));
    return [
      ...(list ? choiceIssues(played, list.species) : []),
      ...strays(hero, know),
      ...featIssues(played, know),
    ];
  },
  near: (hero) => {
    const id = `species-${hero.id}`;
    return hero.species ? [`#${id}-${hero.species.species}`, `#${id}`] : [`#${id}`];
  },
  back: {
    label: 'No species',
    decided: NO_SPECIES,
    apply: (hero) => ({ species: undefined, feats: withoutSpeciesFeat(hero.feats) }),
  },
  said(before, after, know) {
    if (!after.species) return `No species${takenOff(before, know)}.`;
    if (after.species.species === before.species?.species) return withinSaid(before, after, know);
    return `${speciesName(after.species.species, know)} is chosen${takenOff(before, know)}.`;
  },
};
