// Dev-only, made-up answers in the shape of the simulator's. Monsters of the SRD
// only. The numbers look plausible and mean nothing.

import {
  CLASSES,
  Difficulty,
  Enemy,
  MonsterInfo,
  SimulateRequest,
} from '../app/core/party/party.model';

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

export function simulate(request: SimulateRequest) {
  const levels = request.party.reduce((sum, member) => sum + member.level, 0);
  const budget = {
    low: levels * PER_LEVEL.low,
    moderate: levels * PER_LEVEL.moderate,
    high: levels * PER_LEVEL.high,
  };
  const { challenge } = request;
  const asked = challenge
    ? Math.round(budget[challenge.difficulty] * (1 + challenge.percent / 100))
    : 0;
  const enemies = request.enemies ?? groupFor(asked, challenge!.shape);
  const found = enemies.map((e) => ({
    ...e,
    ...MONSTERS.find((m) => m.slug === e.monsterSlug)!,
  }));
  const xp = found.reduce((sum, e) => sum + e.xp * e.count, 0);
  const odds = challenge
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
              text: 'Feats, items and species of the role are not chosen yet.',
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
      warnings: found.some((e) => e.cr > request.party[0].level)
        ? [
            {
              code: 'cr-above-level',
              text: 'A monster’s Challenge Rating is higher than the party’s level.',
            },
          ]
        : [],
    },
    ...(challenge && {
      challenge: {
        xp,
        sameAsUnchanged: false,
        enemies: found.map(({ slug, name, cr, count }) => ({ monsterSlug: slug, name, cr, count })),
      },
    }),
  };
}
