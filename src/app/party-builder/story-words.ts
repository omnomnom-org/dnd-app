// The story of the fight in words and in the numbers its pictures are drawn
// from. "Per fight" is the sum over all fights divided by their number; heroes
// are "they", and no plural is built from a monster's name.

import { LADDER_STEPS, Story, StoryNode } from '../core/party/party-story';
import { listed } from './old-result';

/** A mean as it is said: one decimal, and what is not quite nothing is never 0.0. */
export function decimal(value: number): string {
  if (value > 0 && value < 0.05) return 'under 0.1';
  return value >= 100 ? String(Math.round(value)) : value.toFixed(1);
}

export interface Foe {
  slug: string;
  name: string;
  count: number;
}

export interface Monster extends Foe {
  node: StoryNode;
}

/** A story with each of its counts put to who it is about. */
export interface Told {
  runs: number;
  ladder: number[];
  rounds: Story['rounds'];
  /** In the party's order. */
  heroes: StoryNode[];
  /** One entry for each kind. */
  monsters: Monster[];
}

/** `null` unless the story has counts for every hero and every kind of monster. */
export function tellStory(
  story: Story,
  runs: number,
  heroCount: number,
  foes: readonly Foe[],
): Told | null {
  const kinds = new Map<string, Foe>();
  for (const { slug, name, count } of foes) {
    kinds.set(slug, { slug, name, count: count + (kinds.get(slug)?.count ?? 0) });
  }
  // The simulator numbers the heroes by their place: see party-request.ts.
  const heroes = Array.from(
    { length: heroCount },
    (_, i) => story.nodes[i ? `hero-${i + 1}` : 'hero'],
  );
  const monsters = [...kinds.values()].map((foe) => ({ ...foe, node: story.nodes[foe.slug] }));
  const whole = monsters.length && heroes.every(Boolean) && monsters.every(({ node }) => node);
  return whole ? { runs, ladder: story.ladder, rounds: story.rounds, heroes, monsters } : null;
}

// ---- How the fights ended ------------------------------------------------

export const ENDINGS = [
  'Won, everybody standing',
  'Won, somebody down, nobody killed',
  'Won, somebody killed',
  'Undecided after 50 rounds',
  'Lost, somebody still alive',
  'Lost, everybody killed',
];

export interface Ending {
  text: string;
  fights: number;
  /** Whole percent; all of them add up to 100. */
  share: number;
  tags: string[];
}

/**
 * Whole percentages that add up to 100: an ending that happened has 1 at least,
 * and what is left over goes to those that lost the most by rounding down.
 */
export function shares(ladder: readonly number[], runs: number): number[] {
  const exact = ladder.map((fights) => (100 * fights) / runs);
  const out = exact.map((value) => (value ? Math.max(1, Math.floor(value)) : 0));
  let left = 100 - out.reduce((sum, share) => sum + share, 0);
  while (left !== 0) {
    const step = Math.sign(left);
    // The furthest below its exact value goes up; the furthest above it, down.
    const open = out
      .map((share, i) => ({ i, share, short: step * (exact[i] - share) }))
      .filter(({ i, share }) => exact[i] > 0 && (step > 0 || share > 1))
      .sort((a, b) => b.short - a.short);
    for (const { i } of open.slice(0, Math.abs(left))) {
      out[i] += step;
      left -= step;
    }
  }
  return out;
}

/** The best and the worst ending that happened, and the most common ones. */
function marks(ladder: readonly number[]) {
  const happened = [...ladder.keys()].filter((i) => ladder[i] > 0);
  const most = Math.max(...ladder);
  return {
    best: happened[0],
    worst: happened[happened.length - 1],
    usual: happened.filter((i) => ladder[i] === most),
    most,
    wonNone: happened[0] >= LADDER_STEPS / 2,
  };
}

export function endings(ladder: readonly number[], runs: number): Ending[] {
  const { best, worst, usual, wonNone } = marks(ladder);
  const bestTag = wonNone ? 'least bad' : 'best';
  const share = shares(ladder, runs);
  return ENDINGS.map((text, i) => ({
    text,
    fights: ladder[i],
    share: share[i],
    tags: [
      i === best ? bestTag : '',
      i === worst && worst !== best ? 'worst' : '',
      usual.includes(i) ? 'most common' : '',
    ].filter(Boolean),
  }));
}

function mostCommon(ladder: readonly number[], runs: number): string {
  const { best, worst, usual, most, wonNone } = marks(ladder);
  const quoted = usual.map((i) => `“${ENDINGS[i]}”`);
  if (usual.length > 1) {
    return `The most common were ${listed(quoted)}, each in ${most} of ${runs}.`;
  }
  if (usual[0] === best) {
    return `The ${wonNone ? 'least bad' : 'best'} ending was also the most common.`;
  }
  if (usual[0] === worst) return 'The worst ending was also the most common.';
  return `The most common was ${quoted[0]}, in ${most} of ${runs}.`;
}

export function endingsSaid(ladder: readonly number[], runs: number): string {
  const { best, worst, wonNone } = marks(ladder);
  const first = `“${ENDINGS[best]}”, in ${ladder[best]} of ${runs} fights.`;
  const said = [
    wonNone
      ? `The party won none of the ${runs} fights. The least bad ending was ${first}`
      : `The best ending that happened was ${first}`,
  ];
  if (best === worst) said.push('Every fight ended this way.');
  else {
    said.push(
      `The worst was “${ENDINGS[worst]}”, in ${ladder[worst]} of ${runs}.`,
      mostCommon(ladder, runs),
    );
  }
  return said.join(' ');
}

