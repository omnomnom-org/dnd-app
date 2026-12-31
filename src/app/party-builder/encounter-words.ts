// The encounter and the party in the words of the Encounter Builder.

import {
  DIFFICULTIES,
  Fight,
  FightSettings,
  Hero,
  Shape,
  crText,
  fightOf,
} from '../core/party/party.model';
import { LastFight } from './party-play';

export const SHAPE_WORDS: Record<Shape, string> = {
  single: 'one big monster',
  pack: 'a few alike',
  swarm: 'a swarm',
  mixed: 'mixed group',
};

export const counted = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);

/** What a change of the fight was: of a picked monster it says its name. */
export function changedText(before: FightSettings, after: FightSettings): string {
  const counts = new Map(before.picks.map((pick) => [pick.slug, pick.count]));
  const gone = before.picks.find((was) => !after.picks.some((pick) => pick.slug === was.slug));
  if (gone) return `${gone.name} is removed.`;
  const other = after.picks.find((pick) => counts.get(pick.slug) !== pick.count);
  if (!other) return 'The encounter is changed.';
  return counts.has(other.slug) ? `${other.count} × ${other.name}.` : `${other.name} is added.`;
}

/** "450 XP", with the number as the monster list writes it. */
export const xpText = (xp: number) => `${xp.toLocaleString('en-US')} XP`;

export function levelText(heroes: readonly Pick<Hero, 'level'>[]): string {
  const levels = heroes.map((hero) => hero.level);
  const low = Math.min(...levels);
  const high = Math.max(...levels);
  return low === high ? `level ${low}` : `levels ${low} to ${high}`;
}

/** "CR 5" or "Moderate +25%": how big a fight is that nobody is named for. */
export function sizeText(fight: Exclude<Fight, { kind: 'monsters' }>): string {
  if (fight.kind === 'cr') return `CR ${crText(fight.cr)}`;
  const { label } = DIFFICULTIES.find((d) => d.value === fight.difficulty)!;
  const sign = fight.percent > 0 ? '+' : '−';
  return fight.percent ? `${label} ${sign}${Math.abs(fight.percent)}%` : label;
}

/** "Moderate +25%, a swarm" or "CR 5, one big monster": what was chosen, where nothing is picked. */
export function choiceText(settings: FightSettings): string {
  const fight = fightOf(settings);
  return fight.kind === 'monsters' ? '' : `${sizeText(fight)}, ${SHAPE_WORDS[fight.shape]}`;
}

// What the last fight was sized by: how many the party was, at which levels, and the encounter.
const sizedBy = (heroes: readonly Pick<Hero, 'level'>[], fight: FightSettings) =>
  JSON.stringify([heroes.map((hero) => hero.level).sort((a, b) => a - b), fightOf(fight)]);

/** Who the last fight set against this party; '' once it was sized by something else. */
export function lastTimeText(
  last: LastFight | null,
  heroes: readonly Hero[],
  fight: FightSettings,
): string {
  if (!last || sizedBy(last.asked.heroes, last.asked.fight) !== sizedBy(heroes, fight)) return '';
  return last.enemies.map((e) => `${e.count} × ${e.name} (CR ${crText(e.cr)})`).join(', ');
}
