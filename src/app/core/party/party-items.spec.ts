import { describe, expect, it } from 'vitest';
import { itemList } from '../../../dev/party.fixture';
import { Hero } from './party.model';
import {
  answersOf,
  findItem,
  forSpecies,
  itemName,
  ownItemField,
  readItemList,
  wornScores,
  unusedBecause,
  withUsedItems,
} from './party-items';

const list = readItemList(itemList('fighter', 5))!;
const named = (slug: string) => itemName(findItem(list, slug)!);

describe('the list as it stands for a species', () => {
  // As the simulator lists it for a class, without a word on the species.
  const needs = 'only a dwarf or a wearer of the Belt of Dwarvenkind can attune to it';
  const thrown = { ...list.items[0], slug: 'dwarven-thrower', fits: false, needs };
  const asked = { ...list, items: [...list.items, thrown] };
  const thrower = (species?: string) =>
    findItem(forSpecies(asked, species), 'dwarven-thrower')!.item;

  it('lets a dwarf attune to the Dwarven Thrower, and nobody else', () => {
    expect(thrower('dwarf')).toMatchObject({ fits: true, needs: undefined });
    for (const species of [undefined, 'elf']) expect(thrower(species)).toBe(thrown);
  });

  it('is the same list for whoever it changes nothing', () => {
    expect(forSpecies(asked, 'elf')).toBe(asked);
    expect(forSpecies(asked, 'dwarf')).toBe(forSpecies(asked, 'dwarf'));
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
