import { describe, expect, it } from 'vitest';
import { itemList } from '../../../dev/party.fixture';
import { Hero } from './party.model';
import {
  answersOf,
  findItem,
  forHero,
  itemName,
  ownItemField,
  readItemList,
  wornScores,
  unusedBecause,
  withUsedItems,
} from './party-items';

const list = readItemList(itemList('fighter', 5))!;
const named = (slug: string) => itemName(findItem(list, slug)!);

const pearl = {
  slug: 'pearl-of-power',
  name: 'Pearl of Power',
  fits: false,
  grade: 'not-played',
  needs: 'only a Spellcaster can attune to a Pearl of Power: a hero of a class that casts',
  text: 'Pearl of Power: not played yet. The power it gives is not played.',
};

describe('the list as it stands for a character', () => {
  const hero: Hero = { id: 1, name: 'F', classSlug: 'fighter', role: 'tank', level: 5 };
  const belt = 'belt-of-dwarvenkind';
  const of = (species: string, option?: string, level = 5): Hero => ({
    ...hero,
    level,
    species: { species, ...(option && { option }) },
  });
  const thrower = (who: Hero, from = list) => findItem(forHero(from, who), 'dwarven-thrower')!.item;
  const wand = (who: Hero) => findItem(forHero(list, who), 'wand-of-the-war-mage')!.item;
  const barred = findItem(list, 'dwarven-thrower')!.item;

  it('reads who can attune to an item beside those it fits', () => {
    expect(barred).toMatchObject({ fits: false, alsoFor: { species: ['dwarf'], items: [belt] } });
    expect(findItem(list, 'weapon')!.item).not.toHaveProperty('alsoFor');
    const [empty] = readItemList({ items: [{ slug: 'x', alsoFor: {} }] })!.items;
    expect(empty).not.toHaveProperty('alsoFor');
  });

  it('opens the Dwarven Thrower to a dwarf and to a wearer of the belt, and to nobody else', () => {
    expect(thrower(of('dwarf'))).toMatchObject({ fits: true, needs: undefined });
    expect(thrower({ ...of('human'), items: [{ item: belt }] })).toMatchObject({ fits: true });
    for (const who of [hero, of('elf'), { ...of('human'), items: [{ item: 'bag-of-holding' }] }]) {
      expect(thrower(who)).toBe(barred);
    }
  });

  it('has the thrower in the fight with the belt, and not without it', () => {
    const sent = (items: Hero['items']) =>
      withUsedItems([{ ...of('human'), items }], (who) => forHero(list, who))[0].items;
    const thrown = { item: 'dwarven-thrower' };
    const worn = { item: belt };
    expect(sent([thrown, worn])).toEqual([thrown, worn]);
    expect(sent([thrown])).toEqual([]);
  });

  it('opens nothing where the list does not say who', () => {
    const items = list.items.map((item) => ({ ...item, alsoFor: undefined }));
    const older = { ...list, items };
    const dwarf = { ...of('dwarf'), items: [{ item: belt }] };
    expect(forHero(older, dwarf)).toBe(older);
  });

  it('opens the Wand of the War Mage to whoever casts a spell of their species', () => {
    for (const [species, option, from] of [
      ['elf', 'elven-lineage-high-elf', 5],
      ['tiefling', 'fiendish-legacy-infernal', 3],
      ['tiefling', 'fiendish-legacy-chthonic', 3],
    ] as const) {
      expect(wand(of(species, option, from))).toMatchObject({ fits: true, needs: undefined });
      expect(wand(of(species, option, from - 1)).fits).toBe(false);
    }
    for (const who of [
      hero,
      of('dwarf'),
      of('elf', 'elven-lineage-drow'),
      of('elf', 'elven-lineage-wood-elf', 20),
      of('tiefling', 'fiendish-legacy-abyssal', 20),
    ]) {
      expect(wand(who).fits).toBe(false);
    }
  });

  it('opens every other item for a Spellcaster to the same, graded as the list has it', () => {
    const pearls = readItemList({ items: [pearl] })!;
    const at = (level: number) => {
      const who = of('elf', 'elven-lineage-high-elf', level);
      return findItem(forHero(pearls, who), 'pearl-of-power')!.item;
    };
    const { grade, text } = pearl;
    expect(at(5)).toMatchObject({ fits: true, needs: undefined, grade, text });
    expect(at(4).fits).toBe(false);
  });

  it('has the wand do nothing in a fight for whoever their species opens it to', () => {
    const open = wand(of('elf', 'elven-lineage-high-elf'));
    const said =
      'Wand of the War Mage changes nothing for them: they cast no spell with an attack roll.';
    expect(open).toMatchObject({ grade: 'no-effect', text: said });
    expect(open.kinds.map((kind) => kind.text)).toEqual([said, said, said]);
    expect(wand(hero).grade).toBe('full');
  });

  it('is the same list for all it opens the same to', () => {
    expect(forHero(list, of('elf'))).toBe(list);
    expect(forHero(list, of('dwarf'))).toBe(forHero(list, { ...of('dwarf'), id: 2 }));
    const high = forHero(list, of('elf', 'elven-lineage-high-elf'));
    expect(high).not.toBe(forHero(list, of('dwarf')));
  });
});

