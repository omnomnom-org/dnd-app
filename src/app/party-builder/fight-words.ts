// The single fights of "Fights to look at": which to show, who is who in them, and the road
// map of one of them. What happened in it, in words, stands in fight-tale.ts.

import { Creature, Round, ToldFight, TurnKind } from '../core/party/party-fights';
import { wasCounted } from '../core/party/party-steps';
import { Example, Story, heroNode } from '../core/party/party-story';
import { Card, capital } from './story-say';
import { ENDINGS, marks } from './story-words';

/** The rounds one table of the road map holds; a longer fight goes on in the next one. */
export const ROUNDS_WIDE = 12;

/**
 * The fights to show: one of the most common ending, of the best and of the worst that there
 * was. Only a fight that was counted is shown.
 */
export function picksFor({ ladder, examples }: Pick<Story, 'ladder' | 'examples'>): Example[] {
  const { usual, best, worst } = marks(ladder);
  const steps = [...new Set([usual[0], best, worst])];
  return steps.flatMap((step) => {
    const found = examples?.find((example) => example.step === step);
    return found && wasCounted(found) ? [found] : [];
  });
}

/** "Best and most common ending" */
export function tabName(step: number, ladder: readonly number[]): string {
  const { usual, best, worst, wonNone } = marks(ladder);
  const roles = [
    step === best ? (wonNone ? 'least bad' : 'best') : '',
    step === worst && worst !== best ? 'worst' : '',
    usual.includes(step) ? 'most common' : '',
  ];
  return `${capital(roles.filter(Boolean).join(' and '))} ending`;
}

function endedSaid({ step, rounds }: Example): string {
  if (ENDINGS[step].startsWith('Undecided'))
    return `It was still undecided after ${rounds} rounds.`;
  const round = rounds === 1 ? 'round' : 'rounds';
  return `It ended “${ENDINGS[step]}” after ${rounds} ${round}.`;
}

/** What the fight shown is, and how many others ended as it did. */
export function aboutSaid(example: Example, ladder: readonly number[], runs: number): string {
  const count = ladder[example.step];
  const so = count === runs ? `All ${runs}` : `${count} of ${runs}`;
  const picked =
    example.fights > 1
      ? ' It was picked as a typical one: its length and the Hit Points left on both sides are near the middle.'
      : '';
  return `This is one single fight, not an average. ${endedSaid(example)} ${so} fights ended that way.${picked}`;
}

/** A creature as a sentence names it. */
export interface Named {
  hero: boolean;
  /** "Wren", "the Ogre", "the second Ogre" */
  who: string;
  /** The same to begin a sentence with. */
  subject: string;
}

const ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
  'thirteenth',
  'fourteenth',
  'fifteenth',
  'sixteenth',
  'seventeenth',
  'eighteenth',
  'nineteenth',
  'twentieth',
];

/** "enemy-10" comes after "enemy-9". */
const place = (id: string) => Number(id.split('-')[1] ?? 1);

/** A row of the road map: a hero, or the monsters of one kind. */
export interface Row {
  name: string;
  hero: boolean;
  ids: string[];
}

/** The heroes in their order, then each kind of monster. */
export function rowsOf(creatures: readonly Creature[], cards: readonly Card[]): Row[] {
  const idsOf = (card: Card) =>
    creatures
      .filter((creature) => creature.node === card.id)
      .map((creature) => creature.id)
      .sort((a, b) => place(a) - place(b));
  const heroes = creatures.filter((creature) => creature.side === 'party').length;
  const order = Array.from({ length: heroes }, (_, i) => heroNode(i));
  const sorted = [
    ...order.map((id) => cards.find((card) => card.id === id)!),
    ...cards.filter((card) => !card.hero),
  ];
  return sorted.map((card) => ({
    name: card.count === 1 ? card.name : card.title,
    hero: card.hero,
    ids: idsOf(card),
  }));
}

/** Who each creature is, so that no two are called the same. */
export function namesOf(
  creatures: readonly Creature[],
  cards: readonly Card[],
): ReadonlyMap<string, Named> {
  const byNode = new Map(cards.map((card) => [card.id, card]));
  const named = (card: Card, who: string): Named => ({
    hero: card.hero,
    who,
    subject: capital(who),
  });
  return new Map(
    rowsOf(creatures, cards).flatMap((row) =>
      row.ids.map((id, i) => {
        const card = byNode.get(creatures.find((creature) => creature.id === id)!.node)!;
        const who = row.ids.length === 1 ? card.who : `the ${ORDINALS[i] ?? i + 1} ${card.name}`;
        return [id, named(card, who)] as const;
      }),
    ),
  );
}

/** The sign of a turn or of how a round ended. */
export type Sign = 'attacked' | 'helped' | 'other' | 'lost' | 'down' | 'dead';

