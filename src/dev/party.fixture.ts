// Dev-only, made-up answers in the shape of the simulator's. Monsters of the SRD
// only. The numbers look plausible and mean nothing.

import {
  ABILITIES,
  CLASSES,
  Difficulty,
  Enemy,
  Member,
  MonsterInfo,
  STANDARD_ARRAY,
  SimulateRequest,
  SpellPicks,
} from '../app/core/party/party.model';
import { reachedPercent } from '../app/core/party/party-result';

interface Monster extends MonsterInfo {
  cr: number;
  xp: number;
}

const monster = (
  slug: string,
  name: string,
  cr: number,
  xp: number,
  hasAttack = true,
): Monster => ({
  slug,
  name,
  cr,
  xp,
  hasAttack,
});

export const MONSTERS: Monster[] = [
  monster('bandit', 'Bandit', 0.125, 25),
  monster('bandit-captain', 'Bandit Captain', 2, 450),
  monster('dire-wolf', 'Dire Wolf', 1, 200),
  monster('goblin-boss', 'Goblin Boss', 1, 200),
  monster('goblin-warrior', 'Goblin Warrior', 0.25, 50),
  monster('hill-giant', 'Hill Giant', 5, 1800),
  monster('ogre', 'Ogre', 2, 450),
  monster('owlbear', 'Owlbear', 3, 700),
  monster('shrieker-fungus', 'Shrieker Fungus', 0, 10, false),
  monster('skeleton', 'Skeleton', 0.25, 50),
  monster('troll', 'Troll', 5, 1800),
  monster('wolf', 'Wolf', 0.25, 50),
  monster('young-green-dragon', 'Young Green Dragon', 8, 3900),
  monster('zombie', 'Zombie', 0.25, 50),
  // The ratings that the ones above leave out: one monster of each can be asked for.
  monster('black-bear', 'Black Bear', 0.5, 100),
  monster('ettin', 'Ettin', 4, 1100),
  monster('chimera', 'Chimera', 6, 2300),
  monster('stone-giant', 'Stone Giant', 7, 2900),
  monster('treant', 'Treant', 9, 5000),
  monster('stone-golem', 'Stone Golem', 10, 5900),
  monster('remorhaz', 'Remorhaz', 11, 7200),
  monster('archmage', 'Archmage', 12, 8400),
  monster('adult-white-dragon', 'Adult White Dragon', 13, 10000),
  monster('adult-black-dragon', 'Adult Black Dragon', 14, 11500),
  monster('purple-worm', 'Purple Worm', 15, 13000),
  monster('iron-golem', 'Iron Golem', 16, 15000),
  monster('adult-red-dragon', 'Adult Red Dragon', 17, 18000),
  monster('balor', 'Balor', 19, 22000),
  monster('pit-fiend', 'Pit Fiend', 20, 25000),
  monster('lich', 'Lich', 21, 33000),
  monster('ancient-green-dragon', 'Ancient Green Dragon', 22, 41000),
  monster('ancient-blue-dragon', 'Ancient Blue Dragon', 23, 50000),
  monster('ancient-red-dragon', 'Ancient Red Dragon', 24, 62000),
  monster('tarrasque', 'Tarrasque', 30, 155000),
];

export function searchMonsters(query: string) {
  const q = query.trim().toLowerCase();
  const items = MONSTERS.filter((m) => m.name.toLowerCase().includes(q)).map(
    ({ slug, name, cr, hasAttack }) => ({ slug, name, cr, hasAttack }),
  );
  return { items, nextCursor: null };
}

// XP per character of the book's budget, rounded to what this mock needs.
const PER_LEVEL: Record<Difficulty, number> = { low: 100, moderate: 150, high: 220 };
const ODDS: Record<Difficulty, number> = { low: 0.96, moderate: 0.78, high: 0.47 };

const GEAR: Record<string, [weapon: string, armor: string | null, shield: boolean]> = {
  barbarian: ['Greataxe', null, false],
  bard: ['Rapier', 'Leather Armor', false],
  cleric: ['Mace', 'Chain Mail', true],
  druid: ['Quarterstaff', 'Leather Armor', true],
  fighter: ['Longsword', 'Chain Mail', true],
  monk: ['Unarmed Strike', null, false],
  paladin: ['Longsword', 'Chain Mail', true],
  ranger: ['Longbow', 'Studded Leather Armor', false],
  rogue: ['Shortbow', 'Leather Armor', false],
  sorcerer: ['Dagger', null, false],
  warlock: ['Dagger', 'Leather Armor', false],
  wizard: ['Dagger', null, false],
};

function groupFor(budget: number, shape: string): Enemy[] {
  const choice =
    shape === 'single'
      ? MONSTERS.filter((m) => m.hasAttack && m.xp <= budget).sort((a, b) => b.xp - a.xp)[0]
      : MONSTERS.find((m) => m.slug === (shape === 'swarm' ? 'goblin-warrior' : 'ogre'))!;
  const found = choice && choice.xp <= budget ? choice : MONSTERS[0];
  const count = shape === 'single' ? 1 : Math.min(30, Math.max(1, Math.floor(budget / found.xp)));
  return [{ monsterSlug: found.slug, count }];
}

