import { describe, expect, it } from 'vitest';
import { ITEM_HEROES } from '../../../dev/party-items.fixture';
import {
  MemberResult,
  attacksLine,
  chanceOf,
  filledLine,
  memberLine,
  percentOf,
  reachedPercent,
  readAnswer,
  wilson,
} from './party-result';

const member: MemberResult = {
  damage: 40.6,
  healing: 0,
  prevented: 0,
  standing: 0.7,
  alive: 0.81,
  maxHp: null,
  ac: null,
  scores: null,
  filled: [],
  given: { scores: '', weapon: '' },
  notes: [],
  notPlayed: [],
  feats: [],
  traits: [],
  items: [],
  attacks: [],
  byRules: [],
  summary: '',
  spells: null,
};

describe('the traits of a species', () => {
  it('are each said with the simulator’s sentence, and not among what is not played', () => {
    const entries = [
      { of: 'trait', name: 'Fleet of Foot', grade: 'partial', text: 'Their Speed is played.' },
    ];
    const members = [{ hero: { fidelity: { entries } } }];
    const [member] = readAnswer({ runs: 1, winRate: { point: 1 }, members })!.members;
    expect(member.traits).toEqual(['Fleet of Foot: Their Speed is played.']);
    expect(member.notPlayed).toEqual([]);
  });
});

describe('chanceOf', () => {
  it('gives the share with its 95 % range', () => {
    const chance = chanceOf(390, 500);
    expect(chance.headline).toBe('78%');
    expect(chance.sentence).toBe(
      'of 500 fights won. With this many fights the true number lies most likely between 74% and 81%.',
    );
    expect([chance.lo, chance.point, chance.hi]).toEqual([74, 78, 81]);
  });

  it('says 100% when every fight was won, and below it what that shows', () => {
    const chance = chanceOf(500, 500);
    expect(chance.headline).toBe('100%');
    expect(chance.sentence).toBe(
      'The party won all 500 fights. With this many fights the true number is most likely above 99%.',
    );
    expect([chance.lo, chance.point, chance.hi]).toEqual([99, 100, 100]);
    expect(chanceOf(50, 50).sentence).toContain('above 92%.');
  });

  it('says 0% when every fight was lost, and below it what that shows', () => {
    const chance = chanceOf(0, 500);
    expect(chance.headline).toBe('0%');
    expect(chance.sentence).toBe(
      'The party won none of the 500 fights. With this many fights the true number is most likely below 1%.',
    );
    expect([chance.lo, chance.point, chance.hi]).toEqual([0, 0, 1]);
    expect(chanceOf(0, 50).sentence).toContain('below 8%.');
  });

  it('does not round one lost or one won fight away', () => {
    expect(chanceOf(1, 500).headline).toBe('less than 1%');
    expect(chanceOf(2, 500).headline).toBe('less than 1%');
    expect(chanceOf(3, 500).headline).toBe('1%');
  });

  it('says "more than 99%" where 99% would be less than what was counted', () => {
    expect(chanceOf(499, 500).headline).toBe('more than 99%');
    expect(chanceOf(498, 500).headline).toBe('more than 99%');
    expect(chanceOf(497, 500).headline).toBe('99%');
  });

  it('keeps the range inside 0 and 1', () => {
    expect(wilson(0, 10).lo).toBe(0);
    expect(wilson(10, 10).hi).toBe(1);
    expect(percentOf(1.2)).toBe(100);
  });
});

describe('memberLine', () => {
  it('names damage and how often the character stands and is killed', () => {
    expect(memberLine(member)).toBe('41 damage. Still standing in 70% of fights, killed in 19%.');
  });

  it('calls nobody standing in a fight that was never won, though not everybody was killed', () => {
    expect(memberLine({ ...member, damage: 6, standing: 0, alive: 0.54 })).toBe(
      '6 damage. Still standing in 0% of fights, killed in 46%.',
    );
  });

  it('names healing and prevented turns only above zero', () => {
    expect(memberLine({ ...member, healing: 19.2, prevented: 1.44 })).toBe(
      '41 damage, 19 healed, 1.4 enemy turns prevented. Still standing in 70% of fights, killed in 19%.',
    );
    expect(memberLine({ ...member, healing: 0.2, prevented: 0.04 })).not.toMatch(/healed|turns/);
  });
});

