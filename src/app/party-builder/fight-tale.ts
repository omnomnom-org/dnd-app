// What happened in one fight, round by round, in words. Every number is one of the fight's
// own, and nothing is told as used that nobody chose to do.

import { FightDeed, Hit, ToldFight, Turn } from '../core/party/party-fights';
import { Named } from './fight-words';
import { capital, listed } from './story-say';

type Names = ReadonlyMap<string, Named>;

export interface RoundWords {
  round: number;
  lines: string[];
}

/** What nothing names is not told as something anybody used either. */
const unnamed = ({ name }: FightDeed) => name.startsWith('Other ');

/** Deeds that change a strike and do nothing by themselves. */
const WITH_A_STRIKE = new Set(['Divine Smite', 'Riposte']);

const isEmpty = (deed: FightDeed) =>
  !deed.hits.length && !deed.healed.length && !deed.conditions.length;

const sameHand = (a: FightDeed, b: FightDeed) => a.by === b.by && a.outOfTurn === b.outOfTurn;

// The strike such a deed belongs to: the nearest one before it, else after it.
function strikeFor(deeds: readonly FightDeed[], at: number): number {
  const fits = (deed: FightDeed) =>
    sameHand(deed, deeds[at]) && deed.used && deed.hits.some((hit) => !hit.missed);
  const before = deeds
    .slice(0, at)
    .map((deed) => fits(deed))
    .lastIndexOf(true);
  return before < 0 ? deeds.findIndex((deed, i) => i > at && fits(deed)) : before;
}

/** The deeds of a turn, each of those that only change a strike said with that strike. */
function withStrikes(deeds: readonly FightDeed[]): FightDeed[] {
  const list = [...deeds];
  const said = new Set<number>();
  deeds.forEach((deed, at) => {
    const strike = WITH_A_STRIKE.has(deed.name) && isEmpty(deed) ? strikeFor(list, at) : -1;
    if (strike < 0) return;
    list[strike] = { ...list[strike], name: `${list[strike].name} with ${deed.name}` };
    said.add(at);
  });
  return list.filter((_, i) => !said.has(i));
}

/** The deeds of one name by one creature that came one after another, which are told as one. */
function grouped(deeds: readonly FightDeed[]): FightDeed[][] {
  const groups: FightDeed[][] = [];
  for (const deed of deeds) {
    const last = groups.at(-1);
    const alike =
      last && sameHand(last[0], deed) && last[0].name === deed.name && last[0].used === deed.used;
    if (alike) last.push(deed);
    else groups.push([deed]);
  }
  return groups;
}

/** By the creature it happened to, in the order they come. */
function byTarget<T extends { on: string }>(items: readonly T[]): [string, T[]][] {
  const targets = new Map<string, T[]>();
  for (const item of items) targets.set(item.on, [...(targets.get(item.on) ?? []), item]);
  return [...targets];
}

const times = (n: number) => (n > 1 ? ` ${n} times` : '');

function endSaid(hits: readonly Hit[], hero: boolean): string {
  const kill = hits.some((hit) => hit.kill);
  if (kill && hero) return 'was killed';
  if (!kill && !hits.some((hit) => hit.toZero)) return '';
  return hero ? 'went down' : 'was brought down';
}

// What else is so of one who was hit: their saving throws, death saves, and their end.
function fateOf(hits: readonly Hit[], hero: boolean): string[] {
  const saves = hits.filter((hit) => hit.saved).length;
  const failed = hits.reduce((sum, hit) => sum + hit.failedSaves, 0);
  const throws = (n: number) => (n > 1 ? 'throws' : 'throw');
  const saved =
    hits.length === 1 ? 'made the saving throw' : `made ${saves} saving ${throws(saves)}`;
  return [
    saves ? saved : '',
    failed ? `failed ${failed} death saving ${throws(failed)}` : '',
    endSaid(hits, hero),
  ].filter(Boolean);
}

// The damage to one creature. Where it lost nothing, that and no reason for it: temporary
// Hit Points, a kind of damage it takes in and one already at 0 all read the same here.
function landedSaid(on: Named, landed: readonly Hit[]): string {
  const taken = landed.reduce((sum, hit) => sum + hit.taken, 0);
  const fate = fateOf(landed, on.hero);
  // A save that is all there is to tell: many such deeds never take Hit Points.
  if (!taken && fate.length === 1 && landed.every((hit) => hit.saved))
    return `${on.who} ${fate[0]}`;
  const what = taken ? `${taken} damage to ${on.who}` : `no Hit Points lost by ${on.who}`;
  return fate.length ? `${what}, who ${listed(fate)}` : what;
}

// With several targets, a miss says whom it missed.
function hurtSaid(on: Named, hits: readonly Hit[], several: boolean): string {
  const landed = hits.filter((hit) => !hit.missed);
  const missed = hits.length - landed.length;
  const whom = `missed ${on.who}${times(missed)}`;
  if (!landed.length) return whom;
  const done = landedSaid(on, landed);
  if (!missed) return done;
  const rest = several ? whom : `${missed} missed`;
  return `${done}; ${rest}`;
}

