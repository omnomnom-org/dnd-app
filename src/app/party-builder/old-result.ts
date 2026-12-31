import { sameHero } from '../core/party/party-draft';
import { FightSettings, Hero, crText, fightOf, DIFFICULTIES } from '../core/party/party.model';
import { Change } from './party-editing';

/** The form as it was when a result was asked for. */
export interface Asked {
  heroes: readonly Hero[];
  fight: FightSettings;
}

export const called = (hero: Hero) => hero.name.trim() || 'A character';

/** A change of one character, said with their name where its own words leave it out. */
export function namedChange({ text, heroId }: Change, heroes: readonly Hero[]): string {
  const name = heroes.find((hero) => hero.id === heroId)?.name.trim();
  return name && !text.includes(name) ? `${name}: ${text}` : text;
}

/** "Wren", "Wren and Odile", "Wren, Odile and Mira". */
export const listed = (words: readonly string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** What to say of a result the form has moved on from; '' while it still stands. */
export function oldSentence(then: Asked, now: Asked): string {
  const samePlaces =
    then.heroes.length === now.heroes.length &&
    then.heroes.every((hero, i) => now.heroes[i].id === hero.id);
  const sameFight = JSON.stringify(fightOf(then.fight)) === JSON.stringify(fightOf(now.fight));
  const changed = samePlaces ? now.heroes.filter((hero, i) => !sameHero(hero, then.heroes[i])) : [];
  if (samePlaces && sameFight && !changed.length) return '';
  const what = samePlaces && sameFight ? listed(changed.map(called)) : 'the party or the fight';
  return `This fight was played before you changed ${what}.`;
}

function against(settings: FightSettings): string {
  const fight = fightOf(settings);
  if (fight.kind === 'monsters') {
    const picks = fight.picks.map((pick) => `${pick.count} × ${pick.name}`);
    return picks.length ? listed(picks) : 'no monsters yet';
  }
  if (fight.kind === 'cr') return `Challenge Rating ${crText(fight.cr)}`;
  const { percent } = fight;
  const difficulty = DIFFICULTIES.find((d) => d.value === fight.difficulty)!.label.toLowerCase();
  if (!percent) return `a ${difficulty} fight`;
  return `a ${difficulty} fight, ${Math.abs(percent)}% ${percent > 0 ? 'harder' : 'easier'}`;
}

/** "6 characters against a moderate fight." */
export function readyText(heroes: readonly Hero[], fight: FightSettings): string {
  if (!heroes.length) return 'Add a character first.';
  const characters = heroes.length === 1 ? '1 character' : `${heroes.length} characters`;
  return `${characters} against ${against(fight)}.`;
}
