// Sentences of the bar and of "Undo". Pure.

import { titleCase } from '../core/game-data/game-format';
import { chanceOf } from '../core/party/party-result';
import { MAX_PARTY } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';

// The count that follows "… is added.", which is not so any more once that is undone.
const COUNT = new RegExp(`(?<=\\.) \\d of ${MAX_PARTY}\\.$`);

export const uncounted = (change: string) => change.replace(COUNT, '');

/**
 * How a fight ended: why it failed, if it did, what was won, as far as it was played, and
 * what "Undo" would take back. `old` is the sentence that says the result is from before a
 * change, or ''.
 */
export function endText(
  { result, failure }: Pick<PlayState, 'result' | 'failure'>,
  old: string,
  lastChange: string,
): string {
  const chance = result && chanceOf(result.wins, result.runs);
  const since = old && ', before your changes';
  const won = chance && `${titleCase(chance.headline)} of ${result.runs} fights won${since}.`;
  // One colon: the sentence's own becomes a comma.
  const last = lastChange && `Last change: ${uncounted(lastChange).replaceAll(': ', ', ')}`;
  return [failure?.message, won, last].filter(Boolean).join(' ');
}

/** What "Undo" says it took back. */
export function undoneText(change: string): string {
  const said = uncounted(change);
  // A sentence with a colon of its own gets none before it.
  return said.includes(':') ? `Undone. ${said}` : `Undone: ${said}`;
}
