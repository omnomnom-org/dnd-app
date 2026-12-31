// Dev-only, made-up answers in the shape of the simulator's. Monsters of the SRD
// only. The numbers look plausible and mean nothing.

import {
  CLASSES,
  Difficulty,
  Enemy,
  MonsterInfo,
  SimulateRequest,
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
      return {
        id: i === 0 ? 'hero' : `hero-${i + 1}`,
        name: member.name,
        side: 'party',
        level: member.level,
        avgDamageDealt: 6 + member.level * 6 + i,
        avgHealingDone: heals ? member.level * 4 : 0,
        avgActionsDenied: member.role === 'controller' ? 1.4 : 0,
        survivalRate: Math.min(1, point + 0.05),
        hero: {
          classSlug: slug,
          maxHp: 12 + member.level * 8,
          ac: armorName ? (shield ? 18 : 15) : 13,
          weaponName,
          armorName,
          shield,
          from: { weaponName: 'role', armorName: 'standard', shield: 'standard' },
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
