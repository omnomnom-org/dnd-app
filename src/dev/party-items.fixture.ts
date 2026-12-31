// The simulator's list of magic items, cut to 23 of its 258: as it answered for a
// fighter of level 5, and where it answered a wizard of level 1 or a monk of level 5 otherwise.
// Any other class is answered like the fighter. The tables hold one thing a line,
// its parts divided by ' | '.

// slug | name | type | rarity | attuned | place | grade | needs | text
const ITEMS = `
amulet-of-health | Amulet of Health | wondrous | rare | attuned |  | full |  | Amulet of Health: sets Constitution to 19, if theirs is lower by 2 or more.
armor | Armor, +1, +2, or +3 | armor | varies |  | armor | full |  | Armor: a bonus to Armor Class.
belt-of-giant-strength | Belt of Giant Strength | wondrous | varies | attuned |  | full |  | Belt of Giant Strength: sets Strength, if theirs is lower by 2 or more.
cloak-of-protection | Cloak of Protection | wondrous | uncommon | attuned | cloak | full |  | Cloak of Protection: +1 to Armor Class and to all saving throws, death saves too.
elven-chain | Elven Chain | armor | rare |  | armor | full |  | Elven Chain: Chain Shirt or Chain Mail that gives more Armor Class and needs no training.
gauntlets-of-ogre-power | Gauntlets of Ogre Power | wondrous | uncommon | attuned | hands | full |  | Gauntlets of Ogre Power: sets Strength to 19, if theirs is lower by 2 or more.
headband-of-intellect | Headband of Intellect | wondrous | uncommon | attuned | head | full |  | Headband of Intellect: sets Intelligence to 19, if theirs is lower by 2 or more.
manual-of-bodily-health | Manual of Bodily Health | wondrous | very-rare |  |  | full |  | Manual of Bodily Health: Constitution +2, if the score is below 30.
ring-of-protection | Ring of Protection | ring | rare | attuned |  | full |  | Ring of Protection: +1 to Armor Class and to all saving throws, death saves too.
shield | Shield, +1, +2, or +3 | armor | varies |  | shield | full |  | Shield: a shield that gives more Armor Class than a plain one, with a weapon that leaves a hand free.
stone-of-good-luck | Stone of Good Luck (Luckstone) | wondrous | uncommon | attuned |  | full |  | Stone of Good Luck: +1 to saving throws, Initiative and to breaking free from a grip.
weapon | Weapon, +1, +2, or +3 | weapon | varies |  | weapon | full |  | Weapon: a bonus to hit and to damage with one weapon.
animated-shield | Animated Shield | armor | very-rare | attuned | shield | not-played |  | Animated Shield: not played yet. The protection it gives is not played.
boots-of-speed | Boots of Speed | wondrous | rare | attuned | feet | not-played |  | Boots of Speed: not played yet. The movement it gives is not played.
cloak-of-displacement | Cloak of Displacement | wondrous | rare | attuned | cloak | not-played |  | Cloak of Displacement: not played yet. The protection it gives is not played.
flame-tongue | Flame Tongue | weapon | rare | attuned | weapon | not-played |  | Flame Tongue: not played yet. The extra damage it deals is not played.
ioun-stone | Ioun Stone | wondrous | varies | attuned |  | not-played |  | Ioun Stone: not played yet. The power it gives is not played.
bag-of-holding | Bag of Holding | wondrous | uncommon |  |  | no-effect |  | Bag of Holding: it does nothing in a fight.
bracers-of-defense | Bracers of Defense | wondrous | rare | attuned | wrists | no-effect |  | Bracers of Defense changes nothing for them: they wear armor.
belt-of-dwarvenkind | Belt of Dwarvenkind | wondrous | rare | attuned |  | not-played |  | Belt of Dwarvenkind: not played yet. What it does to ability scores is not played.
dwarven-thrower | Dwarven Thrower | weapon | very-rare | attuned | weapon | not-played | only a dwarf or a wearer of the Belt of Dwarvenkind can attune to it | Dwarven Thrower: not played yet. What it does in an attack is not played.
holy-avenger | Holy Avenger | weapon | legendary | attuned | weapon | not-played | only a Paladin can attune to a Holy Avenger | Holy Avenger: not played yet. What it does in an attack is not played.
wand-of-the-war-mage | Wand of the War Mage, +1, +2, or +3 | wand | varies | attuned |  | full | only a Spellcaster can attune to a Wand of the War Mage: a hero of a class that casts, or with a feat that gives a spell, or whose species lets them cast one | Wand of the War Mage: a bonus to hit with spells, with a prepared spell or cantrip that has an attack roll.
`;

