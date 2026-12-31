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
    expect(endText(state, '', '')).toBe(said);
  });

  const old = 'This fight was played before you changed Wren.';
  it.each([
    ['Wizard 1 is added. 4 of 6.', 'Last change: Wizard 1 is added.'],
    ['Wren: The weapon is the role’s again.', 'Last change: Wren, The weapon is the role’s again.'],
  ])('names what "Undo" would take back after a fight: %s', (change, said) => {
    const state = { result: won, failure: null };
    expect(endText(state, '', change)).toBe(`63% of 500 fights won. ${said}`);
  });

  it('says that a result is from before a change, with a capital where it starts', () => {
    const state = { result: { wins: 499, runs: 500 } as PartyResult, failure: null };
    expect(endText(state, old, '')).toBe('More than 99% of 500 fights won, before your changes.');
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
