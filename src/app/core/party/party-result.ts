// Reads the simulator's answer and turns numbers into sentences. Everything is
// read defensively: unknown fields and codes are ignored, missing ones leave a
// gap on the page and never break it.

import { abilityKeys } from './party-feats';
import { gradeNote } from './party-spells';
import { Story, readStory } from './party-story';
import { ABILITIES, AbilityKey, ScoreChoice } from './party.model';

export interface Note {
  code: string;
  text: string;
}

export interface MemberResult {
  damage: number;
  healing: number;
  prevented: number;
  /** Fraction of fights at whose end the character still stood. */
  standing: number;
  /** Fraction of fights at whose end the character had not died: standing, or down at 0 Hit Points. */
  alive: number;
  maxHp: number | null;
  ac: number | null;
  /** Strength to Charisma, whoever gave them; null unless all six came. */
  scores: number[] | null;
  /** What the simulator chose, grouped by where it came from. */
  filled: { from: string; items: string[] }[];
  /** What the person chose, as it was played; '' where they chose nothing. */
  given: { scores: string; weapon: string };
  notes: Note[];
  /** What is not, or only partly, played for this character, spells and feats apart. */
  notPlayed: string[];
  /** The simulator's sentence on each feat that was named. */
  feats: string[];
  /** Each trait of their species, with the simulator's sentence on it. */
  traits: string[];
  /** The simulator's word on each magic item that was sent. */
  items: ItemReport[];
  /** The weapon attacks, as the items and everything else leave them. */
  attacks: Attack[];
  /** The feats of class levels that nobody named, as the rules took them. */
  byRules: RulesFeat[];
  /** The simulator's sentence on how fully the character is played; '' before it sends one. */
  summary: string;
  spells: SpellReport | null;
}

export interface ItemReport {
  slug: string;
  /** The answer's name of it, which its sentence may begin with. */
  name: string;
  grade: string;
  text: string;
}

export interface Attack {
  weapon: string;
  toHit: number;
  damage: string;
}

export interface RulesFeat {
  level: number;
  name: string;
  raised: AbilityKey[];
}

/** What the simulator says about the character's spells. */
export interface SpellReport {
  whole: string;
  inPart: SpellNote[];
  notPlayed: SpellNote[];
}

export interface SpellNote {
  slug: string;
  note: string;
  /** Always prepared: nobody picked it. */
  always: boolean;
}

export interface Opponent {
  slug: string;
  name: string;
  cr: number | null;
  count: number;
}

export interface Budget {
  low: number;
  moderate: number;
  high: number;
}

/** What the answer says about the fight itself. */
export interface FightFacts {
  xp: number | null;
  budget: Budget | null;
  enemies: Opponent[];
  /** The XP spent against the plain budget, as a difference in percent. */
  reachedPercent: number | null;
  sameAsUnchanged: boolean;
  warnings: string[];
}

export interface PartyResult {
  runs: number;
  wins: number;
  members: MemberResult[];
  fight: FightFacts;
  /** How the fights went; `null` where the simulator does not tell. */
  story: Story | null;
  /** The version of the simulator's rules; `null` where it does not tell. */
  rules: number | null;
}

type Json = Record<string, unknown>;

const obj = (value: unknown): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {};
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

const GEAR_FIELDS = [
  'abilityScores',
  'weaponName',
  'armorName',
  'shield',
  'twoHanded',
  'fightingStyle',
  'spells',
] as const;

function gearText(field: (typeof GEAR_FIELDS)[number], hero: Json): string {
  const value = hero[field];
  switch (field) {
    case 'abilityScores': {
      const scores = Object.entries(obj(value)).filter(([, score]) => num(score) !== null);
      return scores.map(([ability, score]) => `${ability.toUpperCase()} ${score}`).join(', ');
    }
    case 'weaponName':
      return str(value);
    case 'armorName':
      return str(value) || 'no armor';
    case 'shield':
      return value === true ? 'shield' : '';
    case 'twoHanded':
      return value === true ? 'weapon held in both hands' : '';
    case 'fightingStyle':
      return str(value) ? `${str(value).replace(/-/g, ' ')} fighting style` : '';
    case 'spells':
      return arr(value).length ? 'spells' : '';
  }
}