// Below the lowest budget that holds the XP; `easy`, at most half of Low, is the simulator's own.
function ratingOf(xp: number, budget: Record<Difficulty, number>): string {
  if (xp <= budget.low / 2) return 'easy';
  return (['low', 'moderate', 'high'] as const).find((d) => xp <= budget[d]) ?? 'above-high';
}

function warningsFor(request: SimulateRequest, found: { cr: number; count: number }[]) {
  const lowest = Math.min(...request.party.map((member) => member.level));
  const warnings = [];
  if (found.reduce((sum, e) => sum + e.count, 0) > 2 * request.party.length) {
    warnings.push({
      code: 'many-creatures',
      text: 'There are more than two monsters for each character.',
    });
  }
  if (found.some((e) => e.cr > lowest)) {
    warnings.push({
      code: 'creature-above-party-level',
      text: 'A monster’s Challenge Rating is higher than a character’s level.',
    });
  }
  return warnings;
}

function scoresOf({ abilityScores, baseScores, genome }: Member) {
  const order = genome.abilityAssignment;
  if (!order) return abilityScores ?? baseScores;
  return Object.fromEntries(ABILITIES.map(({ key }, i) => [key, STANDARD_ARRAY[order[i]]]));
}

export function simulate(request: SimulateRequest) {
  const levels = request.party.reduce((sum, member) => sum + member.level, 0);
  const budget = {
    low: levels * PER_LEVEL.low,
    moderate: levels * PER_LEVEL.moderate,
    high: levels * PER_LEVEL.high,
  };
  const { challenge } = request;
  // The XP before any percentage: the book's budget, or that of one monster of the rating.
  let plain = 0;
  if (challenge) {
    plain =
      challenge.cr === undefined
        ? budget[challenge.difficulty]
        : MONSTERS.find((m) => m.cr === challenge.cr)!.xp;
  }
  const asked = Math.round(plain * (1 + (challenge?.percent ?? 0) / 100));
  const enemies = request.enemies ?? groupFor(asked, challenge!.shape);
  const found = enemies.map((e) => ({
    ...e,
    ...MONSTERS.find((m) => m.slug === e.monsterSlug)!,
  }));
  const xp = found.reduce((sum, e) => sum + e.xp * e.count, 0);
  const odds = challenge?.difficulty
    ? ODDS[challenge.difficulty] - challenge.percent / 400
    : 1.25 - xp / (budget.high * 1.4);
  const point = Math.min(1, Math.max(0, odds + (request.seed - 2) * 0.01));

  return {
    seed: request.seed,
    runs: request.runs,
    winRate: { point },
    members: request.party.map((member, i) => {
      const slug = member.genome.classSlug;
      const [weaponName, armorName, shield] = GEAR[slug];
      const heals = member.role === 'healer';
      const ranger = slug === 'ranger';
      const chosen = member.genome.weaponName;
      // What a person chose comes back as theirs; no bonus is made up.
      const scores = scoresOf(member);
      return {
        id: i === 0 ? 'hero' : `hero-${i + 1}`,
        name: member.name,
        side: 'party',
        level: member.level,
        avgDamageDealt: 6 + member.level * 6 + i,
        avgHealingDone: heals ? member.level * 4 : 0,
        avgActionsDenied: member.role === 'controller' ? 1.4 : 0,
        standingRate: point,
        survivalRate: Math.min(1, point + 0.05),
        hero: {
          classSlug: slug,
          maxHp: 12 + member.level * 8,
          ac: armorName ? (shield ? 18 : 15) : 13,
          weaponName: chosen ?? weaponName,
          armorName,
          shield,
          ...(scores && { abilityScores: scores }),
          from: {
            weaponName: chosen ? 'user' : 'role',
            armorName: 'standard',
            shield: 'standard',
            ...(scores && { abilityScores: 'user' }),
          },
          ...(member.spells && {
            fidelity: { entries: spellEntries(slug, member.level, member.spells[0]) },
          }),
          notes: [
            {
              field: 'role',
              code: 'role-incomplete',
              text: 'A role only sets the weapon and the way of fighting so far.',
            },
            ...(ranger
              ? [
                  {
                    field: 'genome.classSlug',
                    code: 'not-played',
                    text: `${CLASSES.find((c) => c.slug === slug)!.name}: spell slots are not played.`,
                  },
                ]
              : []),
          ],
        },
      };
    }),
    difficulty: {
      xp,
      budget,
      rating: ratingOf(xp, budget),
      crOfOneMonster: Math.max(0, ...MONSTERS.filter((m) => m.xp <= xp).map((m) => m.cr)),
      warnings: warningsFor(request, found),
    },
    ...(challenge && {
      challenge: {
        budget: plain,
        xp,
        shape: challenge.shape,
        percent: challenge.percent ?? 0,
        // A difference, as `percent` is: 20 means 120% of the plain budget.
        reachedPercent: reachedPercent(xp, plain),
        sameAsUnchanged:
          JSON.stringify(groupFor(plain, challenge.shape)) === JSON.stringify(enemies),
        enemies: found.map(({ slug, name, cr, count }) => ({ monsterSlug: slug, name, cr, count })),
      },
    }),
  };
}

