// Fights round by round, written as tables and read into what the simulator
// answers with. FIGHT_62 is a fight as the simulator told it (five parties
// against a Young Black Dragon and a Wyvern, seed 3, run 62).
//
// The table: one line for each creature (id, name, node, Hit Points), then the
// rounds. A turn is `id kind`, with `to <id> <with>` for a turn lost and `died`.
// A deed is indented: `[by] [~ not used] [^ off the turn] Name: what, what`,
// where a hit is `on -taken [zero] [kill] [missed] [saved] [failedN]`, healing
// `on +amount [raised]` and a condition `on is what`. `end` names who changed.

import { Example } from './party-story';

type Row = Record<string, unknown>;

const HIT_FLAGS = ['kill', 'missed', 'saved'] as const;

function entry(text: string) {
  const [on, what, ...rest] = text.split(' ');
  if (what === 'is') return { list: 'conditions', item: { on, what: rest[0] } };
  if (what.startsWith('+')) {
    const item = { on, amount: Number(what.slice(1)), raised: rest.includes('raised') };
    return { list: 'healed', item };
  }
  const failed = rest.find((word) => word.startsWith('failed'));
  const item: Row = { on, taken: Number(what.slice(1)), toZero: rest.includes('zero') };
  item['kill'] = false;
  for (const flag of HIT_FLAGS.filter((name) => rest.includes(name))) item[flag] = true;
  if (failed) item['failedSaves'] = Number(failed.slice('failed'.length));
  return { list: 'hits', item };
}

function deed(line: string, turn: string) {
  const [head, what] = line.trim().split(': ');
  const found = /^(?:(hero\S*|enemy\S*) )?(~?)(\^?)(.+)$/.exec(head)!;
  const [, by, unused, off, name] = found;
  const lists: Record<string, Row[]> = { hits: [], healed: [], conditions: [] };
  for (const { list, item } of (what?.split(', ') ?? []).map(entry)) lists[list].push(item);
  return { by: by ?? turn, name, used: !unused, outOfTurn: !!off, ...lists };
}

function turn(line: string) {
  const [id, kind, ...rest] = line.split(' ');
  const died = rest.at(-1) === 'died';
  const words = died ? rest.slice(0, -1) : rest;
  const held =
    words[0] === 'to' ? { lostTo: { by: words[1], with: words.slice(2).join(' ') } } : {};
  return { id, kind, ...held, ...(died ? { died } : {}), deeds: [] as Row[] };
}

interface Told {
  creatures: Record<string, { name: string; node: string; side: string }>;
  maxHp: Record<string, number>;
  order: string[];
  rounds: { round: number; turns: Row[]; hpAtEnd: Row; stateAtEnd: Row }[];
}

function creature(told: Told, line: string): void {
  const [, id, name, node, hp] = /^(\S+) +(.+?) {2,}(\S+) +(\d+)$/.exec(line)!;
  told.order.push(id);
  told.creatures[id] = { name, node, side: id.startsWith('enemy') ? 'enemy' : 'party' };
  told.maxHp[id] = Number(hp);
}

function openRound(told: Told): void {
  const before = told.rounds.at(-1);
  told.rounds.push({
    round: told.rounds.length + 1,
    turns: [],
    hpAtEnd: { ...(before?.hpAtEnd ?? told.maxHp) },
    stateAtEnd: {
      ...(before?.stateAtEnd ?? Object.fromEntries(told.order.map((id) => [id, 'up']))),
    },
  });
}

function closeRound(told: Told, line: string): void {
  const round = told.rounds.at(-1)!;
  for (const change of line.slice('end'.length).split(',').filter(Boolean)) {
    const [id, hp, state] = change.trim().split(' ');
    round.hpAtEnd[id] = Number(hp);
    round.stateAtEnd[id] = state ?? 'up';
  }
}

function readLine(told: Told, line: string): void {
  const round = told.rounds.at(-1);
  if (/^R\d+$/.test(line)) openRound(told);
  else if (!round) creature(told, line);
  else if (line.startsWith('end')) closeRound(told, line);
  else if (line.startsWith('  ')) {
    const last = round.turns.at(-1) as { id: string; deeds: Row[] };
    last.deeds.push(deed(line, last.id));
  } else round.turns.push(turn(line));
}

/** One of `storyFights`, from its table. */
export function toldFight(table: string, seed: number, run: number, ending: number) {
  const told: Told = { creatures: {}, maxHp: {}, order: [], rounds: [] };
  for (const line of table.split('\n').filter((text) => text.trim())) readLine(told, line);
  const winner = ['party', 'party', 'party', null, 'enemy', 'enemy'][ending];
  return { seed, run, winner, roundCount: told.rounds.length, ending, ...told };
}