// ---- The usual course of a fight -----------------------------------------

export interface Tile {
  label: string;
  value: string;
  note: string;
}

const total = (nodes: readonly StoryNode[], field: keyof StoryNode) =>
  nodes.reduce((sum, node) => sum + node[field], 0);

export function courseTiles({ runs, rounds, heroes, monsters }: Told): Tile[] {
  const acted = total(heroes, 'acted');
  const nodes = monsters.map((monster) => monster.node);
  const fallen = total(nodes, 'fallen');
  const inAFight = monsters.reduce((sum, monster) => sum + monster.count, 0);
  return [
    {
      label: 'Rounds in a fight',
      value: decimal(rounds.sum / runs),
      note: `shortest ${rounds.min}, longest ${rounds.max}`,
    },
    {
      label: 'Turns in which the party acted',
      value: decimal(acted / runs),
      note: `of ${decimal(total(heroes, 'came') / runs)} turns that came to them`,
    },
    {
      label: 'Monsters brought down',
      value: fallen ? decimal(fallen / runs) : 'none',
      note: `of ${inAFight} in a fight`,
    },
    {
      label: 'Party turns for each monster brought down',
      value: fallen ? decimal(acted / fallen) : 'none',
      note: fallen
        ? 'turns acted, divided by monsters brought down'
        : 'No monster was brought down in any fight.',
    },
  ];
}

// ---- What each one did ---------------------------------------------------

/** The kinds a turn can be, in the order of the bar; `mark` names its pattern. */
export const TURNS = [
  { field: 'attacked', mark: 'attacked', name: 'Attacked' },
  { field: 'helpedOnly', mark: 'helped', name: 'Only helped a companion' },
  { field: 'other', mark: 'other', name: 'Did something else' },
  { field: 'lost', mark: 'lost', name: 'Lost the turn to a monster' },
  { field: 'down', mark: 'down', name: 'Down at 0 Hit Points' },
  { field: 'dead', mark: 'dead', name: 'Dead' },
] as const;

/** The stretches of a hero's bar: only what happened. */
export function turnBar(node: StoryNode): { mark: string; turns: number }[] {
  return TURNS.map(({ field, mark }) => ({ mark, turns: node[field] })).filter(
    ({ turns }) => turns > 0,
  );
}

export function turnsSaid(node: StoryNode, runs: number): string {
  if (!node.came) return 'No turn came to them: every fight was over before one did.';
  const each = (value: number) => decimal(value / runs);
  const parts = TURNS.filter(({ field }) => node[field]).map(
    ({ field, name }) => `${each(node[field])} ${name[0].toLowerCase()}${name.slice(1)}`,
  );
  const said = [`${each(node.came)} turns came to them in a fight: ${listed(parts)}.`];
  if (node.helped > node.helpedOnly) {
    said.push(
      `They helped a companion in ${each(node.helped)} turns, counting those in which they also attacked.`,
    );
  }
  said.push(
    node.struckBack
      ? `They struck back in ${each(node.struckBack)} turns.`
      : 'They never struck back.',
  );
  return said.join(' ');
}

// `fallen` counts every time they dropped, so it says nothing of who died.
function wentDown({ wentDownFights, firstDownRoundSum }: StoryNode, runs: number): string {
  if (!wentDownFights) return 'They never went down.';
  const round = firstDownRoundSum / wentDownFights;
  const when =
    wentDownFights === 1
      ? `first in round ${round}`
      : `the first time on average in round ${decimal(round)}`;
  return `They went down in ${wentDownFights} of ${runs} fights, ${when}.`;
}

export function fateSaid(node: StoryNode, runs: number): string {
  // Counts also a hero who lost their first turn and fell later.
  const early = node.downBeforeFirstTurnFights
    ? `They were down before they had acted once in ${node.downBeforeFirstTurnFights} of ${runs} fights.`
    : '';
  const felled = node.broughtDown
    ? `They brought down ${decimal(node.broughtDown / runs)} monsters in a fight.`
    : 'They brought down no monster.';
  return [early, wentDown(node, runs), felled].filter(Boolean).join(' ');
}

export function monsterSaid({ count, node }: Monster, runs: number): string {
  const one = count === 1;
  const lost = node.lost ? ` and lost ${decimal(node.lost / runs)} turns to the party` : '';
  const many = one ? 'It' : 'Together they';
  const none = one ? 'It' : 'They';
  const turns = node.acted
    ? `${many} acted in ${decimal(node.acted / runs)} turns in a fight${lost}.`
    : `${none} never acted${lost}.`;
  return `${turns} ${broughtDown(count, node, runs)}`;
}

// One monster is brought down in a number of fights; of several, a number are.
function broughtDown(count: number, node: StoryNode, runs: number): string {
  if (count === 1) {
    return node.wentDownFights
      ? `It was brought down in ${node.wentDownFights} of ${runs} fights.`
      : 'It was never brought down.';
  }
  return node.fallen
    ? `${decimal(node.fallen / runs)} of the ${count} were brought down in a fight.`
    : `None of the ${count} was brought down in any fight.`;
}
