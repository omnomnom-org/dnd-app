import { describe, expect, it } from 'vitest';
import { aboutFight, memberErrorText, memberIndex } from './party-errors';

describe('errors of a fight', () => {
  it('belong to the fight when they are about the monsters or the challenge', () => {
    for (const field of ['enemies', 'enemies[0].count', 'challenge', 'challenge.shape']) {
      expect(aboutFight(field), field).toBe(true);
    }
    for (const field of ['', 'party', 'party[0].name', 'runs']) {
      expect(aboutFight(field), field).toBe(false);
    }
  });

  it('say which character they are about', () => {
    expect(memberIndex('party[2].name')).toBe(2);
    expect(memberIndex('party')).toBeNull();
    expect(memberIndex('enemies[2]')).toBeNull();
    expect(memberErrorText({ field: 'party[0].level', message: 'Too high.' }, 'Ash')).toBe(
      'Ash: Too high.',
    );
  });

  it('put a refused name into words instead of showing the pattern', () => {
    const text = memberErrorText(
      { field: 'party[1].name', message: 'must match "[\\p{L}]"' },
      'A🗡',
    );
    expect(text).toContain('“A🗡” cannot be used as a name.');
    expect(text).toContain('letters, numbers, spaces');
    expect(text).not.toContain('must match');
  });
});
