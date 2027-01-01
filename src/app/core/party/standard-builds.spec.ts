// @vitest-environment node

import { describe, expect, it } from 'vitest';
import recordedFile from './standard-builds.json';
import { CLASSES, classOf } from './party.model';

// standard-builds.json is the simulator's record of the characters it builds, copied
// byte for byte: `scripts/sync-standard-builds.sh` takes a new copy, and with
// `--check` says whether this one is old. standard-builds.commit is where it is from.

interface Build {
  abilityAssignment: number[];
  weaponName: string;
  twoHanded: boolean;
  shield: boolean;
}

interface Recorded {
  /** The role of this class in the party the simulator plays as its own. */
  referenceRole: string;
  roles: Record<string, Build>;
}

const recorded: Record<string, Recorded> = recordedFile.classes;

// Where the page rightly says something else than the file. The last test keeps
// the reasons true.

// Both of the sorcerer's roles give the same build, so the page may offer burst
// first although the simulator's own party has its sorcerer as a controller.
const FIRST_ROLE: Partial<Record<string, string>> = { sorcerer: 'burst' };
// A rogue's sustained damage is the bow, which takes both hands. The page's
// `bothHands` only keeps a magic shield and the second weapon of an
// 'unless-shield' class away: a rogue is refused every shield, and always
// carries the second.
const ONE_HANDED: Partial<Record<string, readonly string[]>> = { rogue: ['sustained-dps'] };

describe('the standard characters, as the simulator records them', () => {
  it('has the same classes', () => {
    expect(CLASSES.map(({ slug }) => slug).sort()).toEqual(Object.keys(recorded).sort());
  });

  it.each(CLASSES)('has the same $slug', (cls) => {
    const { referenceRole, roles } = recorded[cls.slug];
    const names = Object.keys(roles);
    const rolesWith = (has: 'twoHanded' | 'shield') => names.filter((role) => roles[role][has]);

    expect([...cls.roles].sort(), 'roles').toEqual([...names].sort());
    expect(cls.roles[0], 'first role').toBe(FIRST_ROLE[cls.slug] ?? referenceRole);
    expect(cls.orders, 'orders of the scores').toEqual(
      Object.fromEntries(names.map((role) => [role, roles[role].abilityAssignment])),
    );
    expect([...(cls.bothHands ?? [])].sort(), 'bothHands').toEqual(
      rolesWith('twoHanded')
        .filter((role) => !ONE_HANDED[cls.slug]?.includes(role))
        .sort(),
    );
    // The page names a shield only where it costs the second weapon.
    if (cls.ownShield || cls.second === 'unless-shield') {
      expect([...(cls.ownShield ?? [])].sort(), 'ownShield').toEqual(rolesWith('shield').sort());
    }
    if (cls.weapons) {
      expect(cls.weapons, 'weapons').toEqual(
        expect.arrayContaining(names.map((role) => roles[role].weaponName)),
      );
    }
  });

  it('still needs its exceptions', () => {
    const { referenceRole, roles } = recorded['sorcerer'];
    expect(referenceRole).not.toBe(FIRST_ROLE['sorcerer']);
    expect(roles['burst']).toEqual(roles['controller']);
    expect(recorded['rogue'].roles['sustained-dps'].twoHanded).toBe(true);
    expect(classOf('rogue').second).toBe('always');
  });
});