describe('readAnswer', () => {
  const answer = {
    runs: 50,
    winRate: { point: 0.78, lo: 0.6, hi: 0.9 },
    somethingNew: { nested: true },
    members: [
      {
        side: 'party',
        avgDamageDealt: 41,
        standingRate: 0.7,
        survivalRate: 0.8,
        hero: {
          maxHp: 52,
          ac: 18,
          weaponName: 'Longsword',
          armorName: null,
          shield: true,
          twoHanded: false,
          fightingStyle: 'great-weapon',
          abilityScores: { str: 16, dex: 12 },
          from: {
            weaponName: 'role',
            armorName: 'standard',
            shield: 'user',
            twoHanded: 'standard',
            fightingStyle: 'role',
            abilityScores: 'something-later',
          },
          notes: [{ code: 'a-code-of-tomorrow', text: 'Said by the simulator.' }, { code: 'x' }],
          fidelity: {
            entries: [
              { name: 'Spellcasting', grade: 'not-played', text: 'No slots.' },
              { name: 'Rage', grade: 'full', text: '' },
            ],
          },
        },
      },
      { side: 'enemy', avgDamageDealt: 99 },
    ],
  };

  it('reads the six scores as numbers, Strength first, and none where one is missing', () => {
    const abilityScores = { cha: 10, str: 16, dex: 12, con: 15, int: 8, wis: 13 };
    const read = (hero: object) => readAnswer({ ...answer, members: [{ hero }] })!.members[0];
    expect(read({ abilityScores }).scores).toEqual([16, 12, 15, 8, 13, 10]);
    expect(readAnswer(answer)!.members[0].scores).toBeNull();
    expect(read({}).scores).toBeNull();
  });

  it('reads the version of the simulator’s rules, and none where it is not told', () => {
    expect(readAnswer({ ...answer, engine: { rulesVersion: 7 } })!.rules).toBe(7);
    expect(readAnswer(answer)!.rules).toBeNull();
    expect(readAnswer({ ...answer, engine: { rulesVersion: '7' } })!.rules).toBeNull();
  });

  it('counts wins and leaves the monsters out of the members', () => {
    const result = readAnswer(answer)!;
    expect(result.wins).toBe(39);
    expect(result.members).toHaveLength(1);
    expect(result.members[0].damage).toBe(41);
  });

  it('keeps what the simulator filled in apart by source, without the own values', () => {
    const [hero] = readAnswer(answer)!.members;
    expect(hero.filled.map(filledLine)).toEqual([
      'Filled in: STR 16, DEX 12.',
      'By role: Longsword, great weapon fighting style.',
      'Class standard: no armor.',
    ]);
  });

  it('keeps unknown note codes and what is not played', () => {
    const [hero] = readAnswer(answer)!.members;
    expect(hero.notes).toEqual([{ code: 'a-code-of-tomorrow', text: 'Said by the simulator.' }]);
    expect(hero.notPlayed).toEqual(['Spellcasting: No slots.']);
  });

  it('keeps the spells apart from the rest that is not played', () => {
    const spell = (name: string, grade: string, text: string) => ({
      of: 'spell',
      name,
      grade,
      text,
    });
    const entries = [
      spell('spells', 'partial', '2 of these 3 are played.'),
      spell('fire-bolt', 'full', 'Played by its rules.'),
      spell('light', 'not-played', 'The simulator does not play this spell yet.'),
      spell('shield', 'partial', 'Only from a level 1 slot.'),
      spell('aid', 'no-effect', 'It changes nothing in a fight.'),
      spell('wish', 'a-grade-of-tomorrow', 'Who knows.'),
    ];
    const spells = [{ alwaysPrepared: ['aid'] }];
    const members = [{ hero: { spells }, fidelity: { entries } }];
    const hero = readAnswer({ ...answer, members })!.members[0];
    expect(hero.spells).toEqual({
      whole: '2 of these 3 are played.',
      inPart: [{ slug: 'shield', note: 'Only from a level 1 slot.', always: false }],
      notPlayed: [
        { slug: 'light', note: 'Not played yet.', always: false },
        { slug: 'aid', note: 'It changes nothing in a fight.', always: true },
        { slug: 'wish', note: 'Who knows.', always: false },
      ],
    });
    expect(hero.notPlayed).toEqual([]);
    expect(readAnswer(answer)!.members[0].spells).toBeNull();
  });

  it('takes the simulator’s sentence on a character, and then each gap as a sentence', () => {
    const entries = [
      { of: 'feature', name: 'Second Wind', grade: 'partial', text: 'Second Wind is used once.' },
      { of: 'feature', name: 'Rage', grade: 'full', text: 'Rage is played.' },
      { of: 'feature', name: 'Tactics', grade: 'not-played', text: '' },
    ];
    const fidelity = { tier: 'rough-only', text: 'Weaker than at the table.', entries };
    const hero = readAnswer({ ...answer, members: [{ hero: { fidelity } }] })!.members[0];
    expect(hero.summary).toBe('Weaker than at the table.');
    expect(hero.notPlayed).toEqual(['Second Wind is used once.', 'Tactics']);
    expect(readAnswer(answer)!.members[0].summary).toBe('');
  });

  it('writes a note as a sentence', () => {
    const notes = [{ code: 'role-incomplete', text: 'feats are not chosen yet' }];
    const hero = readAnswer({ ...answer, members: [{ hero: { notes } }] })!.members[0];
    expect(hero.notes[0].text).toBe('Feats are not chosen yet.');
  });

  it('says a note once that comes for several scores', () => {
    const note = { code: 'score-above-20', text: 'a score of 30 is above 20' };
    const other = { code: 'role-incomplete', text: 'Feats are not chosen yet.' };
    const members = [{ hero: { notes: [note, other, note, note] } }];
    const [hero] = readAnswer({ ...answer, members })!.members;
    expect(hero.notes.map((one) => one.text)).toEqual([
      'A score of 30 is above 20.',
      'Feats are not chosen yet.',
    ]);
  });

  it('reads the size of the fight', () => {
    const result = readAnswer({
      ...answer,
      difficulty: {
        xp: 3600,
        budget: { low: 2000, moderate: 3000, high: 4400 },
        warnings: [{ code: 'new', text: 'Careful.' }],
      },
      challenge: {
        reachedPercent: -4,
        sameAsUnchanged: true,
        enemies: [{ monsterSlug: 'troll', name: 'Troll', cr: 5, count: 2 }],
      },
    })!;
    expect(result.fight).toEqual({
      xp: 3600,
      budget: { low: 2000, moderate: 3000, high: 4400 },
      enemies: [{ slug: 'troll', name: 'Troll', cr: 5, count: 2 }],
      reachedPercent: -4,
      sameAsUnchanged: true,
      warnings: ['Careful.'],
    });
  });

  it('works out how far the monsters are from the budget, rounding half away from zero', () => {
    expect(reachedPercent(3600, 3000)).toBe(20);
    expect(reachedPercent(2870, 3000)).toBe(-4);
    expect(reachedPercent(1125, 1000)).toBe(13);
    expect(reachedPercent(875, 1000)).toBe(-13);
    expect(reachedPercent(2999, 3000)).toBe(0);
  });

  it('counts a share of the fights as a whole number of wins', () => {
    // 0.58 * 50 is 28.999999999999996.
    expect(readAnswer({ ...answer, winRate: { point: 0.58 } })!.wins).toBe(29);
  });

  it.each([
    ['nothing', null],
    ['a page', '<html></html>'],
    ['no win rate', { runs: 50, members: [{}] }],
    ['no members', { runs: 50, winRate: { point: 1 }, members: [] }],
  ])('refuses %s', (_, body) => {
    expect(readAnswer(body)).toBeNull();
  });
});

