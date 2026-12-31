import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { itemList } from '../../../dev/party.fixture';
import { ItemLists } from './item-lists';
import { Hero } from './party.model';

// What it shares with the spell lists (failures, asking again) is tested there.
describe('ItemLists', () => {
  let lists: ItemLists;
  let http: HttpTestingController;
  const asked = () => http.match(() => true);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    lists = TestBed.inject(ItemLists);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('has the list as it stands for the species and the items of the character', () => {
    lists.want('fighter', 5);
    const list = itemList('fighter', 5);
    const belt = 'belt-of-dwarvenkind';
    const alsoFor = { species: ['dwarf'], items: [belt] };
    const thrown = { slug: 'dwarven-thrower', fits: false, needs: 'a dwarf', alsoFor };
    asked()[0].flush({ ...list, items: [thrown, { slug: belt, fits: true }] });
    const hero: Hero = { id: 1, name: 'A', classSlug: 'fighter', role: 'tank', level: 5 };
    const fits = (more: Partial<Hero>) => lists.listOf({ ...hero, ...more })!.items[0].fits;
    const species = (slug: string) => fits({ species: { species: slug } });
    expect([fits({}), species('elf'), species('dwarf')]).toEqual([false, false, true]);
    expect(fits({ items: [{ item: belt }] })).toBe(true);
  });

  it('asks once for each class and level and keeps each answer under what was asked', () => {
    lists.want('fighter', 5);
    lists.want('fighter', 5);
    lists.want('monk', 5);
    const [first, second] = asked();
    expect([first, second].map((r) => r.request.urlWithParams)).toEqual([
      '/api/party/items?class=fighter&level=5',
      '/api/party/items?class=monk&level=5',
    ]);

    second.flush(itemList('monk', 5));
    expect(lists.list('fighter', 5)).toBeNull();
    first.flush(itemList('fighter', 5));
    expect(lists.list('fighter', 5)!.classSlug).toBe('fighter');
    expect(lists.list('monk', 5)!.classSlug).toBe('monk');
    lists.want('fighter', 5);
  });

  it('knows an item and a kind of any list it has', () => {
    expect(lists.item('shield')).toBeUndefined();
    lists.want('fighter', 5);
    asked()[0].flush(itemList('fighter', 5));

    expect(lists.item('cloak-of-protection')!.item.place).toBe('cloak');
    expect(lists.item('weapon-2')!.kind!.label).toBe('+2');
    expect(lists.item('nothing')).toBeUndefined();
  });

  it('does not speak of fights when the list is refused for being asked too often', () => {
    lists.want('fighter', 5);
    asked()[0].flush(null, { status: 429, statusText: 'Too Many Requests' });
    expect(lists.state('fighter', 5)).toEqual({
      status: 'failed',
      message: 'The list could not be read just now. Try again in a minute.',
    });
    lists.retry('fighter', 5);
    asked()[0].flush(null, { status: 500, statusText: 'Bad' });
    expect(lists.state('fighter', 5)).not.toMatchObject({
      message: 'The list could not be read just now. Try again in a minute.',
    });
  });

  it('takes an answer that is no list of items for a failure', () => {
    lists.want('fighter', 5);
    asked()[0].flush({ spells: [] });
    expect(lists.state('fighter', 5)!.status).toBe('failed');
  });
});
