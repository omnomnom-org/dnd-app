// The species list as the simulator answers it (a sample of its real answer for a
// fighter of level 5), for work without the simulator and for the tests.

// One line for each species, its traits below it, then each of its choices with theirs.
// Species: slug | name | speed | what the choice is called. Choice: > slug | name.
// Trait: name | grade | text | the level it starts at, where above 1.
const TABLE = `
dragonborn | Dragonborn | 30 | Draconic Ancestry
  Breath Weapon | not-played | They do not breathe on their enemies here.
  Darkvision | no-effect | Every fight is in bright light.
  Draconic Flight | not-played | Heroes do not fly here. | 5
  > draconic-ancestor-black | Black
    Draconic Ancestry: Black | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Acid damage.
  > draconic-ancestor-blue | Blue
    Draconic Ancestry: Blue | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Lightning damage.
  > draconic-ancestor-brass | Brass
    Draconic Ancestry: Brass | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Fire damage.
  > draconic-ancestor-bronze | Bronze
    Draconic Ancestry: Bronze | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Lightning damage.
  > draconic-ancestor-copper | Copper
    Draconic Ancestry: Copper | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Acid damage.
  > draconic-ancestor-gold | Gold
    Draconic Ancestry: Gold | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Fire damage.
  > draconic-ancestor-green | Green
    Draconic Ancestry: Green | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Poison damage.
  > draconic-ancestor-red | Red
    Draconic Ancestry: Red | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Fire damage.
  > draconic-ancestor-silver | Silver
    Draconic Ancestry: Silver | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Cold damage.
  > draconic-ancestor-white | White
    Draconic Ancestry: White | no-effect | Their ancestry only decides the type of their other traits.
    Damage Resistance | full | They have Resistance to Cold damage.
dwarf | Dwarf | 30
  Darkvision | no-effect | Every fight is in bright light.
  Dwarven Resilience | full | They have Resistance to Poison damage. They have Advantage on saving throws to avoid or end the Poisoned condition.
  Dwarven Toughness | full | Their Hit Point maximum is 5 higher at level 5.
  Stonecunning | no-effect | Every fight is in the open and in sight.
elf | Elf | 30 | Elven Lineage
  Darkvision | no-effect | Every fight is in bright light.
  Fey Ancestry | full | They have Advantage on saving throws to avoid or end the Charmed condition.
  Keen Senses | no-effect | There are no skills in a fight.
  Trance | no-effect | No spell that puts to sleep is played.
  > elven-lineage-drow | Drow
    Elven Lineage: Drow | not-played | Faerie Fire and Darkness are not cast here.
  > elven-lineage-high-elf | High Elf
    Elven Lineage: High Elf | not-played | Their Wizard cantrip, Detect Magic and Misty Step are not cast here.
  > elven-lineage-wood-elf | Wood Elf
    Elven Lineage: Wood Elf | partial | Their Speed of 35 feet is played. Longstrider and Pass without Trace are not.
gnome | Gnome | 30 | Gnomish Lineage
  Darkvision | no-effect | Every fight is in bright light.
  Gnomish Cunning | full | They have Advantage on Intelligence, Wisdom and Charisma saving throws.
  > gnomish-lineage-forest-gnome | Forest Gnome
    Gnomish Lineage: Forest Gnome | no-effect | The spells of their lineage do nothing in a fight.
  > gnomish-lineage-rock-gnome | Rock Gnome
    Gnomish Lineage: Rock Gnome | no-effect | The spells of their lineage do nothing in a fight.
goliath | Goliath | 35 | Giant Ancestry
  Large Form | not-played | They never grow Large here. | 5
  Powerful Build | full | They have Advantage on checks to end the Grappled condition.
  > giant-ancestry-clouds-jaunt | Cloud's Jaunt
    Giant Ancestry: Cloud's Jaunt | not-played | They do not teleport here.
  > giant-ancestry-fires-burn | Fire's Burn
    Giant Ancestry: Fire's Burn | partial | When they hit with a weapon or an Unarmed Strike, they deal 1d10 Fire damage more, 3 times a day. Not on attacks with spells.
  > giant-ancestry-frosts-chill | Frost's Chill
    Giant Ancestry: Frost's Chill | not-played | Their hits deal no Cold damage and slow nobody here.
  > giant-ancestry-hills-tumble | Hill's Tumble
    Giant Ancestry: Hill's Tumble | not-played | Their hits knock nobody Prone here.
  > giant-ancestry-stones-endurance | Stone's Endurance
    Giant Ancestry: Stone's Endurance | not-played | They take the full damage of every hit here.
  > giant-ancestry-storms-thunder | Storm's Thunder
    Giant Ancestry: Storm's Thunder | not-played | They deal no Thunder damage back here.
halfling | Halfling | 30
  Brave | full | They have Advantage on saving throws to avoid or end the Frightened condition.
  Halfling Nimbleness | not-played | Nobody walks through a larger creature here.
  Luck | full | When they roll a 1 on the d20 of a D20 Test, they roll it again and use the new roll.
  Naturally Stealthy | not-played | Nobody hides behind a creature here.
human | Human | 30
  Resourceful | partial | After each Long Rest they reroll one failed saving throw with Heroic Inspiration, not a missed attack.
  Skillful | no-effect | There are no skills in a fight.
  Versatile | not-played | They get one Origin feat, and none is named.
orc | Orc | 30
  Adrenaline Rush | not-played | This trait gives them no Dash and no Temporary Hit Points here.
  Darkvision | no-effect | Every fight is in bright light.
  Relentless Endurance | full | Once between Long Rests, they drop to 1 Hit Point instead of 0, unless the damage kills them outright.
tiefling | Tiefling | 30 | Fiendish Legacy
  Darkvision | no-effect | Every fight is in bright light.
  Otherworldly Presence | no-effect | Thaumaturgy does nothing in a fight.
  > fiendish-legacy-abyssal | Abyssal
    Fiendish Legacy: Abyssal | partial | Their Resistance to Poison damage is played. Poison Spray, Ray of Sickness and Hold Person are not cast here.
  > fiendish-legacy-chthonic | Chthonic
    Fiendish Legacy: Chthonic | partial | Their Resistance to Necrotic damage is played. Chill Touch, False Life and Ray of Enfeeblement are not cast here.
  > fiendish-legacy-infernal | Infernal
    Fiendish Legacy: Infernal | partial | Their Resistance to Fire damage is played. Fire Bolt, Hellish Rebuke and Darkness are not cast here.
`;

