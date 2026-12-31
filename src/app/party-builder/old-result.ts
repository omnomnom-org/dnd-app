import { sameHero } from '../core/party/party-draft';
import { FightSettings, Hero, crText, fightOf, DIFFICULTIES } from '../core/party/party.model';
import { uncounted } from './bar-text';
import { counted } from './encounter-words';
import { Change } from './party-editing';

/** The form as it was when a result was asked for. */
export interface Asked {
  heroes: readonly Hero[];
  fight: FightSettings;
}

/** What was asked of the simulator, with the steps that "Undo" held then. */
export interface AskedAt extends Asked {
  changes: readonly Change[];
  /** Differs between two of them where the steps started anew in between. */
  rereads: number;
}

/** What was changed between two fights, to say it: a list, or one sentence where there is none. */
export interface Between {
  changes: readonly string[];
  otherwise: string;
}

export const called = (hero: Hero) => hero.name.trim() || 'A character';

/** A change of one character, said with their name where its own words leave it out. */
export const namedChange = ({ text, whose }: Change) => (whose ? `${whose}: ${text}` : text);

/** "Wren", "Wren and Odile", "Wren, Odile and Mira". */
export const listed = (words: readonly string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/**
 * The newest of the changes after `then`, said; none where the steps no longer tell them,
 * because one that was made before it has been undone or dropped, or because another tab's
 * party came in between: what that changed is in no step.
 */
export function changedSince(
  then: AskedAt,
  now: AskedAt,
  most: number,
  rest = (more: number) => `and ${more} more`,
): string[] {
  const mark = then.changes.at(-1);
  const from = mark ? now.changes.indexOf(mark) + 1 : 0;
  if (then.rereads !== now.rereads || (mark && !from)) return [];
  const since = now.changes.slice(from);
  // A count of the party that was so then would read as the count now.
  const said = since.slice(-most).map((change) => uncounted(namedChange(change)));
  // What is left out is counted: a list that just stops would read as all that was done.
  return since.length > most ? [...said, rest(since.length - most)] : said;
}

/** What to say was changed since a fight, where its result is called old. */
export function changesNote(then: AskedAt, now: AskedAt): string {
  const said = changedSince(then, now, 3, (more) => `And ${more} more.`);
  return said.join(' ') || `You changed ${changedWhat(then, now)}.`;
}

export function betweenFights(then: AskedAt, now: AskedAt): Between {
  const changes = changedSince(then, now, 5);
  const what = changedWhat(then, now);
  const otherwise = what
    ? `The fight before was played before you changed ${what}.`
    : 'You changed nothing in between.';
  return { changes, otherwise };
}

/** Whom or what the form has changed since `then`; '' while it has not. */
function changedWhat(then: Asked, now: Asked): string {
  const samePlaces =
    then.heroes.length === now.heroes.length &&
    then.heroes.every((hero, i) => now.heroes[i].id === hero.id);
  const sameFight = JSON.stringify(fightOf(then.fight)) === JSON.stringify(fightOf(now.fight));
  const changed = samePlaces ? now.heroes.filter((hero, i) => !sameHero(hero, then.heroes[i])) : [];
  if (samePlaces && sameFight && !changed.length) return '';
  return samePlaces && sameFight ? listed(changed.map(called)) : 'the party or the encounter';
}

/** What to say of a result the form has moved on from; '' while it still stands. */
export function oldSentence(then: Asked, now: Asked): string {
  const what = changedWhat(then, now);
  return what ? `This fight was played before you changed ${what}.` : '';
}

// With more kinds than this their names would make the bar half as high as a phone.
const MAX_NAMED = 3;

function against(settings: FightSettings): string {
  const fight = fightOf(settings);
  if (fight.kind === 'monsters') {
    if (fight.picks.length > MAX_NAMED) {
      return counted(
        fight.picks.reduce((sum, pick) => sum + pick.count, 0),
        'monster',
      );
    }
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