// ---- Spell lists ---------------------------------------------------------
// Excerpts of real answers of /content/spells, one level for each class: the
// standard lists and a few spells beside them. Asked for another level, the same
// rows come back.

/** slug, name, level, lists, for (c, p, m, a), grade (f, p, n, e), text unless usual. */
type Row = [string, string, number, string, string, string, string?];

interface Sample {
  highestSlot: number;
  allowed: Record<string, number | number[]>;
  standard: Record<string, string[]>;
  alwaysPrepared: string[];
  rows: Row[];
}

const SPELL_LISTS: Record<string, Sample> = {
  bard: {
    highestSlot: 6,
    allowed: { cantrips: 4, prepared: 16, magicalDiscoveries: 2, fromOtherLists: 4 },
    standard: {
      cantrips: ['starry-wisp', 'vicious-mockery'],
      prepared: ['cure-wounds', 'healing-word', 'hold-person', 'hypnotic-pattern'],
      magicalDiscoveries: ['bless', 'haste'],
    },
    alwaysPrepared: [],
    rows: [
      ['dancing-lights', 'Dancing Lights', 0, 'bard sorcerer wizard', 'cm', 'n'],
      ['light', 'Light', 0, 'bard cleric sorcerer wizard', 'cm', 'n'],
      ['starry-wisp', 'Starry Wisp', 0, 'bard druid', 'cm', 'f'],
      ['vicious-mockery', 'Vicious Mockery', 0, 'bard', 'c', 'f'],
      ['alarm', 'Alarm', 1, 'ranger wizard', 'pm', 'n'],
      ['animal-friendship', 'Animal Friendship', 1, 'bard druid ranger', 'pm', 'n'],
      ['bane', 'Bane', 1, 'bard cleric warlock', 'pm', 'n'],
      ['bless', 'Bless', 1, 'cleric paladin', 'pm', 'p', 'Blesses three creatures from any slot.'],
      ['burning-hands', 'Burning Hands', 1, 'sorcerer wizard', 'pm', 'f'],
      ['cure-wounds', 'Cure Wounds', 1, 'bard cleric druid paladin ranger', 'pm', 'f'],
      [
        'healing-word',
        'Healing Word',
        1,
        'bard cleric druid',
        'pm',
        'p',
        'Heals no more from a higher slot.',
      ],
      ['mage-armor', 'Mage Armor', 1, 'sorcerer wizard', 'pm', 'f'],
      [
        'hold-person',
        'Hold Person',
        2,
        'bard cleric druid sorcerer warlock wizard',
        'pm',
        'p',
        'Holds one target from any slot.',
      ],
      ['bestow-curse', 'Bestow Curse', 3, 'bard cleric wizard', 'pm', 'n'],
      ['clairvoyance', 'Clairvoyance', 3, 'bard cleric sorcerer wizard', 'pm', 'n'],
      [
        'haste',
        'Haste',
        3,
        'sorcerer wizard',
        'pm',
        'p',
        'Speed is not doubled, no Advantage on Dexterity saves.',
      ],
      [
        'hypnotic-pattern',
        'Hypnotic Pattern',
        3,
        'bard sorcerer warlock wizard',
        'pm',
        'p',
        'Nobody shakes a sleeper awake; the cube is played as a circle.',
      ],
    ],
  },
  cleric: {
    highestSlot: 3,
    allowed: { cantrips: 4, prepared: 9, magicalDiscoveries: 0, fromOtherLists: 0 },
    standard: {
      cantrips: ['sacred-flame'],
      prepared: ['healing-word', 'guiding-bolt'],
      magicalDiscoveries: [],
    },
    alwaysPrepared: ['bless', 'cure-wounds', 'aid', 'lesser-restoration'],
    rows: [
      ['guidance', 'Guidance', 0, 'cleric druid', 'c', 'n'],
      ['light', 'Light', 0, 'bard cleric sorcerer wizard', 'c', 'n'],
      ['sacred-flame', 'Sacred Flame', 0, 'cleric', 'c', 'f'],
      ['bane', 'Bane', 1, 'bard cleric warlock', 'p', 'n'],
      ['bless', 'Bless', 1, 'cleric paladin', 'p', 'p', 'Blesses three creatures from any slot.'],
      ['command', 'Command', 1, 'bard cleric paladin', 'p', 'n'],
      ['cure-wounds', 'Cure Wounds', 1, 'bard cleric druid paladin ranger', 'p', 'f'],
      [
        'guiding-bolt',
        'Guiding Bolt',
        1,
        'cleric',
        'p',
        'p',
        'Deals its damage, but the next attack gets no Advantage.',
      ],
      [
        'healing-word',
        'Healing Word',
        1,
        'bard cleric druid',
        'p',
        'p',
        'Heals no more from a higher slot.',
      ],
      ['aid', 'Aid', 2, 'bard cleric druid paladin ranger', 'p', 'n'],
      ['lesser-restoration', 'Lesser Restoration', 2, 'bard cleric druid paladin ranger', 'p', 'n'],
      ['animate-dead', 'Animate Dead', 3, 'cleric wizard', 'p', 'n'],
      ['beacon-of-hope', 'Beacon of Hope', 3, 'cleric', 'p', 'n'],
    ],
  },
  druid: {
    highestSlot: 2,
    allowed: { cantrips: 2, prepared: 6, magicalDiscoveries: 0, fromOtherLists: 0 },
    standard: {
      cantrips: ['produce-flame'],
      prepared: ['cure-wounds', 'moonbeam'],
      magicalDiscoveries: [],
    },
    alwaysPrepared: ['speak-with-animals'],
    rows: [
      ['druidcraft', 'Druidcraft', 0, 'druid', 'c', 'n'],
      ['elementalism', 'Elementalism', 0, 'druid sorcerer wizard', 'c', 'n'],
      ['produce-flame', 'Produce Flame', 0, 'druid', 'c', 'f'],
      ['starry-wisp', 'Starry Wisp', 0, 'bard druid', 'c', 'f'],
      ['animal-friendship', 'Animal Friendship', 1, 'bard druid ranger', 'p', 'n'],
      ['charm-person', 'Charm Person', 1, 'bard druid sorcerer warlock wizard', 'p', 'n'],
      ['cure-wounds', 'Cure Wounds', 1, 'bard cleric druid paladin ranger', 'p', 'f'],
      [
        'entangle',
        'Entangle',
        1,
        'druid ranger',
        'p',
        'p',
        'Holds whoever stands there, but does not slow; the square is played a little larger.',
      ],
      ['speak-with-animals', 'Speak with Animals', 1, 'bard druid ranger warlock', 'p', 'n'],
      ['moonbeam', 'Moonbeam', 2, 'druid', 'p', 'p', 'Strikes once; the beam does not stay.'],
    ],
  },
  paladin: {
    highestSlot: 2,
    allowed: { cantrips: 0, prepared: 6, magicalDiscoveries: 0, fromOtherLists: 0 },
    standard: { cantrips: [], prepared: ['bless', 'cure-wounds'], magicalDiscoveries: [] },
    alwaysPrepared: ['divine-smite', 'protection-from-evil-and-good', 'shield-of-faith', 'aid'],
    rows: [
      ['bless', 'Bless', 1, 'cleric paladin', 'p', 'p', 'Blesses three creatures from any slot.'],
      ['command', 'Command', 1, 'bard cleric paladin', 'p', 'n'],
      ['cure-wounds', 'Cure Wounds', 1, 'bard cleric druid paladin ranger', 'p', 'f'],
      ['detect-evil-and-good', 'Detect Evil and Good', 1, 'cleric paladin', 'p', 'n'],
      ['divine-smite', 'Divine Smite', 1, 'paladin', 'p', 'f'],
      [
        'protection-from-evil-and-good',
        'Protection from Evil and Good',
        1,
        'cleric druid paladin warlock wizard',
        'p',
        'n',
      ],
      ['shield-of-faith', 'Shield of Faith', 1, 'cleric paladin', 'p', 'n'],
      ['aid', 'Aid', 2, 'bard cleric druid paladin ranger', 'p', 'n'],
    ],
  },
  ranger: {
    highestSlot: 2,
    allowed: { cantrips: 0, prepared: 6, magicalDiscoveries: 0, fromOtherLists: 0 },
    standard: { cantrips: [], prepared: [], magicalDiscoveries: [] },
    alwaysPrepared: ['hunters-mark'],
    rows: [
      ['alarm', 'Alarm', 1, 'ranger wizard', 'p', 'n'],
      ['animal-friendship', 'Animal Friendship', 1, 'bard druid ranger', 'p', 'n'],
      ['cure-wounds', 'Cure Wounds', 1, 'bard cleric druid paladin ranger', 'p', 'f'],
      ['hunters-mark', "Hunter's Mark", 1, 'ranger', 'p', 'f'],
    ],
  },
  sorcerer: {
    highestSlot: 3,
    allowed: { cantrips: 5, prepared: 9, magicalDiscoveries: 0, fromOtherLists: 0 },
    standard: {
      cantrips: ['fire-bolt'],
      prepared: ['burning-hands', 'scorching-ray', 'fireball', 'hold-person', 'shield'],
      magicalDiscoveries: [],
    },
    alwaysPrepared: ['chromatic-orb', 'command', 'alter-self', 'dragons-breath'],
    rows: [
      ['acid-splash', 'Acid Splash', 0, 'sorcerer wizard', 'c', 'n'],
      ['chill-touch', 'Chill Touch', 0, 'sorcerer warlock wizard', 'c', 'n'],
      ['fire-bolt', 'Fire Bolt', 0, 'sorcerer wizard', 'c', 'f'],
      [
        'ray-of-frost',
        'Ray of Frost',
        0,
        'sorcerer wizard',
        'c',
        'p',
        'Deals its damage, but does not slow the target.',
      ],
      ['burning-hands', 'Burning Hands', 1, 'sorcerer wizard', 'p', 'f'],
      ['charm-person', 'Charm Person', 1, 'bard druid sorcerer warlock wizard', 'p', 'n'],
      ['chromatic-orb', 'Chromatic Orb', 1, 'sorcerer wizard', 'p', 'n'],
      ['color-spray', 'Color Spray', 1, 'bard sorcerer wizard', 'p', 'n'],
      ['command', 'Command', 1, 'bard cleric paladin', 'p', 'n'],
      ['mage-armor', 'Mage Armor', 1, 'sorcerer wizard', 'p', 'f'],
      ['shield', 'Shield', 1, 'sorcerer wizard', 'p', 'p', 'Cast only from a level 1 slot.'],
      ['alter-self', 'Alter Self', 2, 'sorcerer wizard', 'p', 'n'],
      ['dragons-breath', "Dragon's Breath", 2, 'sorcerer wizard', 'p', 'n'],
      [
        'hold-person',
        'Hold Person',
        2,
        'bard cleric druid sorcerer warlock wizard',
        'p',
        'p',
        'Holds one target from any slot.',
      ],
      ['scorching-ray', 'Scorching Ray', 2, 'sorcerer wizard', 'p', 'f'],
      ['blink', 'Blink', 3, 'sorcerer wizard', 'p', 'n'],
      ['clairvoyance', 'Clairvoyance', 3, 'bard cleric sorcerer wizard', 'p', 'n'],
      ['fireball', 'Fireball', 3, 'sorcerer wizard', 'p', 'f'],
      [
        'haste',
        'Haste',
        3,
        'sorcerer wizard',
        'p',
        'p',
        'Speed is not doubled, no Advantage on Dexterity saves.',
      ],
    ],
  },
  warlock: {
    highestSlot: 5,
    allowed: { cantrips: 4, prepared: 11, magicalDiscoveries: 0, fromOtherLists: 0 },
    standard: {
      cantrips: ['eldritch-blast'],
      prepared: ['hold-person', 'mind-spike', 'hypnotic-pattern', 'hex'],
      magicalDiscoveries: [],
    },
    alwaysPrepared: ['burning-hands', 'command', 'scorching-ray', 'suggestion'],
    rows: [
      ['chill-touch', 'Chill Touch', 0, 'sorcerer warlock wizard', 'c', 'n'],
      ['eldritch-blast', 'Eldritch Blast', 0, 'warlock', 'c', 'f'],
      ['mage-hand', 'Mage Hand', 0, 'bard sorcerer warlock wizard', 'c', 'n'],
      ['bane', 'Bane', 1, 'bard cleric warlock', 'p', 'n'],
      ['burning-hands', 'Burning Hands', 1, 'sorcerer wizard', 'p', 'f'],
      ['charm-person', 'Charm Person', 1, 'bard druid sorcerer warlock wizard', 'p', 'n'],
      ['command', 'Command', 1, 'bard cleric paladin', 'p', 'n'],
      [
        'hex',
        'Hex',
        1,
        'warlock',
        'p',
        'p',
        'Adds its damage, but gives no Disadvantage on ability checks.',
      ],
      [
        'hold-person',
        'Hold Person',
        2,
        'bard cleric druid sorcerer warlock wizard',
        'p',
        'p',
        'Holds one target from any slot.',
      ],
      ['mind-spike', 'Mind Spike', 2, 'sorcerer warlock wizard', 'p', 'f'],
      ['scorching-ray', 'Scorching Ray', 2, 'sorcerer wizard', 'p', 'f'],
      ['suggestion', 'Suggestion', 2, 'bard sorcerer warlock wizard', 'p', 'n'],
      ['counterspell', 'Counterspell', 3, 'sorcerer warlock wizard', 'p', 'n'],
      [
        'dispel-magic',
        'Dispel Magic',
        3,
        'bard cleric druid paladin ranger sorcerer warlock wizard',
        'p',
        'n',
      ],
      [
        'hypnotic-pattern',
        'Hypnotic Pattern',
        3,
        'bard sorcerer warlock wizard',
        'p',
        'p',
        'Nobody shakes a sleeper awake; the cube is played as a circle.',
      ],
    ],
  },
  wizard: {
    highestSlot: 3,
    allowed: { cantrips: 4, prepared: 9, magicalDiscoveries: 0, fromOtherLists: 0 },
    standard: {
      cantrips: ['fire-bolt', 'ray-of-frost'],
      prepared: [
        'burning-hands',
        'scorching-ray',
        'fireball',
        'hold-person',
        'hypnotic-pattern',
        'shield',
        'mage-armor',
      ],
      magicalDiscoveries: [],
    },
    alwaysPrepared: [],
    rows: [
      ['acid-splash', 'Acid Splash', 0, 'sorcerer wizard', 'c', 'n'],
      ['chill-touch', 'Chill Touch', 0, 'sorcerer warlock wizard', 'c', 'n'],
      ['fire-bolt', 'Fire Bolt', 0, 'sorcerer wizard', 'c', 'f'],
      [
        'ray-of-frost',
        'Ray of Frost',
        0,
        'sorcerer wizard',
        'c',
        'p',
        'Deals its damage, but does not slow the target.',
      ],
      ['alarm', 'Alarm', 1, 'ranger wizard', 'p', 'n'],
      ['burning-hands', 'Burning Hands', 1, 'sorcerer wizard', 'p', 'f'],
      ['charm-person', 'Charm Person', 1, 'bard druid sorcerer warlock wizard', 'p', 'n'],
      ['mage-armor', 'Mage Armor', 1, 'sorcerer wizard', 'p', 'f'],
      ['shield', 'Shield', 1, 'sorcerer wizard', 'p', 'p', 'Cast only from a level 1 slot.'],
      [
        'hold-person',
        'Hold Person',
        2,
        'bard cleric druid sorcerer warlock wizard',
        'p',
        'p',
        'Holds one target from any slot.',
      ],
      ['scorching-ray', 'Scorching Ray', 2, 'sorcerer wizard', 'p', 'f'],
      ['animate-dead', 'Animate Dead', 3, 'cleric wizard', 'p', 'n'],
      ['bestow-curse', 'Bestow Curse', 3, 'bard cleric wizard', 'p', 'n'],
      ['fireball', 'Fireball', 3, 'sorcerer wizard', 'p', 'f'],
      [
        'haste',
        'Haste',
        3,
        'sorcerer wizard',
        'p',
        'p',
        'Speed is not doubled, no Advantage on Dexterity saves.',
      ],
      [
        'hypnotic-pattern',
        'Hypnotic Pattern',
        3,
        'bard sorcerer warlock wizard',
        'p',
        'p',
        'Nobody shakes a sleeper awake; the cube is played as a circle.',
      ],
    ],
  },
};