function scoresOf(value: unknown): number[] | null {
  const scores = ABILITIES.map(({ key }) => num(obj(value)[key])).filter((score) => score !== null);
  return scores.length === ABILITIES.length ? scores : null;
}

function filledOf(hero: Json): MemberResult['filled'] {
  const from = obj(hero['from']);
  const groups = new Map<string, string[]>();
  for (const field of GEAR_FIELDS) {
    const source = str(from[field]);
    const text = source && source !== 'user' ? gearText(field, hero) : '';
    if (text) groups.set(source, [...(groups.get(source) ?? []), text]);
  }
  return [...groups].map(([source, items]) => ({ from: source, items }));
}

function givenOf(hero: Json): MemberResult['given'] {
  const from = obj(hero['from']);
  const text = (field: 'abilityScores' | 'weaponName') =>
    from[field] === 'user' ? gearText(field, hero) : '';
  return { scores: text('abilityScores'), weapon: text('weaponName') };
}

// The contract does not fix where `fidelity` stands, so both places are read.
// Its `tier` is not read: the page gives no grade of its own.
const fidelityOf = (member: Json, hero: Json) => obj(hero['fidelity'] ?? member['fidelity']);

/** Entries that have a list of their own. */
const SPOKEN_FOR = new Set(['spell', 'feat', 'item', 'trait']);

// With the simulator's summary above them, the entries are whole sentences.
function notPlayedOf(entries: Json[], summed: boolean): string[] {
  return entries
    .filter(({ of, grade }) => !SPOKEN_FOR.has(str(of)) && grade !== 'full')
    .map((entry) => {
      const [name, text] = [str(entry['name']), str(entry['text'])];
      return summed ? text || name : [name, text].filter(Boolean).join(': ');
    })
    .filter(Boolean);
}

function byRulesOf(hero: Json): RulesFeat[] {
  return arr(hero['feats'])
    .map((entry) => obj(entry))
    .filter((feat) => feat['chosenBy'] === 'standard')
    .map((feat) => ({
      level: num(feat['level']) ?? 0,
      name: str(feat['name']),
      raised: abilityKeys(feat['raised']),
    }))
    .filter((feat) => feat.level && feat.name);
}

function itemsOf(entries: Json[], hero: Json): ItemReport[] {
  const sent = arr(hero['items']).map((item) => obj(item));
  return entries
    .filter((entry) => entry['of'] === 'item')
    .map((entry) => {
      const slug = str(entry['name']);
      const name = str(sent.find((item) => item['item'] === slug)?.['name']);
      return { slug, name, grade: str(entry['grade']), text: str(entry['text']) };
    })
    .filter((item) => item.text);
}

function attacksOf(hero: Json): Attack[] {
  return arr(hero['attacks'])
    .map((entry) => obj(entry))
    .map((attack) => ({
      weapon: str(attack['weapon']),
      toHit: num(attack['toHit']),
      damage: str(attack['damage']),
    }))
    .filter((attack): attack is Attack => !!attack.weapon && attack.toHit !== null);
}

// The entry named `spells` speaks for all of them, the others are one spell each.
function spellsOf(entries: Json[], hero: Json): SpellReport | null {
  const spells = entries.filter((entry) => entry['of'] === 'spell');
  if (!spells.length) return null;
  const single = spells.filter((entry) => entry['name'] !== 'spells' && str(entry['name']));
  // An entry's `from` does not say it; the character's spells in the answer do.
  const always = new Set(arr(hero['spells']).flatMap((block) => arr(obj(block)['alwaysPrepared'])));
  const noted = (list: Json[]) =>
    list.map((entry) => ({
      slug: str(entry['name']),
      note: gradeNote(str(entry['grade']), str(entry['text'])),
      always: always.has(entry['name']),
    }));
  return {
    whole: str(spells.find((entry) => entry['name'] === 'spells')?.['text']),
    inPart: noted(single.filter((entry) => entry['grade'] === 'partial')),
    notPlayed: noted(
      single.filter((entry) => entry['grade'] !== 'full' && entry['grade'] !== 'partial'),
    ),
  };
}

