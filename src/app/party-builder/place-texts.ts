// What each of the three places says under its name. Pure: `sim-places.ts` keeps
// what this is read from.

import { titleCase } from '../core/game-data/game-format';
import { chanceOf } from '../core/party/party-result';
import { FightSettings, Hero, fightOf } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { SHAPE_WORDS, counted, levelText, sizeText } from './encounter-words';
import { ALL_RUNS } from './fight-result';
import { SimPage } from './sim-pages';

export interface PlaceFacts {
  heroes: readonly Pick<Hero, 'level'>[];
  fight: FightSettings;
  /** How many things of the party stand in the way of a fight. */
  toSettle: number;
  /** How many of the reasons against a fight are about the encounter. */
  encounterToSettle: number;
  play: PlayState | null;
  /** A fight has ended and that has not been looked at. */
  unseen: boolean;
  /** The result is from before a change. */
  old: boolean;
}

/** `full` is read out everywhere; `short` is what a phone shows in its place. */
export interface PlaceText {
  full: string;
  short: string;
  mark?: 'settle' | 'new';
}

const both = (text: string): PlaceText => ({ full: text, short: text });

const settleText = (n: number): PlaceText => ({
  full: `${counted(n, 'thing')} to settle`,
  short: `${n} to settle`,
  mark: 'settle',
});

function partyText({ heroes, toSettle }: PlaceFacts): PlaceText {
  if (toSettle) return settleText(toSettle);
  const n = heroes.length;
  if (!n) return { full: 'No characters yet', short: 'Empty' };
  const level = levelText(heroes);
  return { full: `${counted(n, 'character')}, ${level}`, short: `${n}, ${level}` };
}

function encounterText({ fight: settings, encounterToSettle }: PlaceFacts): PlaceText {
  const fight = fightOf(settings);
  const n = fight.kind === 'monsters' ? fight.picks.reduce((sum, pick) => sum + pick.count, 0) : 0;
  // Said in its own words, also while it is the reason against a fight.
  if (fight.kind === 'monsters' && !n) {
    return { full: 'Nothing picked yet', short: 'None yet', mark: 'settle' };
  }
  if (encounterToSettle) return settleText(encounterToSettle);
  if (fight.kind === 'monsters') {
    const short = counted(n, 'monster');
    return { full: `${short} picked`, short };
  }
  const short = sizeText(fight);
  return { full: `${short}, ${SHAPE_WORDS[fight.shape]}`, short };
}

function runningText({ waking, result }: PlayState): PlaceText {
  if (waking) return { full: 'The simulator is waking up', short: 'Waking up' };
  const short = `${result?.runs ?? 0} of ${ALL_RUNS}`;
  return { full: `${short} fights played`, short };
}

function resultsText({ play, unseen, old }: PlaceFacts): PlaceText {
  if (play?.playing) return runningText(play);
  const result = play?.result;
  if (!result) {
    return play?.failure ? { ...both('Not played'), mark: 'settle' } : both('No fight yet');
  }
  const won = chanceOf(result.wins, result.runs).headline;
  // Of a fight that ended early, how many were played is part of what it says.
  const part = result.runs < ALL_RUNS;
  const of = part ? `${won} of ${result.runs}` : won;
  const seen = part ? of : `${won} won`;
  const since = old ? ', before your changes' : '';
  if (unseen) {
    const short = old ? `${titleCase(seen)}, old` : `New: ${of}`;
    return { full: `New: ${of} won${since}`, short, mark: 'new' };
  }
  if (old) return { full: `${titleCase(of)} won${since}`, short: `${titleCase(of)}, old` };
  const full = part ? `${of} fights won` : `${won} of fights won`;
  return { full: titleCase(full), short: titleCase(seen) };
}

export function placeTexts(facts: PlaceFacts): Record<SimPage, PlaceText> {
  return {
    party: partyText(facts),
    encounter: encounterText(facts),
    results: resultsText(facts),
  };
}

/** How much of a running fight is played, for the line under Results; null while none runs. */
export function playedShare(play: PlayState | null): number | null {
  if (!play?.playing) return null;
  // Never so short that it cannot be seen.
  return Math.max(0.03, (play.result?.runs ?? 0) / ALL_RUNS);
}
