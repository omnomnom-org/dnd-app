import { describe, expect, it } from 'vitest';
import { aboutFight, memberErrorText, memberIndex, spellAt } from './party-errors';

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

  it('find the refused spell by its place in the list that was sent', () => {
    const picks = { cantrips: ['light'], prepared: ['shield', 'fireball'] };
    expect(spellAt('party[1].spells[0].prepared[1]', picks)).toBe('fireball');
    expect(spellAt('party[0].spells[0].cantrips[0]', picks)).toBe('light');
    expect(spellAt('party[0].spells[0].prepared[7]', picks)).toBeNull();
    expect(spellAt('party[0].spells[0].magicalDiscoveries[0]', picks)).toBeNull();
    expect(spellAt('party[0].spells[0].prepared', picks)).toBeNull();
    expect(spellAt('party[0].spells[0].prepared[0]', undefined)).toBeNull();
  });

  it('name the spell unless the message already does', () => {
    const field = 'party[0].spells[0].prepared[0]';
    expect(memberErrorText({ field, message: 'Named twice.' }, 'Ash', 'Shield')).toBe(
      'Ash, Shield: Named twice.',
    );
    expect(memberErrorText({ field, message: 'Shield is named twice.' }, 'Ash', 'Shield')).toBe(
      'Ash: Shield is named twice.',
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