/** Notes may come without a capital or a full stop. */
export function sentence(text: string): string {
  const started = text.charAt(0).toUpperCase() + text.slice(1);
  return !started || /[.!?]$/.test(started) ? started : `${started}.`;
}

// Several scores above 20 bring the same sentence several times; it is said once.
function notesOf(hero: Json): Note[] {
  const notes = arr(hero['notes'])
    .map(obj)
    .map((note) => ({ code: str(note['code']), text: sentence(str(note['text'])) }))
    .filter((note) => note.text);
  return notes.filter((note, i) => notes.findIndex((other) => other.text === note.text) === i);
}

function memberOf(value: unknown): MemberResult {
  const member = obj(value);
  const hero = obj(member['hero']);
  const fidelity = fidelityOf(member, hero);
  const entries = arr(fidelity['entries']).map(obj);
  const summary = str(fidelity['text']);
  return {
    damage: num(member['avgDamageDealt']) ?? 0,
    healing: num(member['avgHealingDone']) ?? 0,
    prevented: num(member['avgActionsDenied']) ?? 0,
    standing: num(member['standingRate']) ?? 0,
    alive: num(member['survivalRate']) ?? 0,
    maxHp: num(hero['maxHp']),
    ac: num(hero['ac']),
    scores: scoresOf(hero['abilityScores']),
    filled: filledOf(hero),
    given: givenOf(hero),
    notes: notesOf(hero),
    notPlayed: notPlayedOf(entries, !!summary),
    feats: entries
      .filter((entry) => entry['of'] === 'feat')
      .map((entry) => str(entry['text']))
      .filter(Boolean),
    traits: entries
      .filter((entry) => entry['of'] === 'trait')
      .map((entry) => [str(entry['name']), str(entry['text'])].filter(Boolean).join(': ')),
    items: itemsOf(entries, hero),
    attacks: attacksOf(hero),
    byRules: byRulesOf(hero),
    summary,
    spells: spellsOf(entries, hero),
  };
}

function fightOf(answer: Json): FightFacts {
  const difficulty = obj(answer['difficulty']);
  const challenge = obj(answer['challenge']);
  const budget = obj(difficulty['budget']);
  const low = num(budget['low']);
  const moderate = num(budget['moderate']);
  const high = num(budget['high']);
  return {
    xp: num(difficulty['xp']) ?? num(challenge['xp']),
    budget: low !== null && moderate !== null && high !== null ? { low, moderate, high } : null,
    enemies: arr(challenge['enemies'])
      .map(obj)
      .map((enemy) => ({
        slug: str(enemy['monsterSlug']),
        name: str(enemy['name']) || str(enemy['monsterSlug']),
        cr: num(enemy['cr']),
        count: num(enemy['count']) ?? 1,
      }))
      .filter((enemy) => enemy.slug),
    reachedPercent: num(challenge['reachedPercent']),
    sameAsUnchanged: challenge['sameAsUnchanged'] === true,
    warnings: arr(difficulty['warnings'])
      .map((warning) => str(obj(warning)['text']))
      .filter(Boolean),
  };
}

/** `null` when the body is not an answer this page can count. */
export function readAnswer(body: unknown): PartyResult | null {
  const answer = obj(body);
  const runs = num(answer['runs']);
  const point = num(obj(answer['winRate'])['point']);
  const members = arr(answer['members']).filter((member) => obj(member)['side'] !== 'enemy');
  if (runs === null || runs <= 0 || point === null || members.length === 0) return null;
  const wins = Math.round(point * runs);
  return {
    runs,
    wins,
    members: members.map(memberOf),
    fight: fightOf(answer),
    story: readStory(answer['story'], runs, wins),
    rules: num(obj(answer['engine'])['rulesVersion']),
  };
}

// ---- Words ---------------------------------------------------------------