describe('the answer for a character with magic items', () => {
  const read = (hero: object) =>
    readAnswer({ runs: 50, winRate: { point: 1 }, members: [{ side: 'party', hero }] })!.members[0];

  it('keeps what it says of each item apart, under the answer’s name of it', () => {
    const ranger = read(ITEM_HEROES.ranger);
    expect(ranger.items.map(({ slug, name, grade }) => [slug, name, grade])).toEqual([
      ['weapon-2', 'Weapon, +2', 'full'],
      ['cloak-of-protection', 'Cloak of Protection', 'full'],
      ['bracers-of-archery', 'Bracers of Archery', 'full'],
      ['boots-of-speed', 'Boots of Speed', 'not-played'],
    ]);
    expect(ranger.items[3].text).toBe(
      'Boots of Speed: not played yet. The movement it gives is not played.',
    );
    // Not among the class features.
    expect(ranger.notPlayed.join(' ')).not.toContain('Boots of Speed');
    expect(ranger.notPlayed.length).toBeGreaterThan(0);
  });

  it('gives the attacks in one line', () => {
    expect(attacksLine(read(ITEM_HEROES.ranger).attacks)).toBe(
      'Attacks: Longbow +11, 1d8+7; Shortsword +11, 1d6+7.',
    );
    expect(attacksLine([{ weapon: 'Club', toHit: -1, damage: '' }])).toBe('Attacks: Club -1.');
    expect(attacksLine(read({ attacks: [{ weapon: 'Club' }, { toHit: 3 }] }).attacks)).toBe('');
  });
});
