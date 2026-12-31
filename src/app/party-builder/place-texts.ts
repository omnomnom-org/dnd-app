// What each of the three places says under its name. Pure: `sim-places.ts` keeps
// what this is read from.

import { chanceOf } from '../core/party/party-result';
import {
  DIFFICULTIES,
  FightSettings,
  Hero,
  Shape,
  crText,
  fightOf,
} from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { ALL_RUNS } from './fight-result';
import { SimPage } from './sim-pages';

export interface PlaceFacts {
  heroes: readonly Pick<Hero, 'level'>[];
  fight: FightSettings;
  /** How many things of the party stand in the way of a fight. */
  toSettle: number;
  play: PlayState | null;
  /** A fight ended with a result that has not been looked at. */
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

const SHAPE_WORDS: Record<Shape, string> = {
  single: 'one big monster',
  pack: 'a few alike',
  swarm: 'a swarm',
  mixed: 'mixed group',
};

const both = (text: string): PlaceText => ({ full: text, short: text });
const counted = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);

function levelText(heroes: PlaceFacts['heroes']): string {
  const levels = heroes.map((hero) => hero.level);
  const low = Math.min(...levels);
  const high = Math.max(...levels);
  return low === high ? `level ${low}` : `levels ${low} to ${high}`;
}

function partyText({ heroes, toSettle }: PlaceFacts): PlaceText {
  if (toSettle) {
    const full = `${counted(toSettle, 'thing')} to settle`;
    return { full, short: `${toSettle} to settle`, mark: 'settle' };
  }
  const n = heroes.length;
  if (!n) return { full: 'No characters yet', short: 'Empty' };
  const level = levelText(heroes);
  return { full: `${counted(n, 'character')}, ${level}`, short: `${n}, ${level}` };
}

function encounterText({ fight: settings }: PlaceFacts): PlaceText {
  const fight = fightOf(settings);
  if (fight.kind === 'monsters') {
    const n = fight.picks.reduce((sum, pick) => sum + pick.count, 0);
    if (!n) return { full: 'Nothing picked yet', short: 'None yet', mark: 'settle' };
    const short = counted(n, 'monster');
    return { full: `${short} picked`, short };
  }
  let short: string;
  if (fight.kind === 'cr') {
    short = `CR ${crText(fight.cr)}`;
  } else {
    const { percent } = fight;
    const { label } = DIFFICULTIES.find((d) => d.value === fight.difficulty)!;
    const sign = percent > 0 ? '+' : '−';
    short = percent ? `${label} ${sign}${Math.abs(percent)}%` : label;
  }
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
  if (unseen) return { full: `New: ${won} won`, short: `New: ${won}`, mark: 'new' };
  if (old) return { full: `${won} won, before your changes`, short: `${won}, old` };
  return { full: `${won} of fights won`, short: `${won} won` };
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
