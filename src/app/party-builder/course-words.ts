// What happened most often, round by round. Each line is counted on its own over
// all fights, so nothing here may read as the tale of one fight.

import { RoundEvent, Story, reached } from '../core/party/party-story';
import { Card, capital } from './story-say';

/** A line is told where it was so in one fight in this many. */
const ONE_IN = 4;
/** Rounds are told until this share of the fights is over, and so many at most. */
const MOST_OVER = 0.75;
const MOST_ROUNDS = 6;
/** Lines of a round that stand open; the rest is folded. */
export const LINES_OPEN = 6;

export interface EventLine {
  said: string;
  /** "273 of 500" */
  count: string;
  /** Of all fights. */
  width: number;
}

export interface RoundBlock {
  title: string;
  /** Unfolded when the page comes. */
  open: boolean;
  first: EventLine[];
  more: EventLine[];
}

export interface CourseView {
  intro: string;
  rounds: RoundBlock[];
  /** How many fights went on beyond the rounds told; empty where none did. */
  after: string;
}

/** Who a line speaks of: a hero, the one monster of its kind, or one of several. */
interface Who {
  hero: boolean;
  one: boolean;
  name: string;
  subject: string;
}

function whoIs(card: Card): Who {
  const name = card.hero ? card.title : card.title.slice(card.title.indexOf('×') + 2);
  const one = card.count === 1;
  const subject = one ? capital(card.who) : `One ${name}`;
  return { hero: card.hero, one, name, subject };
}

/** What a row says; `null` for one that this page does not tell, or not of this creature. */
const SAID: Record<string, (who: Who, deed: string) => string | null> = {
  firstTurn: (who) => `${who.subject} took the first turn.`,
  downBeforeFirstTurn: (who) => `${who.subject} was down before their first turn.`,
  wentDown: (who) => `${who.subject} went down to 0 Hit Points.`,
  killed: (who) => `${who.subject} was killed.`,
  broughtBackUp: (who) => `${who.subject} was brought back up from 0 Hit Points.`,
  lostTurn: (who) => `${who.subject} lost ${who.hero ? 'their' : 'its'} turn.`,
  // Of one monster alone this is said as the last.
  oneBroughtDown: (who) => (who.one ? null : `One ${who.name} was brought down.`),
  lastBroughtDown: (who) => `The ${who.one ? '' : 'last '}${who.name} was brought down.`,
  bigDeed: (who, deed) => (deed ? `${who.subject} used ${deed}.` : null),
  hurtAllStanding: (who, deed) =>
    deed
      ? `${deed} of ${who.one ? 'the' : 'one'} ${who.name} hurt every hero still standing.`
      : null,
};

/** What was so before a hero could do anything about it: told at the start. */
const atStart = ({ what, round }: RoundEvent) =>
  what === 'firstTurn' || (what === 'downBeforeFirstTurn' && round === 1);

const ENDED = [
  ['won', 'The fight ended: the party won.'],
  ['lost', 'The fight ended: the party lost.'],
  ['undecided', 'The fight was stopped, still undecided.'],
] as const;

const LISTED =
  'Listed is what at least one fight in four saw: who took the first turn, who went down, was killed or brought back up, which monsters were brought down, lost turns, how fights ended, and the big deeds, that is spells that use a slot and abilities that are no plain weapon attack.';

const introOf = (runs: number) =>
  runs === 1
    ? 'Only one fight is counted, so each line is something that happened in it. Listed are who took the first turn, who went down, was killed or brought back up, which monsters were brought down, lost turns, how it ended, and the big deeds, that is spells that use a slot and abilities that are no plain weapon attack.'
    : `Each line says in how many of the ${runs} fights it happened, in that round. ${LISTED} Each line is counted on its own: no one fight need have had them all.`;

function stillGoing(round: number, going: number, runs: number): string {
  if (!going) return '';
  if (runs === 1) return `After round ${round}, the fight was still going.`;
  const were = going === 1 ? 'was' : 'were';
  return `After round ${round}, ${going} of ${runs} fights ${were} still going.`;
}

/**
 * The lines of each round, as far as most fights went; `null` where there is no
 * line to tell.
 */
export function courseView(
  course: readonly RoundEvent[],
  { endedIn, rounds }: Pick<Story, 'endedIn' | 'rounds'>,
  runs: number,
  cards: readonly Card[],
): CourseView | null {
  const who = new Map(cards.map((card) => [card.id, whoIs(card)]));
  const over = (round: number) => runs - reached(endedIn, runs, round + 1);
  let last = 1;
  while (last < Math.min(MOST_ROUNDS, rounds.max) && over(last) < MOST_OVER * runs) last++;

  const often = (fights: number) => fights * ONE_IN >= runs;
  const line = (said: string, fights: number): EventLine => ({
    said,
    count: `${fights} of ${runs}`,
    width: fights / runs,
  });
  const linesOf = (rows: readonly RoundEvent[]) =>
    rows.flatMap((row) => {
      const node = who.get(row.who);
      const said = node && often(row.fights) ? SAID[row.what]?.(node, row.deed) : null;
      return said ? [line(said, row.fights)] : [];
    });
  const endings = (round: number) =>
    ENDED.flatMap(([ending, said]) => {
      const fights = endedIn[ending][round] ?? 0;
      return often(fights) ? [line(said, fights)] : [];
    });

  const block = (title: string, open: boolean, lines: EventLine[]): RoundBlock => {
    const sorted = [...lines].sort((a, b) => b.width - a.width || a.said.localeCompare(b.said));
    return { title, open, first: sorted.slice(0, LINES_OPEN), more: sorted.slice(LINES_OPEN) };
  };
  const start = linesOf(course.filter(atStart));
  const told = Array.from({ length: last }, (_, i) => i + 1).map((round) => {
    const rows = course.filter((row) => row.round === round && !atStart(row));
    const went = reached(endedIn, runs, round);
    const far = round > 1 && runs > 1 ? ` · ${went} of ${runs} fights got this far` : '';
    return block(`Round ${round}${far}`, round === 1, [...linesOf(rows), ...endings(round)]);
  });
  const all = [...(start.length ? [block('At the start', true, start)] : []), ...told];
  if (!all.some((round) => round.first.length)) return null;

  return { intro: introOf(runs), rounds: all, after: stillGoing(last, runs - over(last), runs) };
}
