// The species list as the simulator answers it (a sample of its real answer for a
// fighter of level 5), for work without the simulator and for the tests.

const SPECIES = [
  {
    slug: 'dragonborn',
    name: 'Dragonborn',
    speedFt: 30,
    optionName: 'Draconic Ancestry',
    options: [
      {
        slug: 'draconic-ancestor-black',
        name: 'Black',
        traits: [
          {
            name: 'Draconic Ancestry: Black',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Acid damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-blue',
        name: 'Blue',
        traits: [
          {
            name: 'Draconic Ancestry: Blue',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Lightning damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-brass',
        name: 'Brass',
        traits: [
          {
            name: 'Draconic Ancestry: Brass',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Fire damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-bronze',
        name: 'Bronze',
        traits: [
          {
            name: 'Draconic Ancestry: Bronze',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Lightning damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-copper',
        name: 'Copper',
        traits: [
          {
            name: 'Draconic Ancestry: Copper',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Acid damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-gold',
        name: 'Gold',
        traits: [
          {
            name: 'Draconic Ancestry: Gold',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Fire damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-green',
        name: 'Green',
        traits: [
          {
            name: 'Draconic Ancestry: Green',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Poison damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-red',
        name: 'Red',
        traits: [
          {
            name: 'Draconic Ancestry: Red',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Fire damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-silver',
        name: 'Silver',
        traits: [
          {
            name: 'Draconic Ancestry: Silver',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Cold damage.',
          },
        ],
      },
      {
        slug: 'draconic-ancestor-white',
        name: 'White',
        traits: [
          {
            name: 'Draconic Ancestry: White',
            grade: 'no-effect',
            text: 'Their ancestry only decides the type of their other traits.',
          },
          {
            name: 'Damage Resistance',
            grade: 'full',
            text: 'They have Resistance to Cold damage.',
          },
        ],
      },
    ],
    traits: [
      {
        name: 'Breath Weapon',
        grade: 'not-played',
        text: 'They do not breathe on their enemies here.',
      },
      {
        name: 'Darkvision',
        grade: 'no-effect',
        text: 'Every fight is in bright light.',
      },
      {
        name: 'Draconic Flight',
        fromLevel: 5,
        grade: 'not-played',
        text: 'Heroes do not fly here.',
      },
    ],
  },
  {
    slug: 'dwarf',
    name: 'Dwarf',
    speedFt: 30,
    options: [],
    traits: [
      {
        name: 'Darkvision',
        grade: 'no-effect',
        text: 'Every fight is in bright light.',
      },
      {
        name: 'Dwarven Resilience',
        grade: 'full',
        text: 'They have Resistance to Poison damage. They have Advantage on saving throws to avoid or end the Poisoned condition.',
      },
      {
        name: 'Dwarven Toughness',
        grade: 'full',
        text: 'Their Hit Point maximum is 5 higher at level 5.',
      },
      {
        name: 'Stonecunning',
        grade: 'no-effect',
        text: 'Every fight is in the open and in sight.',
      },
    ],
  },
  {
    slug: 'elf',
    name: 'Elf',
    speedFt: 30,
    optionName: 'Elven Lineage',
    options: [
      {
        slug: 'elven-lineage-drow',
        name: 'Drow',
        traits: [
          {
            name: 'Elven Lineage: Drow',
            grade: 'not-played',
            text: 'Faerie Fire and Darkness are not cast here.',
          },
        ],
      },
      {
        slug: 'elven-lineage-high-elf',
        name: 'High Elf',
        traits: [
          {
            name: 'Elven Lineage: High Elf',
            grade: 'not-played',
            text: 'Their Wizard cantrip, Detect Magic and Misty Step are not cast here.',
          },
        ],
      },
      {
        slug: 'elven-lineage-wood-elf',
        name: 'Wood Elf',
        traits: [
          {
            name: 'Elven Lineage: Wood Elf',
            grade: 'partial',
            text: 'Their Speed of 35 feet is played. Longstrider and Pass without Trace are not.',
          },
        ],
      },
    ],
    traits: [
      {
        name: 'Darkvision',
        grade: 'no-effect',
        text: 'Every fight is in bright light.',
      },
      {
        name: 'Fey Ancestry',
        grade: 'full',
        text: 'They have Advantage on saving throws to avoid or end the Charmed condition.',
      },
      {
        name: 'Keen Senses',
        grade: 'no-effect',
        text: 'There are no skills in a fight.',
      },
      {
        name: 'Trance',
        grade: 'no-effect',
        text: 'No spell that puts to sleep is played.',
      },
    ],
  },
  {
    slug: 'gnome',
    name: 'Gnome',
    speedFt: 30,
    optionName: 'Gnomish Lineage',
    options: [
      {
        slug: 'gnomish-lineage-forest-gnome',
        name: 'Forest Gnome',
        traits: [
          {
            name: 'Gnomish Lineage: Forest Gnome',
            grade: 'no-effect',
            text: 'The spells of their lineage do nothing in a fight.',
          },
        ],
      },
      {
        slug: 'gnomish-lineage-rock-gnome',
        name: 'Rock Gnome',
        traits: [
          {
            name: 'Gnomish Lineage: Rock Gnome',
            grade: 'no-effect',
            text: 'The spells of their lineage do nothing in a fight.',
          },
        ],
      },
    ],
    traits: [
      {
        name: 'Darkvision',
        grade: 'no-effect',
        text: 'Every fight is in bright light.',
      },
      {
        name: 'Gnomish Cunning',
        grade: 'full',
        text: 'They have Advantage on Intelligence, Wisdom and Charisma saving throws.',
      },
    ],
  },
  {
    slug: 'goliath',
    name: 'Goliath',
    speedFt: 35,
    optionName: 'Giant Ancestry',
    options: [
      {
        slug: 'giant-ancestry-clouds-jaunt',
        name: "Cloud's Jaunt",
        traits: [
          {
            name: "Giant Ancestry: Cloud's Jaunt",
            grade: 'not-played',
            text: 'They do not teleport here.',
          },
        ],
      },
      {
        slug: 'giant-ancestry-fires-burn',
        name: "Fire's Burn",
        traits: [
          {
            name: "Giant Ancestry: Fire's Burn",
            grade: 'partial',
            text: 'When they hit with a weapon or an Unarmed Strike, they deal 1d10 Fire damage more, 3 times a day. Not on attacks with spells.',
          },
        ],
      },
      {
        slug: 'giant-ancestry-frosts-chill',
        name: "Frost's Chill",
        traits: [
          {
            name: "Giant Ancestry: Frost's Chill",
            grade: 'not-played',
            text: 'Their hits deal no Cold damage and slow nobody here.',
          },
        ],
      },
      {
        slug: 'giant-ancestry-hills-tumble',
        name: "Hill's Tumble",
        traits: [
          {
            name: "Giant Ancestry: Hill's Tumble",
            grade: 'not-played',
            text: 'Their hits knock nobody Prone here.',
          },
        ],
      },
      {
        slug: 'giant-ancestry-stones-endurance',
        name: "Stone's Endurance",
        traits: [
          {
            name: "Giant Ancestry: Stone's Endurance",
            grade: 'not-played',
            text: 'They take the full damage of every hit here.',
          },
        ],
      },
      {
        slug: 'giant-ancestry-storms-thunder',
        name: "Storm's Thunder",
        traits: [
          {
            name: "Giant Ancestry: Storm's Thunder",
            grade: 'not-played',
            text: 'They deal no Thunder damage back here.',
          },
        ],
      },
    ],
    traits: [
      {
        name: 'Large Form',
        fromLevel: 5,
        grade: 'not-played',
        text: 'They never grow Large here.',
      },
      {
        name: 'Powerful Build',
        grade: 'full',
        text: 'They have Advantage on checks to end the Grappled condition.',
      },
    ],
  },
  {
    slug: 'halfling',
    name: 'Halfling',
    speedFt: 30,
    options: [],
    traits: [
      {
        name: 'Brave',
        grade: 'full',
        text: 'They have Advantage on saving throws to avoid or end the Frightened condition.',
      },
      {
        name: 'Halfling Nimbleness',
        grade: 'not-played',
        text: 'Nobody walks through a larger creature here.',
      },
      {
        name: 'Luck',
        grade: 'full',
        text: 'When they roll a 1 on the d20 of a D20 Test, they roll it again and use the new roll.',
      },
      {
        name: 'Naturally Stealthy',
        grade: 'not-played',
        text: 'Nobody hides behind a creature here.',
      },
    ],
  },
  {
    slug: 'human',
    name: 'Human',
    speedFt: 30,
    options: [],
    traits: [
      {
        name: 'Resourceful',
        grade: 'partial',
        text: 'After each Long Rest they reroll one failed saving throw with Heroic Inspiration, not a missed attack.',
      },
      {
        name: 'Skillful',
        grade: 'no-effect',
        text: 'There are no skills in a fight.',
      },
      {
        name: 'Versatile',
        grade: 'not-played',
        text: 'They get one Origin feat, and none is named.',
      },
    ],
  },
  {
    slug: 'orc',
    name: 'Orc',
    speedFt: 30,
    options: [],
    traits: [
      {
        name: 'Adrenaline Rush',
        grade: 'not-played',
        text: 'This trait gives them no Dash and no Temporary Hit Points here.',
      },
      {
        name: 'Darkvision',
        grade: 'no-effect',
        text: 'Every fight is in bright light.',
      },
      {
        name: 'Relentless Endurance',
        grade: 'full',
        text: 'Once between Long Rests, they drop to 1 Hit Point instead of 0, unless the damage kills them outright.',
      },
    ],
  },
  {
    slug: 'tiefling',
    name: 'Tiefling',
    speedFt: 30,
    optionName: 'Fiendish Legacy',
    options: [
      {
        slug: 'fiendish-legacy-abyssal',
        name: 'Abyssal',
        traits: [
          {
            name: 'Fiendish Legacy: Abyssal',
            grade: 'partial',
            text: 'Their Resistance to Poison damage is played. Poison Spray, Ray of Sickness and Hold Person are not cast here.',
          },
        ],
      },
      {
        slug: 'fiendish-legacy-chthonic',
        name: 'Chthonic',
        traits: [
          {
            name: 'Fiendish Legacy: Chthonic',
            grade: 'partial',
            text: 'Their Resistance to Necrotic damage is played. Chill Touch, False Life and Ray of Enfeeblement are not cast here.',
          },
        ],
      },
      {
        slug: 'fiendish-legacy-infernal',
        name: 'Infernal',
        traits: [
          {
            name: 'Fiendish Legacy: Infernal',
            grade: 'partial',
            text: 'Their Resistance to Fire damage is played. Fire Bolt, Hellish Rebuke and Darkness are not cast here.',
          },
        ],
      },
    ],
    traits: [
      {
        name: 'Darkvision',
        grade: 'no-effect',
        text: 'Every fight is in bright light.',
      },
      {
        name: 'Otherworldly Presence',
        grade: 'no-effect',
        text: 'Thaumaturgy does nothing in a fight.',
      },
    ],
  },
];

export function speciesList(classSlug: string, level: number) {
  return { class: classSlug, level, species: SPECIES };
}
