import { describe, expect, it } from 'vitest';
import { itemList } from '../../dev/party.fixture';
import { findItem, gradeMark, changesScore, saidOf, readItemList } from '../core/party/party-items';
import { Hero, ItemPick } from '../core/party/party.model';
import type { Know } from './hero-parts';
import { barred, freeHand, handFault, handWays, itemClashes } from './item-faults';
import { itemsPart } from './items-part';

const list = readItemList(itemList('fighter', 5))!;
const hero: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const carrying = (...slugs: string[]): Hero => ({
  ...hero,
  items: slugs.map((item) => ({ item })),
});
const know = {
  items: { listOf: () => list, item: (slug: string) => findItem(list, slug) },
} as unknown as Know;
const unloaded = { items: { listOf: () => null, item: () => undefined } } as unknown as Know;
const item = (slug: string) => findItem(list, slug)!.item;
const issues = (who: Hero) => itemsPart.issues(who, know).map((i) => [i.text, i.blocks, i.field]);

describe('the row of the magic items', () => {
  it('offers to choose where there is none, and names the picks, three at most', () => {
    expect(itemsPart.line(hero, know)).toEqual({ text: 'None', yours: false, act: 'Choose' });
    expect(itemsPart.line(carrying('armor-2'), know)).toEqual({
      text: 'Armor +2',
      yours: true,
      short: 'Armor +2',
    });
    const four = carrying('armor-2', 'cloak-of-protection', 'elven-chain', 'bag-of-holding');
    expect(itemsPart.line(four, know)).toEqual({
      text: 'Armor +2, Cloak of Protection, Elven Chain and 1 more',
      yours: true,
      short: '4 magic items',
    });
  });

  it('names an item by its slug until a list is there, and finds no fault', () => {
    expect(itemsPart.line(carrying('cloak-of-protection'), unloaded).text).toBe(
      'Cloak of Protection',
    );
    expect(itemsPart.issues(carrying('cloak-of-protection'), unloaded)).toEqual([]);
  });

  it('counts the picks that the simulator does not play', () => {
    const picked = carrying('boots-of-speed', 'cloak-of-protection');
    expect(itemsPart.notPlayed!(picked, know)).toEqual({ n: 1, of: 2 });
  });

  it('holds the fight for more attunement than they have, and for two in one place', () => {
    const four = carrying(
      'cloak-of-protection',
      'ring-of-protection',
      'amulet-of-health',
      'stone-of-good-luck',
    );
    expect(issues(four)).toEqual([
      ['4 items need attunement, and they can attune to 3.', true, 'items-1'],
    ]);
    expect(issues(carrying('cloak-of-protection', 'cloak-of-displacement'))).toEqual([
      [
        'They already wear a cloak: Cloak of Protection. Take Cloak of Displacement off.',
        true,
        'item-1-1',
      ],
    ]);
    expect(issues(carrying('bag-of-holding', 'bag-of-holding'))).toEqual([
      ['Bag of Holding is picked twice. Take one off.', true, 'item-1-1'],
    ]);
  });

  it('only says of what is not used that it is not, and of what is unknown that it stops', () => {
    expect(issues(carrying('holy-avenger'))).toEqual([
      ['Holy Avenger is not used: only a Paladin can attune to a Holy Avenger.', false, 'item-1-0'],
    ]);
    expect(issues(carrying('wand-of-nothing'))).toEqual([
      ['Wand of Nothing is not a magic item the simulator knows.', true, 'item-1-0'],
    ]);
  });

  it('lets them have several Ioun Stones, and counts each toward attunement', () => {
    const two = carrying('ioun-stone', 'ioun-stone');
    expect(issues(two)).toEqual([]);
    expect(barred(two, list, two.items!, item('ioun-stone'))).toBe('');
    expect(issues(carrying('ioun-stone', 'ioun-stone', 'ioun-stone', 'ioun-stone'))).toEqual([
      ['4 items need attunement, and they can attune to 3.', true, 'items-1'],
    ]);
  });

  it('says of the same item in one place that it is picked twice', () => {
    expect(issues(carrying('boots-of-speed', 'boots-of-speed'))).toEqual([
      ['Boots of Speed is picked twice. Take one off.', true, 'item-1-1'],
    ]);
  });

  it('counts attunement by the number of the list', () => {
    const thief = readItemList({ ...itemList('fighter', 13), attunement: 4 })!;
    const knows = {
      items: { listOf: () => thief, item: (slug: string) => findItem(thief, slug) },
    } as unknown as Know;
    const four = [
      'cloak-of-protection',
      'ring-of-protection',
      'amulet-of-health',
      'stone-of-good-luck',
    ];
    expect(itemsPart.issues(carrying(...four), knows)).toEqual([]);
    expect(itemsPart.issues(carrying(...four, 'ioun-stone'), knows).map((i) => i.text)).toEqual([
      '5 items need attunement, and they can attune to 4.',
    ]);
  });

  it('holds the fight for more items than the request takes', () => {
    const tooMany = 'A character has at most 20 magic items. Take 1 off.';
    const many = (n: number) => carrying(...Array.from({ length: n }, () => 'bag-of-holding'));
    expect(issues(many(21))).toContainEqual([tooMany, true, 'items-1']);
    expect(issues(many(20)).map(([, , field]) => field)).not.toContain('items-1');
  });

  it('holds the fight for a kept pick with a choice that the list does not offer', () => {
    const odd: ItemPick[] = [
      { item: 'weapon' },
      { item: 'belt-of-giant-strength' },
      { item: 'cloak-of-protection', choices: { base: 'Chain Mail' } },
      { item: 'elven-chain', choices: { base: 'Plate Armor' } },
      { item: 'bag-of-holding', choices: { on: 'second' } },
    ];
    for (const pick of odd) {
      expect(issues({ ...hero, items: [pick] })).toEqual([
        [expect.stringContaining('was kept with a choice'), true, 'item-1-0'],
      ]);
    }
    const offered: ItemPick = { item: 'elven-chain', choices: { base: 'Chain Mail' } };
    expect(issues({ ...hero, items: [offered] })).toEqual([]);
  });

  it('leads a refusal to the row of its item, and the rest to the items', () => {
    expect(itemsPart.control!(carrying('armor-1'), 'items[0].choices.base')).toBe('item-1-0');
    expect(itemsPart.control!(carrying('armor-1'), 'items')).toBe('items-1');
  });

  it('says each change in words, and takes all off', () => {
    const one = carrying('armor-1');
    const two = carrying('armor-1', 'ring-of-protection');
    expect(itemsPart.said(hero, one, know)).toBe('Armor +1 is added.');
    expect(itemsPart.said(two, { ...hero, items: [two.items![0]] }, know)).toBe(
      'Ring of Protection is taken off.',
    );
    expect(itemsPart.said(one, hero, know)).toBe('Armor +1 is taken off.');
    const three = carrying('armor-1', 'ring-of-protection', 'bag-of-holding');
    const ends = [three.items![0], three.items![2]];
    expect(itemsPart.said(three, { ...hero, items: ends }, know)).toBe(
      'Ring of Protection is taken off.',
    );
    expect(itemsPart.said(two, hero, know)).toBe('All magic items are taken off.');
    expect(itemsPart.said(one, carrying('armor-2'), know)).toBe('Armor +1 is changed.');
    expect(itemsPart.back!.apply(two)).toEqual({ items: undefined });
  });
});

