import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { itemList } from '../../dev/party.fixture';
import { ITEM_HEROES } from '../../dev/party-items.fixture';
import { ITEMS_URL } from '../core/party/item-lists';
import { MAX_ITEMS } from '../core/party/party-items';
import { Hero, ItemPick } from '../core/party/party.model';
import { PartId } from './hero-parts';
import { ItemChoice } from './item-choice';

const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const wizard: Hero = { ...fighter, classSlug: 'wizard', role: 'controller' };
const carrying = (...items: (string | ItemPick)[]): Hero => ({
  ...fighter,
  items: items.map((item) => (typeof item === 'string' ? { item } : item)),
});

describe('choosing magic items', () => {
  let fixture: ComponentFixture<ItemChoice>;
  let http: HttpTestingController;
  let page: HTMLElement;
  let hero: Hero;
  let changes: Partial<Hero>[];
  let wanted: PartId[];

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const all = (selector: string) => [...page.querySelectorAll<HTMLElement>(selector)];
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const click = (selector: string) => {
    find(selector).click();
    fixture.detectChanges();
  };
  const option = (value: string) => `.pick[data-value="${value}"]`;
  const names = () => all('.pick > span:first-child').map(clean);
  const rows = () => all('.item__name').map(clean);
  const choose = (selector: string, value: string) => {
    const select = find<HTMLSelectElement>(selector);
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const type = (text: string) => {
    const box = find<HTMLInputElement>('app-search-box input');
    box.value = text;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  // What the page does with each change.
  const set = (next: Hero) => {
    hero = next;
    fixture.componentRef.setInput('hero', next);
    fixture.detectChanges();
  };
  const serve = () => {
    for (const request of http.match((r) => r.url === ITEMS_URL)) {
      const { params } = request.request;
      request.flush(itemList(params.get('class')!, Number(params.get('level'))));
    }
    fixture.detectChanges();
  };
  const show = (who: Hero) => {
    fixture = TestBed.createComponent(ItemChoice);
    page = fixture.nativeElement;
    changes = [];
    wanted = [];
    fixture.componentInstance.changed.subscribe((change) => {
      changes.push(change);
      set({ ...hero, ...change });
    });
    fixture.componentInstance.partWanted.subscribe((part) => wanted.push(part));
    set(who);
  };
  const open = (who: Hero = fighter) => {
    show(who);
    serve();
    click('.add');
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('offers a dwarf the thrower that only a dwarf attunes to, and nobody else', () => {
    const list = itemList('fighter', 5);
    const alsoFor = { species: ['dwarf'], items: [] };
    const thrower = { slug: 'dwarven-thrower', fits: false, needs: 'a dwarf', alsoFor };
    for (const species of ['dwarf', 'elf']) {
      show({ ...fighter, species: { species } });
      for (const request of http.match((r) => r.url === ITEMS_URL)) {
        request.flush({ ...list, items: [thrower] });
      }
      fixture.detectChanges();
      click('.add');
      const barred = find(option('dwarven-thrower')).getAttribute('aria-disabled');
      expect(barred).toBe(species === 'dwarf' ? null : 'true');
    }
  });

  it('asks for the list, says how many are attuned, and keeps the choice closed', () => {
    show(fighter);
    expect(page.querySelector('app-skeleton')).toBeTruthy();
    expect(clean(find('.items__news'))).toBe('Looking for magic items.');
    serve();
    expect(clean(find('.items__news'))).toBe('23 items to choose from.');
    expect(find('.attuned').getAttribute('role')).toBe('status');
    expect(clean(find('.attuned'))).toBe('0 of 3 attuned');
    expect(find('.add').getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelector('app-pick-list')).toBeNull();
    expect(page.querySelector('.easier')).toBeNull();
  });

  it('says when the list did not load, and asks again', () => {
    show(fighter);
    http.expectOne((r) => r.url === ITEMS_URL).error(new ProgressEvent('offline'));
    fixture.detectChanges();
    expect(clean(find('app-load-error'))).toContain('The list of magic items did not load');
    click('app-load-error button');
    serve();
    expect(clean(find('.attuned'))).toBe('0 of 3 attuned');
  });

  it('shows what is played, and renders the other two groups when they are opened', () => {
    open();
    expect(all('app-pick-list h4').map(clean)).toEqual(['Played']);
    expect(names()).toContain('Cloak of Protection');
    expect(names()).not.toContain('Bag of Holding');
    expect(names()).not.toContain('Boots of Speed');
    const [nothing, later] = all('app-pick-list .behind');
    expect(clean(nothing)).toBe('Show the 2 items that do nothing in a fight');
    expect(clean(later)).toBe('Show the 8 items the simulator does not play yet');
    expect(nothing.getAttribute('aria-expanded')).toBe('false');
    nothing.click();
    fixture.detectChanges();
    expect(names()).toContain('Bag of Holding');
    expect(clean(all('app-pick-list .behind')[0])).toBe(
      'Hide the 2 items that do nothing in a fight',
    );
    all('app-pick-list .behind')[1].click();
    fixture.detectChanges();
    expect(names()).toContain('Boots of Speed');
    expect(clean(find(option('boots-of-speed')))).toContain('Not played yet. Needs attunement');
    all('app-pick-list .behind')[0].click();
    fixture.detectChanges();
    expect(names()).not.toContain('Bag of Holding');
  });

  it('heads the groups of the list, so that no level of heading is left out', () => {
    open();
    expect(all('h3, h4').map((h) => `${h.tagName} ${clean(h)}`)).toEqual([
      'H3 Magic items to add',
      'H4 Played',
    ]);
  });

  it('searches names and texts in every group, and says how many it found', async () => {
    open();
    type('saving throws');
    await new Promise((done) => setTimeout(done, 700));
    fixture.detectChanges();
    expect(names()).toEqual([
      'Cloak of Protection',
      'Ring of Protection',
      'Stone of Good Luck (Luckstone)',
    ]);
    expect(clean(find('app-pick-list [role="status"]'))).toBe('3 magic items found.');
    type('nothing in a fight');
    expect(names()).toEqual(['Bag of Holding']);
    // A kind is searched with its item.
    type('storm giant');
    expect(names()).toEqual(['Belt of Giant Strength']);
    type('zzz');
    expect(clean(find('app-pick-list p.hint'))).toBe('No item with those words.');
  });

  it('takes the words of a search in any order, and shows the number found', async () => {
    const found = () => find('app-pick-list [role="status"]');
    const settle = async () => {
      await new Promise((done) => setTimeout(done, 700));
      fixture.detectChanges();
    };
    open();
    type('giant  belt');
    expect(names()).toEqual(['Belt of Giant Strength']);
    await settle();
    expect(clean(found())).toBe('1 magic item found.');
    expect(found().classList).not.toContain('visually-hidden');
    type('giant cloak');
    expect(names()).toEqual([]);
    await settle();
    // That nothing was found stands where the list would be, and is not shown twice.
    expect(found().classList).toContain('visually-hidden');
  });

  it('puts the focus on the way to add another after one is added or removed', async () => {
    open();
    click(option('cloak-of-protection'));
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('add-item-1');
    (document.activeElement as HTMLElement).blur();
    click('.item__remove');
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('add-item-1');
  });

  it('puts what they cannot use at the end, and opens no kinds of it', () => {
    open(wizard);
    const greyed = all('app-pick-list h4 + ul')[0];
    const flags = [...greyed.children].map((row) => !!row.querySelector('.barred'));
    expect(flags).toContain(true);
    expect(flags.slice(flags.indexOf(true))).not.toContain(false);
    const armor = find(option('armor'));
    expect(armor.getAttribute('aria-disabled')).toBe('true');
    expect(armor.getAttribute('aria-expanded')).toBeNull();
    armor.click();
    fixture.detectChanges();
    expect(page.querySelector(option('armor-1'))).toBeNull();
  });

  it('closes the open list for another character, and for another class', () => {
    open();
    set({ ...hero, id: 2 });
    expect(page.querySelector('app-pick-list')).toBeNull();
    click('.add');
    set({ ...hero, id: 2, classSlug: 'wizard' });
    serve();
    expect(page.querySelector('app-pick-list')).toBeNull();
  });

  it('opens the kinds of an item with their rarity, and adds the one taken', () => {
    open();
    const armor = find(option('armor'));
    expect(armor.getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelector(option('armor-1'))).toBeNull();
    armor.click();
    fixture.detectChanges();
    expect(find(option('armor')).getAttribute('aria-expanded')).toBe('true');
    expect(clean(find(`${option('armor-2')} > span:first-child`))).toBe('+2, very rare');
    click(option('armor-2'));
    expect(changes).toEqual([{ items: [{ item: 'armor-2' }] }]);
    expect(rows()).toEqual(['Armor +2']);
    expect(clean(find('.item__text'))).toBe('+2 to Armor Class.');
    expect(page.querySelector('app-pick-list')).toBeNull();
    expect(clean(find('.easier'))).toBe(
      'The ready-made fights are made for heroes without magic items. With items they are easier.',
    );
    choose('.item select', 'armor-3');
    expect(hero.items).toEqual([{ item: 'armor-3' }]);
  });

  it('says what a belt costs a wizard before the pick and beside it', () => {
    const warning = 'which often costs the party fights.';
    open(wizard);
    expect(clean(find(option('belt-of-giant-strength')))).toContain('Partly played');
    expect(clean(find(option('belt-of-giant-strength')))).toContain(warning);
    click(option('belt-of-giant-strength'));
    // The warning stands on the item, and not on each of its kinds again.
    expect(clean(find(option('belt-of-giant-strength-hill')))).not.toContain(warning);
    expect(clean(find(option('belt-of-giant-strength-hill')))).toContain('Strength 21.');
    click(option('belt-of-giant-strength-hill'));
    expect(clean(find('.item__mark'))).toBe('Partly played');
    expect(clean(find('.item__text'))).toContain(warning);
  });

  it('counts attunement, and offers no fourth item to attune to', () => {
    open(carrying('cloak-of-protection', 'ring-of-protection', 'amulet-of-health'));
    expect(clean(find('.attuned'))).toBe('3 of 3 attuned');
    const stone = find(option('stone-of-good-luck'));
    expect(stone.getAttribute('aria-disabled')).toBe('true');
    expect(clean(stone)).toContain('3 of 3 attuned');
    stone.click();
    expect(changes).toEqual([]);
    // What needs none is still to be had.
    expect(find(option('manual-of-bodily-health')).getAttribute('aria-disabled')).toBeNull();
    click('.item__remove');
    expect(clean(find('.attuned'))).toBe('2 of 3 attuned');
    expect(rows()).toEqual(['Ring of Protection', 'Amulet of Health']);
  });

  it('bars a second item in the same place, the same one twice, and what they cannot use', () => {
    open(carrying('cloak-of-protection', 'ring-of-protection'));
    all('app-pick-list .behind')[1].click();
    fixture.detectChanges();
    const why = (value: string) => clean(find(`${option(value)} .barred`));
    expect(why('cloak-of-displacement')).toBe(', They already wear a cloak: Cloak of Protection');
    expect(why('ring-of-protection')).toBe(', already taken');
    expect(why('holy-avenger')).toBe(', only a Paladin can attune to a Holy Avenger');
  });

  it('takes a second magic weapon to the free hand, and offers no third', () => {
    open({ ...carrying('weapon-1'), weapon: 'Longbow' });
    click(option('weapon'));
    click(option('weapon-1'));
    expect(hero.items).toEqual([
      { item: 'weapon-1' },
      { item: 'weapon-1', choices: { on: 'second' } },
    ]);
    expect(all('.item select.hand').map((s) => (s as HTMLSelectElement).value)).toEqual([
      'main',
      'second',
    ]);
    expect(clean(find('.learns'))).toBe('A monster learns of a magic weapon when it is hit by it.');
    click('.add');
    expect(clean(find(`${option('weapon')} .barred`))).toContain(
      'They already hold a magic weapon: Weapon +1',
    );
  });

  it('asks which weapon where they carry two, and says nothing while that is fine', () => {
    show({ ...carrying('weapon-1'), weapon: 'Longbow' });
    serve();
    expect(all('.item select.hand option').map(clean)).toEqual([
      'Main weapon',
      'The one they carry beside it',
    ]);
    choose('select.hand', 'second');
    expect(hero.items).toEqual([{ item: 'weapon-1', choices: { on: 'second' } }]);
    expect(all('.faults li, .to-weapon, .to-role')).toEqual([]);
    choose('select.hand', 'main');
    expect(hero.items).toEqual([{ item: 'weapon-1' }]);
  });

  it('offers no second hand where they carry no second weapon', () => {
    open(carrying('weapon-1'));
    expect(page.querySelector('select.hand')).toBeNull();
    expect(clean(find(`${option('weapon')} .barred`))).toBe(', They carry no second weapon');
    click(option('weapon'));
    expect(changes).toEqual([]);
  });

  it('says at a pick left in the second hand why it cannot stay, with the ways out', () => {
    show(carrying({ item: 'weapon-1', choices: { on: 'second' } }));
    serve();
    expect(all('.item .faults li').map(clean)).toEqual([
      'They carry no second weapon. Set Weapon +1 to “Main weapon”, or take it off.',
    ]);
    expect(clean(find('.to-weapon'))).toBe('Choose the weapon');
    expect(page.querySelector('.to-role')).toBeNull();
    click('.to-weapon');
    expect(wanted).toEqual(['weapon']);
    choose('select.hand', 'main');
    expect(hero.items).toEqual([{ item: 'weapon-1' }]);
    expect(all('.faults li, select.hand, .to-weapon')).toEqual([]);
  });

  it('says at a shield that the weapon takes both hands, with the ways out', () => {
    show({ ...carrying('shield-1'), weapon: 'Greatsword' });
    serve();
    expect(all('.item .faults li').map(clean)).toEqual([
      'The Greatsword needs both hands. Take Shield +1 off, or choose another weapon.',
    ]);
    expect(clean(find('.to-weapon'))).toBe('Change the weapon');
    expect(page.querySelector('.to-role')).toBeNull();
    click('.to-weapon');
    // By the role it is the role that says which weapon.
    set({ ...carrying('shield-1'), role: 'sustained-dps' });
    expect(clean(find('.to-weapon'))).toBe('Choose the weapon');
    expect(clean(find('.to-role'))).toBe('Change the role');
    click('.to-role');
    expect(wanted).toEqual(['weapon', 'basics']);
    set(carrying('shield-1'));
    expect(all('.faults li, .to-weapon, .to-role')).toEqual([]);
  });

  it('asks what armor Elven Chain is, and leaves it to the rules first', () => {
    show(carrying('elven-chain'));
    serve();
    expect(all('select.base option').map(clean)).toEqual([
      'By the rules',
      'Chain Shirt',
      'Chain Mail',
    ]);
    choose('select.base', 'Chain Mail');
    expect(hero.items).toEqual([{ item: 'elven-chain', choices: { base: 'Chain Mail' } }]);
    choose('select.base', '');
    expect(hero.items).toEqual([{ item: 'elven-chain' }]);
  });

  it('keeps the items of another class and names those that no longer fit', () => {
    show(carrying('armor-1', 'ring-of-protection'));
    serve();
    expect(page.querySelector('.item__unused')).toBeNull();
    set({ ...hero, classSlug: 'wizard' });
    serve();
    expect(rows()).toEqual(['Armor +1', 'Ring of Protection']);
    expect(clean(find('.item__unused'))).toBe(
      'Not used: a wizard wears no armor here, so Armor has nothing to sit on.',
    );
    // What is not used takes no attunement and no place.
    expect(clean(find('.attuned'))).toBe('1 of 3 attuned');
  });

  it('keeps an item it does not know by its name, to be taken off', () => {
    show(carrying('wand-of-nothing'));
    serve();
    expect(rows()).toEqual(['Wand of Nothing']);
    expect(clean(find('.faults'))).toBe('Wand of Nothing is not a magic item the simulator knows.');
    click('.item__remove');
    expect(changes).toEqual([{ items: undefined }]);
  });

  it('shows what was refused at the item, once', () => {
    show(carrying('cloak-of-protection', 'ring-of-protection'));
    serve();
    fixture.componentRef.setInput('reported', [
      { field: 'party[0].items[1].item', message: 'the ring has no place' },
      { field: 'party[0].items', message: 'too much at once' },
    ]);
    fixture.detectChanges();
    expect(clean(find('#item-1-1 .faults'))).toBe('the ring has no place');
    expect(find('#item-1-1').getAttribute('aria-describedby')).toBe('item-1-1-faults');
    expect(page.querySelector('#item-1-0 .faults')).toBeNull();
    expect(clean(find('#items-1-faults'))).toBe('too much at once');

    // The page's own words and the simulator's, which end without a full stop.
    set(carrying('wand-of-nothing'));
    fixture.componentRef.setInput('reported', [
      {
        field: 'party[0].items[0].item',
        message: 'Wand of Nothing is not a magic item the simulator knows',
      },
    ]);
    fixture.detectChanges();
    expect(all('#item-1-0 .faults li')).toHaveLength(1);
  });

  it('offers no more than the request takes', () => {
    show(carrying(...Array.from({ length: MAX_ITEMS }, () => 'bag-of-holding')));
    serve();
    expect(page.querySelector('.add')).toBeNull();
    expect(all('.items > p.hint').map(clean)).toContain(`At most ${MAX_ITEMS} items can be named.`);
  });
});

describe('magic items after a fight', () => {
  let fixture: ComponentFixture<ItemChoice>;

  const items = ITEM_HEROES.wizard.items.map(({ item }) => ({ item }));
  const hero: Hero = { ...wizard, level: 5, items };
  const reports = ITEM_HEROES.wizard.fidelity.entries
    .filter((entry) => entry.of === 'item')
    .map(({ name, grade, text }) => ({
      slug: name,
      name: ITEM_HEROES.wizard.items.find((sent) => sent.item === name)!.name,
      grade,
      text,
    }));
  const rows = () =>
    [...fixture.nativeElement.querySelectorAll('.item')].map((row: Element) => ({
      mark: row.querySelector('.item__mark')?.textContent!.trim(),
      text: row.querySelector('.item__text')!.textContent!.trim(),
    }));
  const show = (answered: typeof reports) => {
    fixture.componentRef.setInput('answered', answered);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(ItemChoice);
    fixture.componentRef.setInput('hero', hero);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url === ITEMS_URL).flush(itemList('wizard', 5));
    fixture.detectChanges();
  });

  it('gives the grade and the words of the answer, without the name, then the list’s again', () => {
    const listed = rows();
    expect(listed[1].mark).toBeUndefined();

    show(reports);
    expect(rows()[0]).toEqual({ mark: undefined, text: '+1 to hit with spells.' });
    // The simulator found that it changes nothing for this hero.
    expect(rows()[1]).toEqual({
      mark: 'No effect in a fight',
      text: 'Headband of Intellect changes nothing for them: their Intelligence is 20 already.',
    });
    expect(rows()[2].text).toBe('It does nothing in a fight.');

    show([]);
    expect(rows()).toEqual(listed);
  });
});