interface Trait {
  name: string;
  grade: string;
  text: string;
  fromLevel?: number;
}

interface Option {
  slug: string;
  name: string;
  traits: Trait[];
}

interface Species extends Option {
  speedFt: number;
  optionName?: string;
  options: Option[];
}

function read(table: string): Species[] {
  const list: Species[] = [];
  for (const line of table.trim().split('\n')) {
    const cells = line.trim().replace('> ', '').split(' | ');
    const [first, second, third, fourth] = cells;
    const species = list.at(-1)!;
    if (!line.startsWith(' ')) {
      list.push({
        slug: first,
        name: second,
        speedFt: Number(third),
        ...(fourth && { optionName: fourth }),
        options: [],
        traits: [],
      });
    } else if (line.trim().startsWith('>')) {
      species.options.push({ slug: first, name: second, traits: [] });
    } else {
      // The indent of a trait of a choice is deeper than that of the species' own.
      const owner = line.startsWith('    ') ? species.options.at(-1)! : species;
      owner.traits.push({
        name: first,
        grade: second,
        text: third,
        ...(fourth && { fromLevel: Number(fourth) }),
      });
    }
  }
  return list;
}

const SPECIES = read(TABLE);

export function speciesList(classSlug: string, level: number) {
  return { class: classSlug, level, species: SPECIES };
}
