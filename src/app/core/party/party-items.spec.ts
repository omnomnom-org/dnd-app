import { describe, expect, it } from 'vitest';
import { itemList } from '../../../dev/party.fixture';
import { findItem, itemName, readItemList } from './party-items';

const list = readItemList(itemList('fighter', 5))!;
const named = (slug: string) => itemName(findItem(list, slug)!);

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