const FOR: Record<string, string> = {
  c: 'cantrips',
  p: 'prepared',
  m: 'magicalDiscoveries',
  a: 'mysticArcanum',
};
const GRADES: Record<string, string> = {
  f: 'full',
  p: 'partial',
  n: 'not-played',
  e: 'no-effect',
};
const USUAL: Record<string, string> = {
  f: 'Played by its rules.',
  n: 'The simulator does not play this spell yet.',
};

// What a warlock's list adds from level 11, one spell level more every second level.
const ARCANUM: Row[] = [
  ['circle-of-death', 'Circle of Death', 6, 'sorcerer warlock wizard', 'a', 'f'],
  ['eyebite', 'Eyebite', 6, 'bard sorcerer warlock wizard', 'a', 'n'],
  [
    'finger-of-death',
    'Finger of Death',
    7,
    'sorcerer warlock wizard',
    'a',
    'p',
    'Deals its damage, but no zombie rises.',
  ],
  ['forcecage', 'Forcecage', 7, 'bard warlock wizard', 'a', 'n'],
  [
    'befuddlement',
    'Befuddlement',
    8,
    'bard druid warlock wizard',
    'a',
    'p',
    'Deals its damage and stops spells, but not the other uses of the Magic action.',
  ],
  ['glibness', 'Glibness', 8, 'bard warlock', 'a', 'n'],
  ['foresight', 'Foresight', 9, 'bard druid warlock wizard', 'a', 'n'],
  ['weird', 'Weird', 9, 'warlock wizard', 'a', 'f'],
];

