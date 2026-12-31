// Sentences of the bar and of "Undo". Pure.

import { PartyResult, chanceOf } from '../core/party/party-result';
import { MAX_PARTY } from '../core/party/party.model';

export const wonText = ({ wins, runs }: Pick<PartyResult, 'wins' | 'runs'>): string =>
  `${chanceOf(wins, runs).headline} of ${runs} fights won.`;

// The count that follows "… is added.", which is not so any more once that is undone.
const COUNT = new RegExp(`(?<=\\.) \\d of ${MAX_PARTY}\\.$`);

/** What "Undo" says it took back. */
export function undoneText(change: string): string {
  const said = change.replace(COUNT, '');
  // A sentence with a colon of its own gets none before it.
  return said.includes(':') ? `Undone. ${said}` : `Undone: ${said}`;
}