// item | the species | the item that opens it to anybody who holds it
const ALSO_FOR = `
dwarven-thrower | dwarf | belt-of-dwarvenkind
`;

// item | slug | label | rarity | text
const KINDS = `
armor | armor-1 | +1 | rare | +1 to Armor Class
armor | armor-2 | +2 | very-rare | +2 to Armor Class
armor | armor-3 | +3 | legendary | +3 to Armor Class
belt-of-giant-strength | belt-of-giant-strength-hill | Hill Giant | rare | Strength 21
belt-of-giant-strength | belt-of-giant-strength-frost-or-stone | Frost or Stone Giant | very-rare | Strength 23
belt-of-giant-strength | belt-of-giant-strength-fire | Fire Giant | very-rare | Strength 25
belt-of-giant-strength | belt-of-giant-strength-cloud | Cloud Giant | legendary | Strength 27
belt-of-giant-strength | belt-of-giant-strength-storm | Storm Giant | legendary | Strength 29
shield | shield-1 | +1 | uncommon | a shield that gives +3 to Armor Class, with a weapon that leaves a hand free
shield | shield-2 | +2 | rare | a shield that gives +4 to Armor Class, with a weapon that leaves a hand free
shield | shield-3 | +3 | very-rare | a shield that gives +5 to Armor Class, with a weapon that leaves a hand free
weapon | weapon-1 | +1 | uncommon | +1 to hit and to damage with one weapon
weapon | weapon-2 | +2 | rare | +2 to hit and to damage with one weapon
weapon | weapon-3 | +3 | very-rare | +3 to hit and to damage with one weapon
wand-of-the-war-mage | wand-of-the-war-mage-1 | +1 | uncommon | +1 to hit with spells
wand-of-the-war-mage | wand-of-the-war-mage-2 | +2 | rare | +2 to hit with spells
wand-of-the-war-mage | wand-of-the-war-mage-3 | +3 | very-rare | +3 to hit with spells
`;

// class | slug | what is otherwise | its value
const DIFFERS = `
wizard | armor | needs | a wizard wears no armor here, so Armor has nothing to sit on
wizard | belt-of-giant-strength | grade | partial
wizard | gauntlets-of-ogre-power | grade | partial
wizard | shield | needs | a wizard is not trained with shields
wizard | bracers-of-defense | grade | full
wizard | bracers-of-defense | text | Bracers of Defense: +2 to Armor Class while they wear no armor and carry no shield.
wizard | wand-of-the-war-mage | needs | 
monk | armor | needs | a monk wears no armor here, so Armor has nothing to sit on
monk | elven-chain | needs | a monk wears no armor here, so Elven Chain is not for them
monk | shield | needs | a monk is not trained with shields
monk | weapon | needs | a monk fights with Unarmed Strikes here; a magic weapon does nothing for them
monk | bracers-of-defense | grade | full
monk | bracers-of-defense | text | Bracers of Defense: +2 to Armor Class while they wear no armor and carry no shield.
`;

// What the simulator adds where it plays an item of this kind only in part.
const IN_PART =
  'The simulator lets a hero of this class strike with their weapon where that does more damage than a spell, which often costs the party fights.';

const CHOICES: Record<string, Record<string, object>> = {
  fighter: {
    weapon: { on: ['main', 'second'] },
    'elven-chain': { base: ['Chain Shirt', 'Chain Mail'] },
  },
  wizard: { weapon: { on: ['main'] }, 'elven-chain': { base: ['Chain Shirt', 'Chain Mail'] } },
  monk: {},
};

const table = (text: string) =>
  text
    .trim()
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()));

function kindsOf(item: string, ending: string) {
  return table(KINDS)
    .filter(([of]) => of === item)
    .map(([, slug, label, rarity, text]) => ({ slug, label, rarity, text: text + ending }));
}

function alsoForOf(slug: string) {
  const line = table(ALSO_FOR).find(([of]) => of === slug);
  return line && { species: [line[1]], items: [line[2]] };
}

function itemOf(line: string[], classSlug: string) {
  const [slug, name, type, rarity, attuned, place, grade, needs, text] = line;
  const otherwise = table(DIFFERS).filter(([of, item]) => of === classSlug && item === slug);
  const said = Object.fromEntries(otherwise.map(([, , part, value]) => [part, value]));
  const playedAs = said['grade'] ?? grade;
  const ending = playedAs === 'partial' ? `. ${IN_PART}` : '';
  const why = said['needs'] ?? needs;
  const kinds = kindsOf(slug, ending);
  const choices = (CHOICES[classSlug] ?? CHOICES['fighter'])[slug];
  const alsoFor = alsoForOf(slug);
  return {
    slug,
    name,
    type,
    rarity,
    attunement: !!attuned,
    fits: !why,
    grade: playedAs,
    text: said['text'] ?? text.replace(/\.$/, ending || '.'),
    ...(place && { place }),
    ...(why && { needs: why }),
    ...(alsoFor && { alsoFor }),
    ...(kinds.length > 0 && { kinds }),
    ...(choices && { choices }),
  };
}