/** The example that would name such a fight. */
export function exampleFor(fight: ReturnType<typeof toldFight>): Example {
  const { seed, run, ending: step, roundCount: rounds } = fight;
  return { step, seed, run, rounds, number: run + 1, fights: 1 };
}

// One fighter of level 1 against one Dust Mephit, as the simulator told it (500
// fights in three answers, seed 3, run 4): both fell at once, and nobody won.
export const BOTH_FELL = `
hero     fighter hero  hero         12
enemy-0  Dust Mephit   dust-mephit  17
R1
hero other
enemy-0 attacked
  Claw: hero -0 missed
end hero 12, enemy-0 17
R2
hero attacked
  Longsword: enemy-0 -11
enemy-0 attacked
  Claw: hero -6
end hero 6, enemy-0 6
R3
hero attacked
  Longsword: enemy-0 -4
enemy-0 attacked
  Claw: hero -4
end hero 2, enemy-0 2
R4
hero attacked
  Longsword: enemy-0 -0 missed
enemy-0 attacked
  Claw: hero -0 missed
end hero 2, enemy-0 2
R5
hero attacked
  Longsword: enemy-0 -2 zero kill
  enemy-0 ^Death Burst: hero -2 zero
end hero 0 down, enemy-0 0 dead`;

export const FIGHT_62 = `
hero-2   Sister Wren         hero-2              38
hero-4   Nim                 hero-4              38
hero     Brakka              hero                44
enemy-1  Wyvern              wyvern              127
hero-3   Orlo                hero-3              32
enemy-0  Young Black Dragon  young-black-dragon  127
R1
hero-2 attacked
  Guiding Bolt: enemy-1 -25
hero-4 attacked
  Steady Aim
  Shortbow: enemy-1 -19
hero other
enemy-1 other
hero-3 attacked
  Hypnotic Pattern: enemy-0 is charmed, enemy-0 is incapacitated, enemy-1 is charmed, enemy-1 is incapacitated
enemy-0 lost to hero-3 Hypnotic Pattern
end enemy-1 83
R2
hero-2 attacked
  Guiding Bolt: enemy-1 -17
hero-4 attacked
  Steady Aim
  Shortbow: enemy-1 -32
hero attacked
  Longsword: enemy-1 -5
  Longsword: enemy-1 -0 missed
enemy-1 attacked
  Bite: hero -0 missed
  Sting: hero -0 missed
hero-3 attacked
  Fireball: enemy-1 -23
enemy-0 lost to hero-3 Hypnotic Pattern
end enemy-1 6
R3
hero-2 attacked
  Sacred Flame: enemy-1 -0 saved
hero-4 attacked
  Steady Aim
  Shortbow: enemy-1 -6 zero kill
hero attacked
  Longsword: enemy-0 -12
  Longsword: enemy-0 -0 missed
enemy-1 dead
hero-3 attacked
  Scorching Ray: enemy-0 -0 missed, enemy-0 -0 missed, enemy-0 -3
enemy-0 attacked
  Acid Breath: hero -27 saved
end hero 17, enemy-1 0 dead, enemy-0 112
R4
hero-2 attacked
  Healing Word: hero +8
  Sacred Flame: enemy-0 -3
hero-4 attacked
  Steady Aim
  Shortbow: enemy-0 -16
hero attacked
  Longsword: enemy-0 -0 missed
  Longsword: enemy-0 -7
enemy-1 dead
hero-3 attacked
  Scorching Ray: enemy-0 -15, enemy-0 -5, enemy-0 -2
enemy-0 attacked
  Rend: hero -0 missed
  Rend: hero -0 missed
  Rend: hero -16
end hero 9, enemy-0 64
R5
hero-2 attacked
  Healing Word: hero +8
  Sacred Flame: enemy-0 -0 saved
hero-4 attacked
  Steady Aim
  Shortbow: enemy-0 -23
hero attacked
  Longsword: enemy-0 -6
  Longsword: enemy-0 -10
enemy-1 dead
hero-3 attacked
  Scorching Ray: enemy-0 -4, enemy-0 -10, enemy-0 -0 missed
enemy-0 attacked
  Rend: hero -0 missed
  Rend: hero -0 missed
  Rend: hero -17 zero
end hero 0 down, enemy-0 11
R6
hero-2 attacked
  Healing Word: hero +7 raised
  Sacred Flame: enemy-0 -11 zero kill
end hero 7, enemy-0 0 dead
`;
