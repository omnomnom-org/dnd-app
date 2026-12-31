import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { monsters } from '../../dev/game-data.fixture';
import { searchMonsters, simulate } from '../../dev/party.fixture';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { STORAGE_KEY } from '../core/party/party-draft';
import { DEFAULT_FIGHT, MonsterPick, SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { SEARCH_DELAY_MS } from './fight-picker';

@Component({ selector: 'app-elsewhere', template: '<p>Monsters</p>' })
class Elsewhere {}

const LIST_URL = '/api/monsters';

// The page with the site's own list of monsters, which each test answers as it needs.
describe('the Encounter Builder', () => {
  let fixture: Simulator;
  let http: HttpTestingController;

  const page = () => fixture.harness.routeNativeElement!;
  const clean = (element: Element | null | undefined) =>
    element?.textContent!.replace(/\s+/g, ' ').trim() ?? '';
  const find = <T extends Element = HTMLElement>(selector: string) =>
    page().querySelector<T>(selector);
  const summary = () => clean(find('app-encounter-summary'));
  const url = () => TestBed.inject(Router).url;

  /** Lets what a press or an answer brings come about, without waiting for open requests. */
  const tick = async (ms = 20) => {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
  };
  const press = async (selector: string) => {
    find(selector)!.click();
    await tick();
  };

  /** A party of two at level 7, with this encounter. */
  const keep = (fight: object) =>
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        v: 1,
        level: 7,
        heroes: [
          { id: 1, name: 'Wren', classSlug: 'fighter', role: 'tank', level: 7 },
          { id: 2, name: 'Ash', classSlug: 'wizard', role: 'controller', level: 7 },
        ],
        fight: { ...DEFAULT_FIGHT, ...fight },
      }),
    );
  const picked = (slug: string, name: string, count: number): MonsterPick => ({
    slug,
    name,
    cr: 2,
    count,
  });

  const remove = (name: string) => press(`button:has([aria-label="Remove ${name}"])`);

  const start = async () => {
    fixture = await mountSimulator();
  };
  const enter = async () => press('nav a[href="/encounter-simulator/encounter"]');
  const come = async () => {
    http.expectOne(LIST_URL).flush({ success: true, results: monsters });
    await tick();
  };
  const search = async (query: string) => {
    const box = find<HTMLInputElement>('input[type="search"]')!;
    box.value = query;
    box.dispatchEvent(new Event('input'));
    await tick(SEARCH_DELAY_MS);
    http.expectOne((r) => r.url === '/api/party/monsters').flush(searchMonsters(query));
    await tick();
  };
  const line = (within: string, name: string) =>
    [...page().querySelectorAll(`${within} app-monster-line`)].find((one) =>
      clean(one.querySelector('.line__name')).startsWith(name),
    )!;
  const found = (name: string) => line('app-fight-picker', name);
  const mine = (name: string) => line('app-encounter-summary', name);
  const details = (of: Element) => of.querySelector<HTMLButtonElement>('button.details');
  const add = async (name: string) => {
    found(name).querySelector<HTMLButtonElement>('.btn')!.click();
    await tick();
  };
  const stats = async (id: number) => {
    const row = monsters.find((m) => m.monsterID === id)!;
    http.expectOne(`${LIST_URL}/${id}`).flush({ success: true, results: [row] });
    await tick();
  };
  const choose = async (name: string, value: string) =>
    press(`input[name="${name}"][value="${value}"]`);

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([...simulatorRoutes([]), { path: 'monsters', component: Elsewhere }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
    vi.useRealTimers();
  });

  it('asks for the monster list only once this sub-page is shown', async () => {
    await start();
    http.expectNone(LIST_URL);
    await enter();
    // Of the site's lists only this one is asked for.
    http.expectNone('/api/spells');
    http.expectNone('/api/equipment');
    await come();
  });

  it('lets monsters be picked while the list is late, and adds XP and "Details" when it comes', async () => {
    keep({ mode: 'monsters' });
    await start();
    await enter();

    await search('og');
    await add('Ogre');
    expect(clean(found('Ogre'))).toContain('CR 2');
    expect(page().textContent).not.toContain('XP');
    expect(page().querySelector('button.details')).toBeNull();
    expect(clean(find('.sum'))).toBe('');
    expect(summary()).toContain('1 monster of at most 30');
    const before = found('Ogre').querySelector('.btn');
    expect(found('Ogre').querySelector('.details--none')).not.toBeNull();

    await come();
    expect(clean(found('Ogre'))).toContain('CR 2, 450 XP');
    expect(details(found('Ogre'))).not.toBeNull();
    expect(details(mine('Ogre'))).not.toBeNull();
    expect(clean(find('.sum'))).toBe('450 XP in all.');
    // The row is the one that was there: the list does not build it anew.
    expect(found('Ogre').querySelector('.btn')).toBe(before);
  });

  it('does without XP and "Details" when the list fails to load', async () => {
    keep({ mode: 'monsters', picks: [picked('ogre', 'Ogre', 2)] });
    await start();
    await enter();
    http.expectOne(LIST_URL).flush({}, { status: 500, statusText: 'No' });
    await tick();

    await search('wo');
    await add('Wolf');
    expect(summary()).toContain('3 monsters of at most 30');
    expect(page().textContent).not.toContain('XP');
    expect(page().querySelector('button.details')).toBeNull();
    expect(clean(find('.sum'))).toBe('');
  });

  it('asks again for a list that failed, each time the sub-page is entered anew', async () => {
    keep({ mode: 'monsters', picks: [picked('ogre', 'Ogre', 2)] });
    const fail = async () => {
      http.expectOne(LIST_URL).flush({}, { status: 500, statusText: 'No' });
      await tick();
      // Once: what failed is not asked for again while the sub-page stays.
      await tick(5000);
      http.expectNone(LIST_URL);
    };
    const leave = async () => press('nav a[href="/encounter-simulator/party"]');

    await start();
    await enter();
    await fail();
    await leave();
    http.expectNone(LIST_URL);
    await enter();
    await fail();
    await leave();
    await enter();
    await come();
    expect(clean(find('.sum'))).toBe('900 XP in all.');

    await leave();
    await enter();
    http.expectNone(LIST_URL);
  });

  it('gives no XP and no "Details" for a slug that the list does not know, and says it in the sum', async () => {
    keep({ mode: 'monsters', picks: [picked('ogre', 'Ogre', 2), picked('troll', 'Troll', 1)] });
    await start();
    await enter();
    await come();
    expect(clean(mine('Ogre'))).toContain('CR 2, 450 XP each');
    expect(details(mine('Ogre'))).not.toBeNull();
    expect(clean(mine('Troll'))).not.toContain('XP');
    expect(details(mine('Troll'))).toBeNull();
    expect(clean(find('.sum'))).toBe('900 XP without Troll.');

    await remove('Troll');
    expect(clean(find('.sum'))).toBe('900 XP in all.');
  });

  it('names every picked monster that the sum leaves out', async () => {
    const picks = [picked('ogre', 'Ogre', 2), picked('troll', 'Troll', 1)];
    keep({ mode: 'monsters', picks: [...picks, picked('kraken', 'Kraken', 1)] });
    await start();
    await enter();
    await come();
    expect(clean(find('.sum'))).toBe('900 XP without Troll and Kraken.');
  });

  it('writes a picked monster in bold, with "XP each" from the second one on', async () => {
    keep({ mode: 'monsters', picks: [picked('ogre', 'Ogre', 1), picked('wolf', 'Wolf', 2)] });
    await start();
    await enter();
    await come();
    expect(clean(mine('Ogre').querySelector('.line__name b'))).toBe('Ogre');
    expect(clean(mine('Ogre'))).toContain('450 XP');
    expect(clean(mine('Ogre'))).not.toContain('XP each');
    expect(clean(mine('Wolf'))).toContain('50 XP each');
  });

  it('names in the bar the monster that was added, counted or removed', async () => {
    const bar = () => clean(fixture.nativeElement.querySelector('.bar__text'));
    keep({ mode: 'monsters' });
    await start();
    await enter();
    await come();
    await search('og');

    await add('Ogre');
    expect(bar()).toBe('Ogre is added.');
    await add('Ogre');
    expect(bar()).toBe('2 × Ogre.');
    await remove('Ogre');
    expect(bar()).toBe('Ogre is removed.');
  });

  it('keeps the "Details" of a picked monster apart from the found one, and closes them with it', async () => {
    keep({ mode: 'monsters', picks: [picked('ogre', 'Ogre', 1), picked('wolf', 'Wolf', 1)] });
    await start();
    await enter();
    await come();
    await search('og');
    const open = (of: Element) => details(of)!.getAttribute('aria-expanded');

    details(mine('Ogre'))!.click();
    await tick();
    await stats(4);
    expect(open(mine('Ogre'))).toBe('true');
    expect(open(found('Ogre'))).toBe('false');

    await remove('Ogre');
    await add('Ogre');
    expect(open(mine('Ogre'))).toBe('false');

    // What is open elsewhere stays open when a pick goes.
    details(found('Ogre'))!.click();
    await tick();
    await remove('Wolf');
    expect(open(found('Ogre'))).toBe('true');
  });

  it('opens "Details" in place under the line, one at a time', async () => {
    keep({ mode: 'monsters', picks: [picked('owlbear', 'Owlbear', 1)] });
    await start();
    await enter();
    await come();
    await search('og');

    const toggle = () => details(found('Ogre'))!;
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().hasAttribute('aria-controls')).toBe(false);
    toggle().click();
    await tick();
    await stats(4);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(toggle().getAttribute('aria-controls')!);
    expect(panel!.parentElement).toBe(found('Ogre'));
    expect(clean(panel)).toContain('CR 2 (450 XP)');
    expect(clean(panel)).toContain('STR');

    details(mine('Owlbear'))!.click();
    await tick();
    await stats(5);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(page().querySelectorAll('app-monster-details')).toHaveLength(1);
    expect(details(mine('Owlbear'))!.getAttribute('aria-expanded')).toBe('true');

    details(mine('Owlbear'))!.click();
    await tick();
    expect(page().querySelector('app-monster-details')).toBeNull();
  });

  it('keeps "Details" open while the search changes', async () => {
    keep({ mode: 'monsters', picks: [picked('owlbear', 'Owlbear', 1)] });
    await start();
    await enter();
    await come();

    details(mine('Owlbear'))!.click();
    await tick();
    await stats(5);
    await search('og');
    expect(details(mine('Owlbear'))!.getAttribute('aria-expanded')).toBe('true');
    expect(details(found('Ogre'))!.getAttribute('aria-expanded')).toBe('false');

    details(found('Ogre'))!.click();
    await tick();
    await stats(4);
    // "Ogre" is still among what "ogr" finds: its line stays as it was.
    await search('ogr');
    expect(details(found('Ogre'))!.getAttribute('aria-expanded')).toBe('true');
    expect(page().querySelectorAll('app-monster-details')).toHaveLength(1);
  });

  it('counts 30 monsters and offers no more', async () => {
    keep({ mode: 'monsters', picks: [picked('ogre', 'Ogre', 27), picked('wolf', 'Wolf', 3)] });
    await start();
    await enter();
    await come();
    await search('og');
    expect(summary()).toContain('30 monsters of at most 30');
    expect(clean(find('.sum'))).toBe('12,300 XP in all.');
    expect(found('Ogre').querySelector<HTMLButtonElement>('.btn')!.disabled).toBe(true);
  });

  it('gives the search the focus once the last picked monster is removed', async () => {
    keep({ mode: 'monsters', picks: [picked('ogre', 'Ogre', 1)] });
    await start();
    await enter();
    await come();
    await remove('Ogre');
    expect(summary()).toContain('No monsters picked yet.');
    expect(document.activeElement).toBe(find('input[type="search"]'));
  });

  const answer = async () => {
    const request = http.expectOne(SIMULATE_URL);
    request.flush(simulate(request.request.body as SimulateRequest));
    await tick();
  };
  /** Plays the fight that is kept, to its end. */
  const fight = async () => {
    await press('.bar__play');
    while (fixture.plays.shown()?.playing) await answer();
    await press('nav a[href="/encounter-simulator/encounter"]');
  };
  const playedCr = async () => {
    keep({ mode: 'cr', cr: 5, crShape: 'single' });
    await start();
    await enter();
    await come();
    expect(last()).toBe('');
    await fight();
  };
  const LAST = '1 × Hill Giant (CR 5)';
  const last = () => clean(find('.last p'));

  it('says who came last time only while party and encounter are as they were', async () => {
    await playedCr();
    expect(last()).toBe(LAST);

    const heroes = fixture.editing.heroes();
    fixture.desk.change('A level.', { heroes: [{ ...heroes[0], level: 8 }, heroes[1]] });
    await tick();
    expect(summary()).not.toContain('Last time');
    fixture.editing.undo();
    await tick();
    expect(last()).toBe(LAST);

    // One more character is another party; the order of the same ones is not.
    fixture.desk.change('One more.', { heroes: [...heroes, { ...heroes[1], id: 3 }] });
    await tick();
    expect(summary()).not.toContain('Last time');
    fixture.desk.change('Back to two, the other way round.', { heroes: [heroes[1], heroes[0]] });
    await tick();
    expect(last()).toBe(LAST);

    await choose('shape', 'pack');
    expect(summary()).not.toContain('Last time');
    await choose('shape', 'single');
    expect(last()).toBe(LAST);

    // What another way has kept does not count.
    await choose('fight-mode', 'difficulty');
    expect(summary()).not.toContain('Last time');
    await choose('fight-mode', 'monsters');
    expect(summary()).not.toContain('Last time');
    await choose('fight-mode', 'cr');
    expect(clean(find('.last h4'))).toBe('Last time it was');
    expect(last()).toBe(LAST);
  });

  it('leads to the monster pages and has all of it on the way back', async () => {
    await playedCr();
    await choose('fight-mode', 'monsters');
    await search('og');
    await add('Ogre');
    await choose('fight-mode', 'cr');
    expect(find('.browse')).toBeNull();
    await choose('fight-mode', 'monsters');
    expect(clean(find('.browse'))).toContain('Your party, encounter and result stay as they are.');

    expect(find('.browse a')!.getAttribute('href')).toBe('/monsters');
    // As a bootstrapped site does: "Back" moves the router too.
    TestBed.inject(Router).setUpLocationChangeListener();
    await press('.browse a');
    expect(url()).toBe('/monsters');
    TestBed.inject(Location).back();
    // The router follows the browser a task later.
    await tick();
    await tick();
    expect(url()).toBe('/encounter-simulator/encounter');
    expect(summary()).toContain('1 monster of at most 30');
    // The list is there already: the XP needs no second request.
    expect(clean(mine('Ogre'))).toContain('450 XP');
    http.expectNone(LIST_URL);
    await choose('fight-mode', 'cr');
    expect(last()).toBe(LAST);
    expect(fixture.plays.shown()?.result).toBeTruthy();
  });

  it('keeps who came in a fight that was cancelled after its first answer', async () => {
    await playedCr();
    await choose('shape', 'pack');
    await press('.bar__play');
    await answer();
    expect(fixture.plays.lastFight()!.asked.fight.crShape).toBe('single');
    await press('nav a[href="/encounter-simulator/encounter"]');
    fixture.desk.cancel();
    await tick();
    expect(fixture.plays.lastFight()!.asked.fight.crShape).toBe('pack');
    expect(last()).not.toBe('');
  });
});
