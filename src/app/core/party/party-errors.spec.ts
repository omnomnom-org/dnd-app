import { describe, expect, it } from 'vitest';
import {
  aboutFight,
  fieldErrorText,
  memberErrorText,
  memberIndex,
  memberPath,
  spellAt,
} from './party-errors';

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
    const arcanum = { prepared: [], mysticArcanum: ['eyebite', 'weird'] };
    expect(spellAt('party[0].spells[0].mysticArcanum[1]', arcanum)).toBe('weird');
    expect(spellAt('party[0].spells[0].mysticArcanum', arcanum)).toBeNull();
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

  it('say the path inside the character', () => {
    expect(memberPath('party[2].name')).toBe('name');
    expect(memberPath('party[0].genome.weaponName')).toBe('weaponName');
    expect(memberPath('party[0].spells[0].prepared[1]')).toBe('spells[0].prepared[1]');
    expect(memberPath('party[0]')).toBe('');
    expect(memberPath('')).toBe('');
  });

  it('name who and which part in a list of the whole party', () => {
    const level = { field: 'party[0].level', message: 'Too high.' };
    expect(memberErrorText(level, 'Ash', null, 'name, class, level and role')).toBe(
      'Ash, name, class, level and role: Too high.',
    );
    expect(memberErrorText(level, '', null, 'weapon')).toBe('No name, weapon: Too high.');
    const spell = { field: 'party[0].spells[0].prepared[0]', message: 'Named twice.' };
    expect(memberErrorText(spell, 'Ash', 'Shield', 'spells')).toBe(
      'Ash, spells, Shield: Named twice.',
    );
    const name = { field: 'party[0].name', message: 'must match "x"' };
    expect(memberErrorText(name, 'A🗡', null, 'name')).toMatch(/^A🗡, name: “A🗡” cannot be used/);
  });

  it('name nobody at the field itself', () => {
    const field = 'party[0].spells[0].prepared[0]';
    expect(fieldErrorText({ field: 'party[0].level', message: 'Too high.' }, 'Ash')).toBe(
      'Too high.',
    );
    expect(fieldErrorText({ field, message: 'Named twice.' }, 'Ash', 'Shield')).toBe(
      'Shield: Named twice.',
    );
    expect(fieldErrorText({ field: 'party[0].name', message: 'x' }, 'A🗡')).toMatch(/^“A🗡” cannot/);
  });
});
