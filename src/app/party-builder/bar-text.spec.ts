import { describe, expect, it } from 'vitest';
import { undoneText, wonText } from './bar-text';

describe('the sentences of the bar', () => {
  it('says how often the party won', () => {
    expect(wonText({ wins: 315, runs: 500 })).toBe('63% of 500 fights won.');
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