function withArcanum(sample: Sample, level: number): Sample {
  const levels = [6, 7, 8, 9].filter((_, i) => level >= 11 + 2 * i);
  if (!levels.length) return sample;
  return {
    ...sample,
    allowed: { ...sample.allowed, mysticArcanum: levels },
    standard: { ...sample.standard, mysticArcanum: [] },
    rows: [...sample.rows, ...ARCANUM.filter(([, , spellLevel]) => levels.includes(spellLevel))],
  };
}

export function spellList(classSlug: string, level: number) {
  const sample = SPELL_LISTS[classSlug];
  if (!sample) return null;
  const { rows, ...list } = classSlug === 'warlock' ? withArcanum(sample, level) : sample;
  return {
    class: classSlug,
    level,
    ...list,
    spells: rows.map(([slug, name, spellLevel, lists, may, grade, text]) => ({
      slug,
      name,
      level: spellLevel,
      lists: lists.split(' '),
      for: [...may].map((letter) => FOR[letter]),
      grade: GRADES[grade],
      text: text ?? USUAL[grade],
    })),
  };
}

// ---- Feats and backgrounds ----------------------------------------------
// Real answers of /content/feats, the same rows for every class and level: what
// a class gives and what fits it is worked out here as the answers show it.

/** slug, name, category (o, g, f, e), grade, text, raise (points and abilities). */
type FeatRow = [string, string, string, string, string, [number, string]?];