describe('the list of magic items', () => {
  it('reads what an item asks and where it can be held or what it can be made of', () => {
    expect(findItem(list, 'wand-of-the-war-mage')!.item).toMatchObject({
      attunement: true,
      fits: false,
      needs: expect.stringContaining('only a Spellcaster'),
    });
    expect(findItem(list, 'weapon')!.item.hands).toEqual(['main', 'second']);
    expect(findItem(list, 'elven-chain')!.item.bases).toEqual(['Chain Shirt', 'Chain Mail']);
    expect(findItem(list, 'bag-of-holding')!.item).toMatchObject({ kinds: [], hands: [] });
  });

  it('names an item with a bonus, one with a kind and one as it stands', () => {
    expect(named('weapon-2')).toBe('Weapon +2');
    expect(named('armor-1')).toBe('Armor +1');
    expect(named('wand-of-the-war-mage-3')).toBe('Wand of the War Mage +3');
    expect(named('belt-of-giant-strength-hill')).toBe('Belt of Giant Strength (Hill Giant)');
    expect(named('cloak-of-protection')).toBe('Cloak of Protection');
  });

  it('takes nothing from a body that is no list, and leaves out what has no slug', () => {
    expect(readItemList(null)).toBeNull();
    expect(readItemList({ items: {} })).toBeNull();
    expect(readItemList({ items: [{ name: 'Nameless' }, 3] })!.items).toEqual([]);
  });
});

describe('the magic items a fight gets', () => {
  const fighter: Hero = { id: 1, name: 'F', classSlug: 'fighter', role: 'tank', level: 5 };
  const monk = readItemList(itemList('monk', 5))!;

  it('says why a class cannot use one, without naming it twice', () => {
    expect(unusedBecause(list, { item: 'holy-avenger' })).toBe(
      'only a Paladin can attune to a Holy Avenger',
    );
    expect(unusedBecause(monk, { item: 'weapon-2' })).toBe(
      'a monk fights with Unarmed Strikes here; a magic weapon does nothing for them',
    );
    expect(unusedBecause(list, { item: 'weapon-2', choices: { on: 'second' } })).toBe('');
    expect(unusedBecause(list, { item: 'cloak-of-protection' })).toBe('');
    const thrower = { slug: 'dwarven-thrower', name: 'Dwarven Thrower', fits: false };
    const named = readItemList({
      items: [{ ...thrower, needs: 'Dwarven Thrower: a species cannot be named yet' }],
    })!;
    expect(unusedBecause(named, { item: 'dwarven-thrower' })).toBe('a species cannot be named yet');
    // A name further on in the reason stays.
    const pearls = readItemList({ items: [pearl] })!;
    expect(unusedBecause(pearls, { item: 'pearl-of-power' })).toBe(pearl.needs);
    // What the list does not know is the simulator's to judge.
    expect(unusedBecause(list, { item: 'nothing' })).toBe('');
    // A hand they do not have is a fault that holds the fight: see item-faults.
    const oneHand = readItemList(itemList('wizard', 1))!;
    expect(unusedBecause(oneHand, { item: 'weapon-1', choices: { on: 'second' } })).toBe('');
  });

  it('counts no score of an item that is not used', () => {
    const picks = [{ item: 'amulet-of-health' }];
    const unfit = {
      ...list,
      items: list.items.map((item) => ({ ...item, fits: false })),
    };
    expect(wornScores(list, picks)).toBe(true);
    expect(wornScores(unfit, picks)).toBe(false);
  });

  it('leaves out of the party what its list says cannot be used', () => {
    const items = [{ item: 'holy-avenger' }, { item: 'cloak-of-protection' }];
    const hero = { ...fighter, items };

    expect(withUsedItems([hero], () => list)[0].items).toEqual([items[1]]);
    expect(withUsedItems([hero], () => null)).toEqual([hero]);
    expect(withUsedItems([fighter], () => list)).toEqual([fighter]);
    expect(withUsedItems([{ ...fighter, items: [items[0]] }], () => list)[0].items).toEqual([]);
  });

  it('counts a refusal by the items of the character, not by those that were sent', () => {
    const items = [{ item: 'holy-avenger' }, { item: 'shield-1' }];
    const hero = { ...fighter, items };
    const [sent] = withUsedItems([hero], () => list);

    expect(ownItemField('party[2].items[0].item', sent, hero)).toBe('party[2].items[1].item');
    expect(ownItemField('party[2].items', sent, hero)).toBe('party[2].items');
    expect(ownItemField('party[2].level', sent, hero)).toBe('party[2].level');
    expect(ownItemField('party[2].items[7]', sent, hero)).toBe('party[2].items[7]');
  });
});

describe('the answer’s word on each pick', () => {
  const report = (slug: string, text: string) => ({ slug, name: slug, grade: 'full', text });

  it('goes by what was sent, in the order in which it was sent', () => {
    const [first, barred, cloak, second] = [
      { item: 'weapon-1' },
      { item: 'holy-avenger' },
      { item: 'cloak-of-protection' },
      { item: 'weapon-1', choices: { on: 'second' as const } },
    ];
    const answers = answersOf(
      list,
      [first, barred, cloak, second],
      [
        report('weapon-1', 'One.'),
        report('cloak-of-protection', 'Two.'),
        report('weapon-1', 'Three.'),
      ],
    );
    expect([first, barred, cloak, second].map((pick) => answers.get(pick)?.text)).toEqual([
      'One.',
      undefined,
      'Two.',
      'Three.',
    ]);
  });

  it('gives an item that was not sent no word, though the answer names it', () => {
    const unsent = { item: 'holy-avenger' };
    const sent = { item: 'weapon-1' };
    const reports = [report('holy-avenger', 'None.'), report('weapon-1', 'One.')];
    const answers = answersOf(list, [unsent, sent], reports);
    expect([answers.get(unsent), answers.get(sent)?.text]).toEqual([undefined, 'One.']);
  });
});
