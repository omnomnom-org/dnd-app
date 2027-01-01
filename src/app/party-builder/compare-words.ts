// The words of the better fights set against the worse. Only who acted first is
// settled when a fight starts. How somebody opened is chosen when their turn
// comes, after what the others have done: it is said as what was done, never as
// the reason a fight went one way or the other.

import { Comparison, Contrast, Opening, Share, compare } from '../core/party/party-compare';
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
  /** Who acted first and how they opened; `null` where nothing is to be listed. */
  lists: { first: Side[]; openings: { title: string; lines: Line[] }[] } | null;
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

/** Who a sentence about a node speaks of. */
interface Who {
  /** As a heading. */
  title: string;
  /** What opened: a hero, the monster, or the first of its kind to act. */
  opener: string;
  /** What it opened against, one and several. */
  others: readonly [string, string];
  /** As one of a kind is named after "before". */
  first: string;
}

const MONSTERS = ['monster', 'monsters'] as const;
const HEROES = ['hero', 'heroes'] as const;

function whoIs(card: Card): Who {
  if (card.hero) {
    return { title: card.title, opener: card.who, others: MONSTERS, first: card.who };
  }
  // A kind of monster's title is "4 × Ogre".
  const name = card.title.slice(card.title.indexOf('×') + 2);
  return card.count > 1
    ? {
        title: card.title,
        opener: `the first of the ${card.title} to act`,
        others: HEROES,
        first: `the first ${name}`,
      }
    : { title: name, opener: card.who, others: HEROES, first: card.who };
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

function openingLines(
  who: Who,
  { deed, open, outcome }: Opening,
  names: readonly [string, string],
) {
  const lines: Line[] = [];
  if (open) lines.push(lineOf(`${capital(who.opener)} opened with ${deed}.`, names, open));
  if (outcome) {
    const [one, several] = who.others;
    const did =
      outcome.fact.kind === 'caught2'
        ? `it caught two or more ${several}`
        : `it took effect on at least one ${one}`;
    lines.push(lineOf(`When ${who.opener} opened with ${deed}, ${did}.`, names, outcome));
  }
  return lines;
}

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
      nothing: `There is nothing to set against each other here: that takes two groups of at least 30 fights each, and the fights counted here do not split that way.${below}`,
    };
  }
  const { names, lead } = groups(found, ladder[3]);
  const who = new Map(cards.map((card) => [card.id, whoIs(card)]));

  const side = (title: string, list: readonly Contrast[]): Side => ({
    title,
    lines: list.map((contrast) => {
      const { a, b } = contrast.fact;
      const said = `${capital(who.get(a)!.opener)} took their turn before ${who.get(b)!.first}.`;
      return lineOf(said, names, contrast);
    }),
  });
  const { better, worse } = found.first;
  const first = [
    side('Seen more often in the better fights', better),
    side('Seen more often in the worse fights', worse),
  ];
  const openings = found.openings.map(({ node, list }) => ({
    title: who.get(node)!.title,
    lines: list.flatMap((opening) => openingLines(who.get(node)!, opening, names)),
  }));
  const some = better.length + worse.length + openings.length > 0;
  return {
    lead,
    lists: some ? { first: better.length + worse.length ? first : [], openings } : null,
    nothing: some
      ? ''
      : 'Nothing stood out: nothing counted in at least 30 fights of each group differs by 15 points or more and by more than chance would give.',
  };
}
