// The words of the better fights set against the worse. Which opening somebody
// chose is not among them (see `party-compare.ts`): only who acted first, and of
// an opening whether it worked. Neither is said as the reason a fight went one
// way or the other.

import { Comparison, Contrast, LEAST, Share, compare } from '../core/party/party-compare';
import { Facts } from '../core/party/party-story';
import { Card, capital, shareSaid } from './story-say';

export interface Bar {
  /** The group, in a word or two. */
  group: string;
  share: string;
  count: string;
  /** Of the whole width. */
  width: number;
}

export interface Line {
  said: string;
  /** The better fights, then the worse. */
  bars: [Bar, Bar];
}

export interface Side {
  title: string;
  lines: Line[];
}

export interface CompareView {
  /** The two groups and their numbers; empty where there are none. */
  lead: string;
  /** Who acted first and whether openings worked; `null` where nothing is to be listed. */
  lists: { first: Side[]; worked: { title: string; lines: Line[] }[] } | null;
  /** In place of the lists where there are none. */
  nothing: string;
}

/** The two groups by where the ladder is cut: their names, and what the lead says of them. */
function groups({ cut, better, worse }: Comparison, undecided: number) {
  const said: Record<number, [string, string, string]> = {
    1: [
      'All standing',
      'Other fights',
      `The ${better} fights the party won with everybody still standing, set against the other ${worse} fights.`,
    ],
    2: [
      'Won, nobody killed',
      'Other fights',
      `The ${better} fights the party won with nobody killed, set against the other ${worse} fights.`,
    ],
    3: undecided
      ? [
          'Fights won',
          'Fights not won',
          `The ${better} fights the party won, set against the ${worse} fights it did not win.`,
        ]
      : [
          'Fights won',
          'Fights lost',
          `The ${better} fights the party won, set against the ${worse} fights it lost.`,
        ],
    4: [
      'Not lost',
      'Fights lost',
      `The ${better} fights the party did not lose, set against the ${worse} it lost.`,
    ],
    5: [
      'Somebody alive',
      'All killed',
      `The ${better} fights that left somebody alive, set against the ${worse} that killed everybody.`,
    ],
  };
  const [first, second, lead] = said[cut];
  return { names: [first, second] as const, lead };
}

function lineOf(said: string, names: readonly [string, string], of: Contrast): Line {
  const bar = ({ n, of: all }: Share, group: string): Bar => ({
    group,
    share: shareSaid(n, all),
    count: `${n} of ${all}`,
    width: n / all,
  });
  return { said, bars: [bar(of.better, names[0]), bar(of.worse, names[1])] };
}

/** The heading over a creature's openings: "4 × Ogre", but one monster by its name alone. */
const headingOf = (card: Card) => (card.count > 1 ? card.title : card.name);

function workedLine(card: Card, contrast: Contrast, names: readonly [string, string]): Line {
  const { kind, b: deed } = contrast.fact;
  const [one, several] = card.hero ? ['monster', 'monsters'] : ['hero', 'heroes'];
  // What `landed` counts: Hit Points lost, or a condition or a hindrance that took hold.
  const did =
    kind === 'caught2' ? `it caught two or more ${several}` : `it damaged or hindered a ${one}`;
  const said =
    card.count > 1
      ? `The first ${card.name} to act opened with ${deed}: ${did}.`
      : `When ${card.who} opened with ${deed}, ${did}.`;
  return lineOf(said, names, contrast);
}

/** Why the fights do not split into two groups. */
function noSplit(ladder: readonly number[]): string {
  const runs = ladder.reduce((sum, fights) => sum + fights, 0);
  const need = `a comparison needs at least ${LEAST} fights on each side`;
  if (runs === 1) return `only one fight is counted, and ${need}`;
  if (runs < 2 * LEAST) return `only ${runs} fights are counted, and ${need}`;
  const most = Math.max(...ladder);
  const same = most === runs ? `all ${runs}` : `${most} of ${runs}`;
  return `${same} fights ended the same way, and ${need}`;
}

/** Why no line is listed although there are two groups. */
const nothingListed = (backwards: boolean) =>
  backwards
    ? 'Nothing is listed: the only openings that differ enough worked more often when their own side did worse, and that says more about how the fight stood than about the opening.'
    : 'Nothing stood out: nothing compared in at least 30 fights of each group differs by 15 points or more and by more than chance would give.';

/** `runs` fights and their facts, said; `told` is whether what happened most often follows. */
export function compareView(
  facts: Facts,
  ladder: readonly number[],
  cards: readonly Card[],
  told: boolean,
): CompareView {
  const found = compare(facts, ladder);
  if (!found) {
    const below = told ? ' What happened most often is told below.' : '';
    return {
      lead: '',
      lists: null,
      nothing: `There is nothing to set against each other here: ${noSplit(ladder)}.${below}`,
    };
  }
  const { names, lead } = groups(found, ladder[3]);
  const cardOf = new Map(cards.map((card) => [card.id, card]));

  const side = (title: string, list: readonly Contrast[]): Side => ({
    title,
    lines: list.map((contrast) => {
      const { a, b } = contrast.fact;
      const foe = cardOf.get(b)!;
      const behind = foe.count > 1 ? `every ${foe.name}` : foe.who;
      const said = `${capital(cardOf.get(a)!.who)} was ahead of ${behind} in the turn order.`;
      return lineOf(said, names, contrast);
    }),
  });
  const { better, worse } = found.first;
  const first = [
    side('Seen more often in the better fights', better),
    side('Seen more often in the worse fights', worse),
  ];
  const worked = found.worked.map(({ node, list }) => ({
    title: headingOf(cardOf.get(node)!),
    lines: list.map((contrast) => workedLine(cardOf.get(node)!, contrast, names)),
  }));
  const some = better.length + worse.length + worked.length > 0;
  return {
    lead,
    lists: some ? { first: better.length + worse.length ? first : [], worked } : null,
    nothing: some ? '' : nothingListed(found.backwards),
  };
}