/** In the order in which one of them speaks for a row of several. */
export const SIGNS: [Sign, string][] = [
  ['attacked', 'attacked'],
  ['helped', 'only helped a companion'],
  ['other', 'did something else'],
  ['lost', 'lost the turn'],
  ['down', 'down at 0 Hit Points'],
  ['dead', 'dead or brought down'],
];

const SIGN_OF: Record<TurnKind, Sign> = {
  attacked: 'attacked',
  helpedOnly: 'helped',
  other: 'other',
  lost: 'lost',
  down: 'down',
  dead: 'dead',
};

const TURN_SAID: Record<Sign, string> = {
  attacked: 'attacked',
  helped: 'only helped a companion',
  other: 'did something else',
  lost: 'lost the turn',
  down: 'was down at 0 Hit Points',
  dead: 'was dead',
};

export interface Cell {
  /** What they did on their turn. */
  sign: Sign | '';
  /** How the round ended for one who no longer stood. */
  end: Sign | '';
  /** How many of a kind still stand; `null` in the row of one creature. */
  standing: number | null;
  /** Of their Hit Points, in percent. */
  left: number;
  /** The field in words. */
  said: string;
}

export interface MapTable {
  /** "Rounds 13 to 24" */
  title: string;
  /** 0 is the start. */
  rounds: number[];
  rows: { name: string; hero: boolean; cells: Cell[] }[];
}

// How the round ended for one creature, where that is not what its turn shows already.
function endOf(state: string, sign: Sign | '', hero: boolean) {
  if (state === 'up' || state === sign) return null;
  if (!hero) return { end: 'dead' as const, said: 'brought down' };
  return state === 'down'
    ? { end: 'down' as const, said: 'down at 0 Hit Points at the end of the round' }
    : { end: 'dead' as const, said: 'dead at the end of the round' };
}

interface At {
  row: Row;
  names: ReadonlyMap<string, Named>;
  max: ReadonlyMap<string, number>;
}

function cellOf({ row, names, max }: At, round: Round | null): Cell {
  const total = row.ids.reduce((sum, id) => sum + max.get(id)!, 0);
  const hp = row.ids.reduce((sum, id) => sum + (round ? round.hp[id] : max.get(id)!), 0);
  const up = row.ids.filter((id) => !round || round.state[id] === 'up').length;
  const turns = row.ids.flatMap((id) => {
    const turn = round?.turns.find((one) => one.id === id);
    return turn ? [{ id, sign: SIGN_OF[turn.kind] }] : [];
  });
  const sign = SIGNS.find(([one]) => turns.some((turn) => turn.sign === one))?.[0] ?? '';
  const several = row.ids.length > 1;
  const ended = round && !several ? endOf(round.state[row.ids[0]], sign, row.hero) : null;
  const did = turns.map(({ id, sign: one }) => {
    const what = one === 'dead' && !row.hero ? 'was brought down' : TURN_SAID[one];
    return several ? `${names.get(id)!.who} ${what}` : what;
  });
  const noTurn = round && !did.length ? ['had no turn'] : [];
  const words = [
    ...did,
    ...noTurn,
    ...(several ? [`${up} of ${row.ids.length} standing`] : []),
    ...(ended ? [ended.said] : []),
    `${hp} of ${total} Hit Points`,
  ];
  return {
    sign,
    end: ended?.end ?? '',
    standing: several ? up : null,
    left: Math.min(100, (100 * hp) / total),
    said: words.join('; '),
  };
}

const tableTitle = (rounds: readonly number[]) => {
  if (!rounds[0]) return `Start to round ${rounds.at(-1)}`;
  return rounds.length > 1 ? `Rounds ${rounds[0]} to ${rounds.at(-1)}` : `Round ${rounds[0]}`;
};

/** Creature by round, in tables of `ROUNDS_WIDE` rounds. */
export function mapOf(fight: ToldFight, cards: readonly Card[]): MapTable[] {
  const names = namesOf(fight.creatures, cards);
  const max = new Map(fight.creatures.map((creature) => [creature.id, creature.maxHp]));
  const rows = rowsOf(fight.creatures, cards);
  const all = Array.from({ length: fight.rounds.length + 1 }, (_, i) => i);
  const parts = Math.max(1, Math.ceil(fight.rounds.length / ROUNDS_WIDE));
  return Array.from({ length: parts }, (_, part) => {
    const from = part ? part * ROUNDS_WIDE + 1 : 0;
    const rounds = all.slice(from, (part + 1) * ROUNDS_WIDE + 1);
    return {
      title: tableTitle(rounds),
      rounds,
      rows: rows.map((row) => ({
        name: row.name,
        hero: row.hero,
        cells: rounds.map((r) => cellOf({ row, names, max }, r ? fight.rounds[r - 1] : null)),
      })),
    };
  });
}
