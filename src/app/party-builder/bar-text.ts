// Sentences of the bar and of "Undo". Pure.

import { chanceOf } from '../core/party/party-result';
import { MAX_PARTY } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';

/** How a fight ended: why it failed, if it did, and what was won, as far as it was played. */
export function endText({ result, failure }: Pick<PlayState, 'result' | 'failure'>): string {
  const won =
    result && `${chanceOf(result.wins, result.runs).headline} of ${result.runs} fights won.`;
  return [failure?.message, won].filter(Boolean).join(' ');
}

// The count that follows "… is added.", which is not so any more once that is undone.
const COUNT = new RegExp(`(?<=\\.) \\d of ${MAX_PARTY}\\.$`);

/** What "Undo" says it took back. */
export function undoneText(change: string): string {
  const said = change.replace(COUNT, '');
  // A sentence with a colon of its own gets none before it.
  return said.includes(':') ? `Undone. ${said}` : `Undone: ${said}`;
}
