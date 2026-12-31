// The species list as the simulator answers it (a sample of its real answer for a
// fighter of level 5), for work without the simulator and for the tests.

// One line for each species, its traits below it, then each of its choices with theirs.
// Species: slug | name | speed | what the choice is called. Choice: > slug | name | its own speed.
// Trait: name | grade | text | the level it starts at, where above 1.
// Cantrip to choose with a choice: + slug | name | grade.
const TABLE = `
dragonborn | Dragonborn | 30 | Draconic Ancestry
  Darkvision | no-effect | Every fight is in bright light.
  Draconic Flight | not-played | Heroes do not fly here. | 5
  > draconic-ancestor-black | Black
    Draconic Ancestry: Black | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Acid damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Acid damage.
  > draconic-ancestor-blue | Blue
    Draconic Ancestry: Blue | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Lightning damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Lightning damage.
  > draconic-ancestor-brass | Brass
    Draconic Ancestry: Brass | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Fire damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Fire damage.
  > draconic-ancestor-bronze | Bronze
    Draconic Ancestry: Bronze | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Lightning damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Lightning damage.
  > draconic-ancestor-copper | Copper
    Draconic Ancestry: Copper | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Acid damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Acid damage.
  > draconic-ancestor-gold | Gold
    Draconic Ancestry: Gold | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Fire damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Fire damage.
  > draconic-ancestor-green | Green
    Draconic Ancestry: Green | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Poison damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Poison damage.
  > draconic-ancestor-red | Red
    Draconic Ancestry: Red | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Fire damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Fire damage.
  > draconic-ancestor-silver | Silver
    Draconic Ancestry: Silver | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Cold damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
    Damage Resistance | full | They have Resistance to Cold damage.
  > draconic-ancestor-white | White
    Draconic Ancestry: White | no-effect | Their ancestry only decides the type of their other traits.
    Breath Weapon | full | In place of one attack of their Attack action, once on a turn and 3 times a day, they breathe a 15-foot Cone or a 30-foot Line: Dexterity save, DC 8 plus their Constitution modifier plus 3, 2d10 Cold damage, half on a success. They do so when it is worth more from where they stand than the attack or the cantrip, and when they can reach nobody with either, with the friends it would catch counted against it. They never give up a spell of level 1 or higher for it.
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
    Elven Lineage: High Elf | partial | Their cantrip, Prestidigitation, does nothing in a fight. Once between Long Rests they cast Misty Step, never with a spell slot: with their Bonus Action they teleport up to 30 feet on a turn on which they would attack with a weapon and could reach nobody by walking, to where they then can, walking on from there if they need to. While friends of theirs stand, they wait until one of them is beside an enemy, so in a party they seldom use it. They never use it to get away from anybody. Detect Magic is not cast here.
    + acid-splash | Acid Splash | not-played
    + chill-touch | Chill Touch | not-played
    + dancing-lights | Dancing Lights | not-played
    + elementalism | Elementalism | not-played
    + fire-bolt | Fire Bolt | full
    + light | Light | not-played
    + mage-hand | Mage Hand | not-played
    + mending | Mending | not-played
    + message | Message | not-played
    + minor-illusion | Minor Illusion | not-played
    + poison-spray | Poison Spray | not-played
    + prestidigitation | Prestidigitation | no-effect
    + ray-of-frost | Ray of Frost | partial
    + shocking-grasp | Shocking Grasp | not-played
    + true-strike | True Strike | not-played
  > elven-lineage-wood-elf | Wood Elf | 35
    Elven Lineage: Wood Elf | partial | Their Speed of 35 feet is played. Longstrider and Pass without Trace are not.
gnome | Gnome | 30 | Gnomish Lineage
  Darkvision | no-effect | Every fight is in bright light.
  Gnomish Cunning | full | They have Advantage on Intelligence, Wisdom and Charisma saving throws.
  > gnomish-lineage-forest-gnome | Forest Gnome
    Gnomish Lineage: Forest Gnome | no-effect | The spells of their lineage do nothing in a fight.
  > gnomish-lineage-rock-gnome | Rock Gnome
    Gnomish Lineage: Rock Gnome | no-effect | The spells of their lineage do nothing in a fight.
goliath | Goliath | 35 | Giant Ancestry
  Large Form | not-played | Nobody grows here; it would only make them faster. | 5
  Powerful Build | full | They have Advantage on checks to end the Grappled condition.
  > giant-ancestry-clouds-jaunt | Cloud's Jaunt
    Giant Ancestry: Cloud's Jaunt | partial | With their Bonus Action they teleport up to 30 feet, 3 times a day, on a turn on which they would attack with a weapon and could reach nobody by walking, to where they then can, walking on from there if they need to. While friends of theirs stand, they wait until one of them is beside an enemy, so in a party they seldom use it. They never use it to get away from anybody.
  > giant-ancestry-fires-burn | Fire's Burn
    Giant Ancestry: Fire's Burn | full | At their first hits of the day, with a weapon, an Unarmed Strike or a spell that attacks, they deal 1d10 Fire damage more, 3 times a day.
  > giant-ancestry-frosts-chill | Frost's Chill
    Giant Ancestry: Frost's Chill | full | At their first hits of the day, with a weapon, an Unarmed Strike or a spell that attacks, they deal 1d6 Cold damage more and slow the creature by 10 feet until their next turn, 3 times a day.
  > giant-ancestry-hills-tumble | Hill's Tumble
    Giant Ancestry: Hill's Tumble | full | They knock a Large or smaller creature Prone with a hit in melee, 3 times a day, when they have another attack on that turn or a friend stands within 5 feet of it.
  > giant-ancestry-stones-endurance | Stone's Endurance
    Giant Ancestry: Stone's Endurance | full | When damage is large enough for it, or would drop them, they take 1d12 plus their Constitution modifier less of it with their Reaction, 3 times a day.
  > giant-ancestry-storms-thunder | Storm's Thunder
    Giant Ancestry: Storm's Thunder | partial | The first time in a round that a creature within 60 feet hurts them while their Reaction is free, they deal it 1d8 Thunder damage, 3 times a day. They keep their Reaction for Shield while a spell slot is left, so they hardly ever come to it.
halfling | Halfling | 30
  Brave | full | They have Advantage on saving throws to avoid or end the Frightened condition.
  Halfling Nimbleness | not-played | Nobody walks through a larger creature here.
  Luck | full | When they roll a 1 on the d20 of a D20 Test, they roll it again and use the new roll.
  Naturally Stealthy | not-played | Nobody hides behind a creature here.
human | Human | 30
  Resourceful | partial | Once between Long Rests they roll again with Heroic Inspiration: a failed saving throw, or from the second round a weapon attack that misses as the last of their turn. Not an attack with a spell.
  Skillful | no-effect | There are no skills in a fight.
  Versatile | not-played | They get one Origin feat, and none is named.
orc | Orc | 30
  Adrenaline Rush | full | With their Bonus Action they Dash and gain 3 Temporary Hit Points, 3 times between Short or Long Rests: to reach somebody to attack when no friend of theirs stands, and else at the end of a turn whose Bonus Action is still free, while they have no Temporary Hit Points.
  Darkvision | no-effect | Every fight is in bright light.
  Relentless Endurance | full | Once between Long Rests, they drop to 1 Hit Point instead of 0, unless the damage kills them outright.
tiefling | Tiefling | 30 | Fiendish Legacy
  Darkvision | no-effect | Every fight is in bright light.
  Otherworldly Presence | no-effect | Thaumaturgy does nothing in a fight.
  > fiendish-legacy-abyssal | Abyssal
    Fiendish Legacy: Abyssal | partial | Their Resistance to Poison damage is played. They have Poison Spray among their cantrips and cast it when it is worth the most. Once between Long Rests they can cast Hold Person without a spell slot and else with their spell slots, when it is worth the most. Ray of Sickness is not cast here.
  > fiendish-legacy-chthonic | Chthonic
    Fiendish Legacy: Chthonic | partial | Their Resistance to Necrotic damage is played. Before the first fight after a Long Rest they cast False Life, never with a spell slot, and gain 2d4 plus 4 Temporary Hit Points. Chill Touch and Ray of Enfeeblement are not cast here.
  > fiendish-legacy-infernal | Infernal
    Fiendish Legacy: Infernal | partial | Their Resistance to Fire damage is played. They have Fire Bolt among their cantrips and cast it when it is worth the most. Once between Long Rests they cast Hellish Rebuke, never with a spell slot, at the first damage from a creature that they see within 60 feet and that Fire hurts. They keep their Reaction for Shield while a spell slot is left, so they hardly ever come to it. Darkness is not cast here.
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
  speedFt?: number;
  traits: Trait[];
  cantrips?: { slug: string; name: string; grade: string }[];
}

interface Species extends Omit<Option, 'cantrips'> {
  speedFt: number;
  optionName?: string;
  options: Option[];
}

function read(table: string): Species[] {
  const list: Species[] = [];
  for (const line of table.trim().split('\n')) {
    const cells = line
      .trim()
      .replace(/^[>+] /, '')
      .split(' | ');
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
      const speed = third && { speedFt: Number(third) };
      species.options.push({ slug: first, name: second, ...speed, traits: [] });
    } else if (line.trim().startsWith('+')) {
      (species.options.at(-1)!.cantrips ??= []).push({ slug: first, name: second, grade: third });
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