describe('what cannot be had together', () => {
  const picks = (...list: ItemPick[]) => list;
  // A fighter with a bow carries a sword beside it; one with a sword and shield does not.
  const archer: Hero = { ...hero, weapon: 'Longbow' };

  it('takes a weapon to the hand that is free, and none when both hold one', () => {
    const main = { item: 'weapon-1' };
    const second: ItemPick = { item: 'weapon-1', choices: { on: 'second' } };
    expect(freeHand(archer, list, [], item('weapon'))).toBe('main');
    expect(freeHand(archer, list, picks(main), item('weapon'))).toBe('second');
    expect(freeHand(archer, list, picks(main, second), item('weapon'))).toBeNull();
    expect(freeHand(hero, list, picks(main), item('weapon'))).toBeNull();
    expect(barred(hero, list, picks(main), item('weapon'))).toBe('They carry no second weapon');
    expect(barred(archer, list, picks(main), item('weapon'))).toBe('');
    expect(itemClashes(list, picks(main, second)).size).toBe(0);
    expect([...itemClashes(list, picks(main, main))]).toEqual([
      [1, 'They already hold a magic weapon: Weapon +1'],
    ]);
    expect(barred(archer, list, picks(main, second), item('weapon'))).toBe(
      'They already hold a magic weapon: Weapon +1 and Weapon +1',
    );
  });

  it('gives no place to a weapon that is not played, and one to each other thing', () => {
    expect(barred(hero, list, picks({ item: 'weapon-1' }), item('flame-tongue'))).toBe('');
    expect(barred(hero, list, picks({ item: 'flame-tongue' }), item('weapon'))).toBe('');
    expect(barred(hero, list, picks({ item: 'animated-shield' }), item('shield'))).toBe(
      'They already carry a shield: Animated Shield',
    );
    expect(barred(hero, list, picks({ item: 'armor-1' }), item('elven-chain'))).toBe(
      'They already wear armor: Armor +1',
    );
  });

  it('counts no attunement for what is not used', () => {
    const three = picks(
      { item: 'holy-avenger' },
      { item: 'ring-of-protection' },
      { item: 'amulet-of-health' },
    );
    expect(barred(hero, list, three, item('cloak-of-protection'))).toBe('');
  });
});