const ANY = 'str dex con int wis cha';

const boon = (slug: string, name: string, of = ANY): FeatRow => [
  `boon-of-${slug}`,
  `Boon of ${name}`,
  'e',
  'p',
  `Boon of ${name}: only the +1 to a score is played, not its power.`,
  [1, of],
];

const FEATS: FeatRow[] = [
  [
    'alert',
    'Alert',
    'o',
    'f',
    'Alert: the Proficiency Bonus counts for Initiative, and the hero trades places with the ally who has the better opening, if there is one, unless you choose otherwise.',
  ],
  [
    'magic-initiate',
    'Magic Initiate',
    'o',
    'n',
    'Magic Initiate: its cantrips and its spell are not cast yet.',
  ],
  [
    'savage-attacker',
    'Savage Attacker',
    'o',
    'f',
    "Savage Attacker: the first hit with a weapon in a turn rolls its dice twice and keeps the better roll; Unarmed Strikes, which are nearly all a monk attacks with, and a Beast's attacks do not count.",
  ],
  ['skilled', 'Skilled', 'o', 'e', 'Skilled: skills are not used in a fight.'],
  [
    'ability-score-improvement',
    'Ability Score Improvement',
    'g',
    'f',
    'Ability Score Improvement: two points for ability scores.',
    [2, ANY],
  ],
  [
    'grappler',
    'Grappler',
    'g',
    'p',
    'Grappler: only the +1 to Strength or Dexterity is played, not the grabbing.',
    [1, 'str dex'],
  ],
  [
    'archery',
    'Archery',
    'f',
    'f',
    "Archery: +2 to hit while the hero's main weapon is a Ranged weapon.",
  ],
  ['defense', 'Defense', 'f', 'f', 'Defense: +1 to Armor Class while the hero wears armor.'],
  [
    'great-weapon-fighting',
    'Great Weapon Fighting',
    'f',
    'f',
    "Great Weapon Fighting: a 1 or 2 on a damage die counts as 3 while the hero's main weapon is a Melee weapon held in two hands.",
  ],
  [
    'two-weapon-fighting',
    'Two-Weapon Fighting',
    'f',
    'n',
    'Two-Weapon Fighting: fighting with two weapons is not played yet.',
  ],
  boon('combat-prowess', 'Combat Prowess'),
  boon('dimensional-travel', 'Dimensional Travel'),
  boon('fate', 'Fate'),
  boon('irresistible-offense', 'Irresistible Offense', 'str dex'),
  boon('spell-recall', 'Spell Recall', 'int wis cha'),
  boon('the-night-spirit', 'the Night Spirit'),
  boon('truesight', 'Truesight'),
];

