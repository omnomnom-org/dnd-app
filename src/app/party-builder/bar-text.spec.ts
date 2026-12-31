import { describe, expect, it } from 'vitest';
import { PartyResult } from '../core/party/party-result';
import { endText, undoneText } from './bar-text';

describe('the sentences of the bar', () => {
  const won = { wins: 315, runs: 500 } as PartyResult;
  const failure = { message: 'No answer.', kind: 'unreachable' as const, errors: [] };

  it.each([
    ['how often the party won', { result: won, failure: null }, '63% of 500 fights won.'],
    ['why a fight failed', { result: null, failure }, 'No answer.'],
    [
      'both of a fight that stopped early',
      { result: won, failure },
      'No answer. 63% of 500 fights won.',
    ],
    ['nothing of one that was stopped before any', { result: null, failure: null }, ''],
  ])('says %s', (_, state, said) => {
    expect(endText(state)).toBe(said);
  });

  it.each([
    ['Fighter 1 is added. 2 of 6.', 'Undone: Fighter 1 is added.'],
    ['2 copies of Wren added. 4 of 6.', 'Undone: 2 copies of Wren added.'],
    ['Wren is now number 2 of 6.', 'Undone: Wren is now number 2 of 6.'],
    ['The party is cleared.', 'Undone: The party is cleared.'],
    ['Wren: The weapon is the role’s again.', 'Undone. Wren: The weapon is the role’s again.'],
  ])('takes back "%s"', (change, said) => {
    expect(undoneText(change)).toBe(said);
  });
});