/** 95 % Wilson score interval of `wins` out of `runs`, as fractions. */
export function wilson(wins: number, runs: number): { lo: number; hi: number } {
  const z = 1.96;
  const p = wins / runs;
  const scale = 1 + (z * z) / runs;
  const centre = (p + (z * z) / (2 * runs)) / scale;
  const half = (z / scale) * Math.sqrt((p * (1 - p)) / runs + (z * z) / (4 * runs * runs));
  return { lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

/** A whole percentage that says 0 or 100 only when it is exactly so. */
export function percentOf(fraction: number): number {
  if (fraction <= 0) return 0;
  if (fraction >= 1) return 100;
  return Math.min(99, Math.max(1, Math.round(fraction * 100)));
}

/** The share of the fights as it is said: in words where rounding would make it none or all. */
export function shareSaid(fights: number, runs: number): string {
  const rounded = Math.round((100 * fights) / runs);
  if (fights > 0 && rounded === 0) return 'less than 1%';
  if (fights < runs && rounded === 100) return 'more than 99%';
  return `${percentOf(fights / runs)}%`;
}

export interface Chance {
  headline: string;
  sentence: string;
  /** For the range bar, in percent. */
  point: number;
  lo: number;
  hi: number;
}

// The headline is what was counted. That a number of fights cannot prove 0 % or 100 % stands in the sentence.
export function chanceOf(wins: number, runs: number): Chance {
  const { lo, hi } = wilson(wins, runs);
  if (wins >= runs) {
    const least = Math.floor(lo * 100);
    return {
      headline: '100%',
      sentence: `The party won all ${runs} fights. With this many fights the true number is most likely above ${least}%.`,
      point: 100,
      lo: least,
      hi: 100,
    };
  }
  if (wins <= 0) {
    const most = Math.ceil(hi * 100);
    return {
      headline: '0%',
      sentence: `The party won none of the ${runs} fights. With this many fights the true number is most likely below ${most}%.`,
      point: 0,
      lo: 0,
      hi: most,
    };
  }
  const point = percentOf(wins / runs);
  const low = Math.round(lo * 100);
  const high = Math.round(hi * 100);
  return {
    headline: shareSaid(wins, runs),
    sentence: `of ${runs} fights won. With this many fights the true number lies most likely between ${low}% and ${high}%.`,
    point,
    lo: low,
    hi: high,
  };
}

export function memberLine(member: MemberResult): string {
  const did = [`${Math.round(member.damage)} damage`];
  if (Math.round(member.healing) > 0) did.push(`${Math.round(member.healing)} healed`);
  const prevented = member.prevented.toFixed(1);
  if (Number(prevented) > 0) did.push(`${prevented} enemy turns prevented`);
  const [standing, killed] = [percentOf(member.standing), percentOf(1 - member.alive)];
  return `${did.join(', ')}. Still standing in ${standing}% of fights, killed in ${killed}%.`;
}

/** "Attacks: Longbow +13, 1d8+7; Shortsword +11, 1d6+7." */
export function attacksLine(attacks: readonly Attack[]): string {
  const each = attacks.map(({ weapon, toHit, damage }) => {
    const bonus = toHit < 0 ? String(toHit) : `+${toHit}`;
    return [`${weapon} ${bonus}`, damage].filter(Boolean).join(', ');
  });
  return each.length ? `Attacks: ${each.join('; ')}.` : '';
}

const SOURCES: Record<string, string> = {
  role: 'By role',
  standard: 'Class standard',
};

// How the scores that came back are introduced: only those of the sheet are unchanged.
function givenIntro({ way, order }: Choice): string {
  if (way === 'rolled') return 'Your own numbers, with what the rules add';
  if (way !== 'array') return 'As you gave them';
  const whose = order
    ? 'Your order of the standard array'
    : 'The standard array in the role’s order';
  return `${whose}, with what the rules add`;
}

type Choice = Pick<ScoreChoice, 'way' | 'order'>;

export function givenLines({ scores, weapon }: MemberResult['given'], choice: Choice): string[] {
  return [
    scores ? `${givenIntro(choice)}: ${scores}.` : '',
    weapon ? `Your choice of weapon: ${weapon}.` : '',
  ].filter(Boolean);
}

export function filledLine(group: MemberResult['filled'][number]): string {
  return `${SOURCES[group.from] ?? 'Filled in'}: ${group.items.join(', ')}.`;
}

// For an answer without `challenge.reachedPercent`; rounds as the contract does,
// half away from zero.
export function reachedPercent(xp: number, budget: number): number {
  const percent = ((xp - budget) * 100) / budget;
  return Math.sign(percent) * Math.round(Math.abs(percent)) || 0;
}