const BACKGROUNDS = [
  { slug: 'acolyte', name: 'Acolyte', abilities: ['int', 'wis', 'cha'], feat: 'magic-initiate' },
  { slug: 'criminal', name: 'Criminal', abilities: ['dex', 'con', 'int'], feat: 'alert' },
  { slug: 'sage', name: 'Sage', abilities: ['con', 'int', 'wis'], feat: 'magic-initiate' },
  { slug: 'soldier', name: 'Soldier', abilities: ['str', 'dex', 'con'], feat: 'savage-attacker' },
];

const CATEGORIES: Record<string, string> = {
  o: 'origin',
  g: 'general',
  f: 'fighting_style',
  e: 'epic_boon',
};
const SLOTS: Record<string, number[]> = {
  fighter: [4, 6, 8, 12, 14, 16, 19],
  rogue: [4, 8, 10, 12, 16, 19],
};
const REPEATABLE = new Set(['magic-initiate', 'skilled', 'ability-score-improvement']);
/** From which level a category can be taken, and what a feat asks for. */
const MIN_LEVELS: Record<string, number> = { general: 4, epic_boon: 19 };
const FEAT_CHOICES: Record<string, string[]> = { alert: ['swap'], 'magic-initiate': ['list'] };
const SPELLCASTING = new Set([
  'bard',
  'cleric',
  'druid',
  'paladin',
  'ranger',
  'sorcerer',
  'wizard',
]);

/** What a feat still needs at this class and level; empty when nothing. */
function lacking(slug: string, category: string, classSlug: string, level: number): string {
  if (category === 'general') return level < 4 ? 'level 4' : '';
  if (category === 'fighting_style') {
    const styled =
      classSlug === 'fighter' || (['paladin', 'ranger'].includes(classSlug) && level > 1);
    return styled ? '' : 'the Fighting Style feature';
  }
  if (category !== 'epic_boon') return '';
  if (level < 19) return 'level 19';
  return slug === 'boon-of-spell-recall' && !SPELLCASTING.has(classSlug)
    ? 'the Spellcasting feature'
    : '';
}

export function featList(classSlug: string, level: number) {
  return {
    class: classSlug,
    level,
    slots: (SLOTS[classSlug] ?? [4, 8, 12, 16, 19]).filter((slot) => slot <= level),
    feats: FEATS.map(([slug, name, category, grade, text, raise]) => {
      const lacks = lacking(slug, CATEGORIES[category], classSlug, level);
      return {
        slug,
        name,
        category: CATEGORIES[category],
        minLevel: MIN_LEVELS[CATEGORIES[category]] ?? 1,
        repeatable: REPEATABLE.has(slug),
        fits: !lacks,
        // The score Grappler asks for is named although the class and level fit.
        ...((lacks || slug === 'grappler') && { needs: lacks || 'Strength or Dexterity 13' }),
        ...(raise && {
          raise: { points: raise[0], of: raise[1].split(' '), most: category === 'e' ? 30 : 20 },
        }),
        choices: FEAT_CHOICES[slug] ?? [],
        grade: GRADES[grade],
        text,
      };
    }),
    backgrounds: BACKGROUNDS,
  };
}