describe('a played weapon without a bonus', () => {
  // None of the sample's is played: the Flame Tongue of a later simulator.
  const listed = itemList('fighter', 5);
  const played = readItemList({
    ...listed,
    items: listed.items.map((entry) =>
      entry.slug === 'flame-tongue' ? { ...entry, grade: 'full' } : entry,
    ),
  })!;

  it('is not held twice, though two bonus weapons are', () => {
    const twice = [{ item: 'flame-tongue' }, { item: 'flame-tongue' }];
    expect([...itemClashes(played, twice)]).toEqual([[1, 'already taken']]);
  });
});

describe('what their hands do not allow', () => {
  const shield = { item: 'shield-1' };
  const beside: ItemPick = { item: 'weapon-1', choices: { on: 'second' } };
  const fault = (who: Hero, pick: ItemPick, ...others: ItemPick[]) =>
    handFault(who, list, [...others, pick], pick, 'It');
  const ways = (who: Hero, pick: ItemPick) => handWays(who, list, [pick], pick);

  it('holds the fight for a shield with a weapon that takes both hands', () => {
    expect(issues({ ...carrying('shield-1'), weapon: 'Longbow' })).toEqual([
      [
        'The Longbow needs both hands. Take Shield +1 off, or choose another weapon.',
        true,
        'item-1-0',
      ],
    ]);
    expect(fault({ ...hero, role: 'sustained-dps' }, shield)).toBe(
      'The role’s weapon needs both hands. Take It off, or choose another weapon or role.',
    );
    expect(fault(hero, shield)).toBe('');
    expect(fault({ ...hero, weapon: 'Rapier' }, shield)).toBe('');
  });

  it('holds it for a magic second weapon where they carry none', () => {
    expect(issues({ ...hero, items: [beside] })).toEqual([
      [
        'They carry no second weapon. Set Weapon +1 to “Main weapon”, or take it off.',
        true,
        'item-1-0',
      ],
    ]);
    // With the main hand taken there is nowhere else for it to go.
    expect(fault(hero, beside, { item: 'weapon-1' })).toBe(
      'They carry no second weapon. Take It off.',
    );
    expect(fault({ ...hero, weapon: 'Longbow' }, beside)).toBe('');
    expect(fault(hero, { item: 'weapon-1' })).toBe('');
  });

  it('counts the second weapon out where a magic shield takes the hand', () => {
    const ranger: Hero = { ...hero, classSlug: 'ranger', weapon: 'Longsword' };
    const sustained: Hero = { ...ranger, role: 'sustained-dps' };
    expect(fault(sustained, beside)).toBe('');
    expect(fault(sustained, beside, shield, { item: 'weapon-1' })).toBe(
      'With a shield they carry no second weapon. Take It off.',
    );
    // A shield that the simulator does not play takes no hand.
    expect(fault(sustained, beside, { item: 'animated-shield' })).toBe('');
  });

  it('says nothing of an item that is not sent', () => {
    const wizard = readItemList(itemList('wizard', 5))!;
    const who: Hero = { ...hero, classSlug: 'wizard', role: 'controller', weapon: 'Longbow' };
    expect(handFault(who, wizard, [shield], shield, 'It')).toBe('');
  });

  it('points to another weapon or role only where one would do', () => {
    expect(ways({ ...hero, weapon: 'Greatsword' }, shield)).toEqual({ weapon: true, role: false });
    expect(ways({ ...hero, role: 'sustained-dps' }, shield)).toEqual({ weapon: true, role: true });
    expect(ways(hero, beside)).toEqual({ weapon: true, role: false });
    expect(ways({ ...hero, classSlug: 'barbarian' }, beside)).toEqual({
      weapon: false,
      role: false,
    });
  });
});

describe('the words of the list', () => {
  it('stand without the name, and mark how far an item is played', () => {
    expect(saidOf(item('stone-of-good-luck'), item('stone-of-good-luck').text)).toBe(
      '+1 to saving throws, Initiative and to breaking free from a grip.',
    );
    expect(saidOf(item('boots-of-speed'), item('boots-of-speed').text)).toBe(
      'The movement it gives is not played.',
    );
    expect(saidOf(item('bracers-of-defense'), item('bracers-of-defense').text)).toBe(
      'Bracers of Defense changes nothing for them: they wear armor.',
    );
    expect(['full', 'partial', 'not-played', 'no-effect'].map(gradeMark)).toEqual([
      '',
      'Partly played',
      'Not played yet',
      'No effect in a fight',
    ]);
  });

  it('say which items set or raise a score', () => {
    const raising = list.items.filter(changesScore).map((i) => i.slug);
    expect(raising).toEqual([
      'amulet-of-health',
      'belt-of-giant-strength',
      'gauntlets-of-ogre-power',
      'headband-of-intellect',
      'manual-of-bodily-health',
    ]);
  });
});