export function itemList(classSlug: string, level: number) {
  const items = table(ITEMS).map((line) => itemOf(line, classSlug));
  return { class: classSlug, level, attunement: 3, items };
}

// item | name | attuned | on
const RANGER_ITEMS = `
weapon-2 | Weapon, +2 |  | second
cloak-of-protection | Cloak of Protection | attuned | 
bracers-of-archery | Bracers of Archery | attuned | 
boots-of-speed | Boots of Speed | attuned | 
`;

// of | name | from | grade | text
const RANGER_ENTRIES = `
item | weapon-2 | user | full | Weapon, +2: +2 to hit and to damage with the Shortsword. A creature does not reckon with the bonus until the weapon has hit it.
item | cloak-of-protection | user | full | Cloak of Protection: +1 to Armor Class and to all saving throws, death saves too.
item | bracers-of-archery | user | full | Bracers of Archery: +2 to damage with the Longbow, and they are proficient with it.
item | boots-of-speed | user | not-played | Boots of Speed: not played yet. The movement it gives is not played.
feature | Spellcasting | standard | not-played | Their spell slots are not played yet, so of their spells only Hunter's Mark is cast.
`;

// item | name | attuned | on
const WIZARD_ITEMS = `
wand-of-the-war-mage-1 | Wand of the War Mage, +1 | attuned | 
headband-of-intellect | Headband of Intellect | attuned | 
bag-of-holding | Bag of Holding |  | 
`;

// of | name | from | grade | text
const WIZARD_ENTRIES = `
item | wand-of-the-war-mage-1 | user | full | Wand of the War Mage, +1: +1 to hit with spells.
item | headband-of-intellect | user | no-effect | Headband of Intellect changes nothing for them: their Intelligence is 20 already.
item | bag-of-holding | user | no-effect | Bag of Holding: it does nothing in a fight.
feature | Spells above level 3 | standard | partial | Their standard list holds no spell above level 3; their higher slots go to lower spells.
`;

function carried(text: string) {
  return table(text).map(([item, name, attuned, on]) => ({
    item,
    name,
    attuned: !!attuned,
    ...(on && { on }),
  }));
}

function entries(text: string) {
  return table(text).map(([of, name, from, grade, said]) => ({
    of,
    name,
    from,
    grade,
    text: said,
  }));
}

/** Two heroes of a fight with items, as the simulator answered; class features cut away. */
export const ITEM_HEROES = {
  ranger: {
    classSlug: 'ranger',
    maxHp: 85,
    ac: 18,
    items: carried(RANGER_ITEMS),
    attacks: [
      { weapon: 'Longbow', toHit: 11, damage: '1d8+7' },
      { weapon: 'Shortsword', toHit: 11, damage: '1d6+7' },
    ],
    notes: [],
    fidelity: {
      tier: 'partial',
      text: 'Weaker than at the table. Missing most: Spellcasting, Weapon Mastery, Defensive Tactics.',
      entries: entries(RANGER_ENTRIES),
    },
  },
  wizard: {
    classSlug: 'wizard',
    maxHp: 65,
    ac: 14,
    items: carried(WIZARD_ITEMS),
    attacks: [{ weapon: 'Dagger', toHit: 5, damage: '1d4+1' }],
    notes: [
      {
        field: 'ac',
        code: 'mage-armor',
        text: 'Mage Armor is cast before the fight: Armor Class 13 plus Dexterity, for one level 1 slot.',
      },
    ],
    fidelity: {
      tier: 'partial',
      text: 'Weaker than at the table. Missing most: Spells above level 3.',
      entries: entries(WIZARD_ENTRIES),
    },
  },
};

const TOO_MANY =
  'a hero can be attuned to 3 items; these need it: Cloak of Protection, Ring of Protection, Stone of Good Luck, Headband of Intellect; leave 1 out';

/** A refusal of a party with items, as the simulator answered. */
export const ITEM_REFUSALS = {
  tooManyAttuned: {
    detail: TOO_MANY,
    status: 422,
    title: 'Unprocessable request',
    type: 'urn:dnd-app-sim:problem:too-many-attuned',
    code: 'too-many-attuned',
    errors: [{ field: 'party[0].items', message: TOO_MANY, code: 'too-many-attuned' }],
  },
};