export { itemList } from './party-items.fixture';
export { speciesList } from './party-species.fixture';

// ---- Feats in a fight -----------------------------------------------------
// What the simulator answered about a fighter of level 8 who was sent with a
// Criminal background (Dexterity twice, Constitution once, Alert that never
// trades places), an Ability Score Improvement at level 4, and Magic Initiate
// and Skilled from elsewhere.

export const FEAT_HERO = {
  background: { slug: 'criminal', name: 'Criminal', raised: ['dex', 'dex', 'con'] },
  feats: [
    { feat: 'alert', name: 'Alert', from: 'background', swap: 'never', chosenBy: 'user' },
    {
      feat: 'ability-score-improvement',
      name: 'Ability Score Improvement',
      from: 'class',
      class: 'fighter',
      level: 4,
      raised: ['str', 'con'],
      chosenBy: 'user',
    },
    { feat: 'magic-initiate', name: 'Magic Initiate', from: 'other', chosenBy: 'user' },
    { feat: 'skilled', name: 'Skilled', from: 'other', chosenBy: 'user' },
    {
      feat: 'ability-score-improvement',
      name: 'Ability Score Improvement',
      from: 'class',
      class: 'fighter',
      level: 6,
      raised: ['str', 'str'],
      chosenBy: 'standard',
    },
    {
      feat: 'ability-score-improvement',
      name: 'Ability Score Improvement',
      from: 'class',
      class: 'fighter',
      level: 8,
      raised: ['str', 'str'],
      chosenBy: 'standard',
    },
  ],
  notes: [
    {
      field: 'role',
      code: 'role-incomplete',
      text: 'items and species of the role are not chosen yet',
    },
    {
      field: 'feats',
      code: 'feat-unexplained',
      text: 'Magic Initiate counts as you gave it: the simulator does not check where this hero has the feat from.',
    },
    {
      field: 'feats',
      code: 'feat-unexplained',
      text: 'Skilled counts as you gave it: the simulator does not check where this hero has the feat from.',
    },
  ],
  fidelity: {
    text: 'Weaker than at the table. Missing most: Second Wind, Weapon Mastery, Action Surge.',
    entries: [
      {
        of: 'feature',
        name: 'Action Surge',
        from: 'standard',
        grade: 'not-played',
        text: 'Action Surge is not played: they never take a second action in a turn.',
      },
      {
        of: 'feat',
        name: 'alert',
        from: 'background',
        grade: 'full',
        text: 'Alert: the Proficiency Bonus counts for Initiative, and the hero never trades places, as you chose.',
      },
      {
        of: 'feat',
        name: 'ability-score-improvement',
        from: 'fighter',
        grade: 'full',
        text: 'Ability Score Improvement: two points for ability scores.',
      },
      {
        of: 'feat',
        name: 'magic-initiate',
        from: 'other',
        grade: 'not-played',
        text: 'Magic Initiate: its cantrips and its spell are not cast yet.',
      },
      {
        of: 'feat',
        name: 'skilled',
        from: 'other',
        grade: 'no-effect',
        text: 'Skilled: skills are not used in a fight.',
      },
    ],
  },
};

// Refusals of the real endpoint, for the first character of a party.

const refusal = (field: string, code: string, message: string) => ({
  field: `party[0].${field}`,
  code,
  message,
});

export const FEAT_REFUSALS = {
  twice: refusal(
    'feats[0].feat',
    'feat-twice',
    'Alert can be taken only once, and the background already gives it',
  ),
  scores: refusal(
    'feats[0].feat',
    'feat-prerequisite',
    'Grappler needs Strength or Dexterity 13 before it is taken',
  ),
  background: refusal(
    'background.raise',
    'background-scores',
    'a criminal raises dex, con or int: one of them twice and another once, or each once',
  ),
};

// The fidelity entries for the spells of a member who picked some.
function spellEntries(classSlug: string, level: number, picks: SpellPicks) {
  const known = spellList(classSlug, level)?.spells ?? [];
  const entries = Object.values(picks)
    .flat()
    .map((slug) => {
      const spell = known.find((s) => s.slug === slug);
      const grade = spell?.grade ?? 'not-played';
      return { of: 'spell', name: slug, from: 'user', grade, text: spell?.text ?? USUAL['n'] };
    });
  const played = entries.filter((e) => e.grade === 'full' || e.grade === 'partial').length;
  const whole = {
    of: 'spell',
    name: 'spells',
    from: 'user',
    grade: 'partial',
    text: `${played} of these ${entries.length} are played.`,
  };
  return [whole, ...entries];
}