function healedSaid(deeds: readonly FightDeed[], names: Names): string[] {
  return byTarget(deeds.flatMap((deed) => deed.healed)).map(([on, heals]) => {
    const amount = heals.reduce((sum, heal) => sum + heal.amount, 0);
    const up = heals.some((heal) => heal.raised) ? ', who got up again' : '';
    const points = amount === 1 ? 'Hit Point' : 'Hit Points';
    return `${amount} ${points} back to ${names.get(on)!.who}${up}`;
  });
}

// Those who are now the same are told together.
function conditionsSaid(deeds: readonly FightDeed[], names: Names): string[] {
  const alike = new Map<string, string[]>();
  for (const [on, list] of byTarget(deeds.flatMap((deed) => deed.conditions))) {
    const what = listed([...new Set(list.map((condition) => condition.what))]);
    alike.set(what, [...(alike.get(what) ?? []), names.get(on)!.who]);
  }
  return [...alike].map(
    ([what, who]) => `${listed(who)} ${who.length > 1 ? 'are' : 'is'} now ${what}`,
  );
}

function effects(deeds: readonly FightDeed[], names: Names): string {
  const targets = byTarget(deeds.flatMap((deed) => deed.hits));
  const hurt = targets.map(([on, hits]) => hurtSaid(names.get(on)!, hits, targets.length > 1));
  return [...hurt, ...healedSaid(deeds, names), ...conditionsSaid(deeds, names)].join('; ');
}

const usedSaid = (deeds: readonly FightDeed[], names: Names) => {
  const done = effects(deeds, names);
  const what = `${deeds[0].name}${times(deeds.length)}`;
  return done ? `used ${what}: ${done}.` : `used ${what}.`;
};

// What nobody chose: what it did, and what it is called. Nothing where it did nothing.
function happenedSaid(deeds: readonly FightDeed[], names: Names): string {
  const done = effects(deeds, names);
  if (!done) return '';
  const { by, name } = deeds[0];
  if (unnamed(deeds[0])) return `${capital(done)}.`;
  const targets = deeds.flatMap((deed) => [...deed.hits, ...deed.healed, ...deed.conditions]);
  const own = targets.every((target) => target.on === by);
  const whose = own ? name : `${names.get(by)!.who}’s ${name}`;
  return `${capital(done)} (${whose}).`;
}

// A deed that is not part of the turn of the one it is by, or that nobody chose.
function besideSaid(deeds: readonly FightDeed[], turn: Turn, names: Names): string {
  const { by, used } = deeds[0];
  if (!used || unnamed(deeds[0])) return happenedSaid(deeds, names);
  if (by === turn.id) return `${names.get(by)!.subject} also ${usedSaid(deeds, names)}`;
  return `On ${names.get(turn.id)!.who}’s turn, ${names.get(by)!.who} ${usedSaid(deeds, names)}`;
}

// Why a turn was lost. A hold of one's own side is not something "to" an enemy.
function lostSaid(turn: Turn, names: Names): string {
  const { subject, hero } = names.get(turn.id)!;
  const their = hero ? 'their' : 'its';
  const lost = `${subject} lost ${their} turn`;
  if (!turn.lostTo) return `${lost}.`;
  const { by, with: what } = turn.lostTo;
  const holder = names.get(by)!;
  const its = what ? `’s ${what}` : '';
  if (by === turn.id) return what ? `${lost} because of ${their} own ${what}.` : `${lost}.`;
  const own = holder.hero === hero;
  return `${lost} ${own ? 'because of' : 'to'} ${holder.who}${its}.`;
}

// What the one whose turn it is did with it.
function ownSaid(turn: Turn, own: readonly FightDeed[][], names: Names): string {
  const { subject, hero } = names.get(turn.id)!;
  if (turn.kind === 'down') return `${subject} was down at 0 Hit Points.`;
  if (!own.length) return turn.kind === 'other' ? `${subject} moved or waited.` : '';
  const [first, ...then] = own.map((deeds) => usedSaid(deeds, names));
  const they = hero ? 'they' : 'it';
  return [`${subject} ${first}`, ...then.map((said) => `Then ${they} ${said}`)].join(' ');
}

function turnSaid(turn: Turn, names: Names): string[] {
  const deeds = withStrikes(turn.deeds);
  // One who was not standing had no turn of their own to do anything in.
  const acts = turn.kind !== 'down' && turn.kind !== 'dead';
  const isOwn = (deed: FightDeed) =>
    acts && deed.by === turn.id && !deed.outOfTurn && deed.used && !unnamed(deed);
  // Parted first, so that what else happened between two of one's own does not part those.
  const own = grouped(deeds.filter(isOwn));
  const lost = turn.kind === 'lost' ? lostSaid(turn, names) : '';
  const did = ownSaid(turn, own, names);
  const beside = grouped(deeds.filter((deed) => !isOwn(deed))).map((group) =>
    besideSaid(group, turn, names),
  );
  // A death that no hit of this turn tells.
  const killed = turn.deeds.some((deed) => deed.hits.some((hit) => hit.kill && hit.on === turn.id));
  const died = turn.died && !killed ? `${names.get(turn.id)!.subject} died.` : '';
  return [lost, did, ...beside, died].filter(Boolean);
}

/** The rounds of a fight; a round in which nothing is to be told has no lines. */
export function taleOf(fight: ToldFight, names: Names): RoundWords[] {
  return fight.rounds.map((round, i) => ({
    round: i + 1,
    lines: round.turns.flatMap((turn) => turnSaid(turn, names)),
  }));
}
