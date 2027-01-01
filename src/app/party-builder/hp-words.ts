import { shareSaid } from '../core/party/party-result';
import { ENDINGS as GROUPS } from '../core/party/party-story';
import type { Flows, HpGroup, Story } from '../core/party/party-story';
import { Tile, Told, decimal, heroNode } from './story-words';

type Ending = (typeof GROUPS)[number];
export type Side = 'party' | 'monsters';
export const SIDES: readonly Side[] = ['party', 'monsters'];

/** What one side lost in an average fight, beside what it has. */
function lostTile(label: string, lost: number, max: number, runs: number, owner: string): Tile {
  const value = decimal(lost / runs);
  const most = max * runs;
  // A rounded number can read as the maximum it is more than.
  const over = Number(value) === max ? 'a little more than' : 'more than';
  const note =
    lost > most
      ? `${over} the ${max} ${owner}, because some were healed and lost again`
      : `${shareSaid(lost, most)} of the ${max} ${owner}`;
  return { label, value, note };
}

export function hpTiles({ runs, heroes, monsters }: Told, { hpLost, hpMax }: Flows): Tile[] {
  const lost = (ids: readonly string[]) => ids.reduce((sum, id) => sum + hpLost[id], 0);
  const beasts = monsters.reduce((count, kind) => count + kind.count, 0);
  return [
    lostTile(
      'Hit Points the party lost',
      lost(heroes.map((_, i) => heroNode(i))),
      hpMax.party,
      runs,
      heroes.length === 1 ? 'they have' : 'they have together',
    ),
    lostTile(
      beasts === 1 ? 'Hit Points the monster lost' : 'Hit Points the monsters lost',
      lost(monsters.map((kind) => kind.slug)),
      hpMax.monsters,
      runs,
      beasts === 1 ? 'it has' : 'they have together',
    ),
  ];
}

// ---- Round by round -------------------------------------------------------

const TITLES: Record<Ending, string> = {
  won: 'Fights won',
  lost: 'Fights lost',
  undecided: 'Fights undecided',
};
/** A picture stops where this many fights in ten are over, or at this round. */
const MOST_OVER = 9;
const LAST_DRAWN = 10;

/** The fights of one ending: what each side had left, and when they were over. */
export interface HpPanel {
  key: Ending;
  title: string;
  fights: number;
  /** The last round that is drawn. */
  rounds: number;
  courses: HpGroup;
  most: Flows['hpMax'];
  /** When half of them were over, in a sentence. */
  half: string;
}

/** What a side had left at the end of a round; a finished fight keeps its last value. */
export function left({ courses, fights, most }: HpPanel, side: Side, round: number) {
  const course = courses[side];
  const sum = course[Math.min(round, course.length - 1)];
  const all = fights * most[side];
  return { at: sum / all, said: shareSaid(sum, all) };
}

function lastDrawn(endedIn: Story['endedIn'][Ending], fights: number, length: number): number {
  const longest = Math.max(1, length - 1);
  let over = 0;
  for (let round = 1; round < longest; round++) {
    over += endedIn[round] ?? 0;
    if (10 * over >= MOST_OVER * fights || round >= LAST_DRAWN) return round;
  }
  return longest;
}

/** How many of the fights were over, once half of them or more were. */
function overSaid(over: number, fights: number): string {
  if (fights === 1) return 'This one fight was';
  if (over === fights) return 'All of these fights were';
  return `${2 * over === fights ? 'Half' : 'More than half'} of these fights were`;
}

function halfSaid(key: Ending, endedIn: Story['endedIn'][Ending], fights: number): string {
  if (key === 'undecided') {
    const these = fights === 1 ? 'This one fight was' : 'These fights were';
    return `${these} stopped after 50 rounds.`;
  }
  let over = 0;
  const rounds = Object.keys(endedIn).map(Number);
  for (const round of rounds.sort((a, b) => a - b)) {
    over += endedIn[round];
    if (2 * over >= fights) {
      return `${overSaid(over, fights)} over by the end of round ${round}.`;
    }
  }
  return '';
}

/** One picture for each ending that some fight had. */
export function hpPanels({ hp, hpMax }: Flows, endedIn: Story['endedIn']): HpPanel[] {
  return GROUPS.filter((key) => hp[key].fights > 0).map((key) => ({
    key,
    title: TITLES[key],
    fights: hp[key].fights,
    rounds: lastDrawn(endedIn[key], hp[key].fights, hp[key].party.length),
    courses: hp[key],
    most: hpMax,
    half: halfSaid(key, endedIn[key], hp[key].fights),
  }));
}
