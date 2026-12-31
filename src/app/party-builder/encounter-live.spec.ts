import { Location, ViewportScroller } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Scroll, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulate, speciesList } from '../../dev/party.fixture';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { STORAGE_KEY } from '../core/party/party-draft';
import { SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { SPECIES_URL } from '../core/party/species-lists';
import { SimPage, simLink } from './sim-pages';

@Component({ selector: 'app-elsewhere', template: '<p>Monsters</p>' })
class Elsewhere {}

/** A party as it is kept: fighters of level 5, unless said otherwise. */
const stored = (...party: (string | { name: string; classSlug?: string; level?: number })[]) =>
  JSON.stringify({
    v: 1,
    level: 5,
    heroes: party.map((hero, i) => {
      const {
        name,
        classSlug = 'fighter',
        level = 5,
      } = typeof hero === 'string' ? { name: hero } : hero;
      return { id: i + 1, name, classSlug, role: 'tank', level };
    }),
    fight: {},
  });

const clean = (element: Element | null | undefined) =>
  element?.textContent!.replace(/\s+/g, ' ').trim() ?? '';

describe('the Encounter Simulator as one moves through it', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const find = <T extends Element = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector);
  const bar = () => clean(find('.bar__text'));
  const said = () => clean(find('.frame > [role="status"]'));
  const names = () => [...page.querySelectorAll('.hero__name')].map(clean);
  const place = (at: SimPage) => find(`app-sim-places a[href="${simLink(at)}"]`)!;
  const live = (at: SimPage) => clean(place(at).querySelector('.live'));
  const open = async (at: SimPage = 'party') => {
    fixture = await mountSimulator(at);
    page = fixture.nativeElement;
  };
  const press = async (selector: string) => {
    find(selector)!.click();
    await fixture.settle();
  };
  const add = async (name: string) => {
    const button = (text: string) =>
      [...page.querySelectorAll('button')].find((b) => clean(b) === text);
    if (!find('.class-choice')) button('Add a character')!.click();
    await fixture.settle();
    button(name)!.click();
    await fixture.settle();
    http.match((r) => r.method === 'GET');
  };
  const play = () => press('.bar__play');
  const answer = () => {
    const request = http.expectOne(SIMULATE_URL);
    request.flush(simulate(request.request.body as SimulateRequest));
    fixture.detectChanges();
  };
  /** A fight of one Rogue, played to its end while `at` is shown. */
  const fight = async (at: SimPage = 'results') => {
    await add('Rogue');
    await play();
    await fixture.go(at);
    for (let step = 0; step < 3; step++) answer();
    await fixture.settle();
  };
  const elsewhere = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.settle();
  };
  const comeBack = async (at: SimPage) => {
    await elsewhere(simLink(at));
    page = fixture.harness.routeNativeElement!;
  };
  const back = async () => {
    TestBed.inject(Location).back();
    // The router follows the browser a task later.
    await new Promise((done) => setTimeout(done));
    await fixture.settle();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([...simulatorRoutes(), { path: 'monsters', component: Elsewhere }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('the lines under the three places', () => {
    it('say how each stands, and follow what is done', async () => {
      await open();
      expect([live('party'), live('encounter'), live('results')]).toEqual([
        'No characters yet',
        'Moderate, mixed group',
        'No fight yet',
      ]);
      await add('Rogue');
      expect(live('party')).toBe('1 character, level 5');
    });

    it('are read out in full, with the short form hidden from a screen reader', async () => {
      await open();
      const link = place('party');
      expect(link.querySelector('.live')!.closest('[aria-hidden]')).toBeNull();
      const short = link.querySelector('.live-short')!;
      expect(short.getAttribute('aria-hidden')).toBe('true');
      expect(clean(short)).toBe('Empty');
      // The name of the place, too: the long one is the one that is read.
      expect(link.querySelector('.long')!.closest('[aria-hidden]')).toBeNull();
      expect(link.querySelector('.short')!.getAttribute('aria-hidden')).toBe('true');
    });

    it('say "to settle" before "Play" is pressed, and the box comes only then', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        stored('Ash').replace('"level":5}', '"level":5,"species":{"species":"elf"}}'),
      );
      await open();
      for (const request of http.match((r) => r.url === SPECIES_URL)) {
        request.flush(speciesList('fighter', 5));
      }
      await fixture.settle();
      expect(live('party')).toBe('1 thing to settle');
      expect(place('party').querySelector('.live')!.classList).toContain('settle');
      expect(find('.blocks')).toBeNull();
      await play();
      expect(find('.blocks')).not.toBeNull();
    });

    it('count two characters of one name as two', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        stored('Ash', 'Ash').replaceAll('"level":5}', '"level":5,"species":{"species":"elf"}}'),
      );
      await open();
      for (const request of http.match((r) => r.url === SPECIES_URL)) {
        request.flush(speciesList('fighter', 5));
      }
      await fixture.settle();
      expect(live('party')).toBe('2 things to settle');
      // The reasons of a "Play" are the same two, not two more.
      await play();
      expect(page.querySelectorAll('.blocks li')).toHaveLength(2);
      expect(live('party')).toBe('2 things to settle');
    });

    it('say "to settle" for the encounter as long as a reason against it stands', async () => {
      await open();
      await add('Rogue');
      await play();
      await fixture.go('encounter');
      http
        .expectOne(SIMULATE_URL)
        .flush(
          { errors: [{ field: 'enemies', message: 'No such group.' }] },
          { status: 422, statusText: 'No' },
        );
      await fixture.settle();
      expect(live('encounter')).toBe('1 thing to settle');
      expect(place('encounter').querySelector('.live')!.classList).toContain('settle');
      expect(live('party')).toBe('1 character, level 5');

      await press('input[name="fight-mode"][value="cr"]');
      http.match((r) => r.method === 'GET');
      expect(live('encounter')).toMatch(/^CR /);
    });

    it('show a running fight and its line, then that its result is new, then old', async () => {
      await open();
      await add('Rogue');
      await play();
      await fixture.go('party');
      expect(live('results')).toBe('0 of 500 fights played');
      answer();
      expect(live('results')).toBe('50 of 500 fights played');
      const line = () => place('results').querySelector<HTMLElement>('.played');
      expect(line()!.style.getPropertyValue('--played')).toBe('0.1');
      expect(line()!.getAttribute('aria-hidden')).toBe('true');

      answer();
      answer();
      await fixture.settle();
      expect(line()).toBeNull();
      expect(live('results')).toMatch(/^New: \d+% won$/);

      await fixture.go('results');
      expect(live('results')).toMatch(/^\d+% of fights won$/);
      await fixture.go('party');
      expect(live('results')).toMatch(/^\d+% of fights won$/);
      await add('Fighter');
      expect(live('results')).toMatch(/^\d+% won, before your changes$/);
    });
  });

  describe('moving between the sub-pages', () => {
    /**
     * A window scrolled 900 down, and where it is scrolled to from there. The sub-page
     * starts 320 down the page.
     */
    const scrolled = () => {
      const viewport = TestBed.inject(ViewportScroller);
      let now = 900;
      vi.spyOn(viewport, 'getScrollPosition').mockImplementation(() => [0, now]);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
        () => ({ top: 320 - now, height: 0 }) as DOMRect,
      );
      return vi.spyOn(viewport, 'scrollToPosition').mockImplementation((to) => {
        now = (to as [number, number])[1];
      });
    };
    /** Heard after the page heard it, as the router's own scroller is. */
    const routerScrollsTo = (y: number) =>
      TestBed.inject(Router).events.subscribe((event) => {
        if (event instanceof Scroll) TestBed.inject(ViewportScroller).scrollToPosition([0, y]);
      });

    it('keeps the place in the page after the router has scrolled to the top', async () => {
      await open();
      const scroll = scrolled();
      routerScrollsTo(0);
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      await fixture.go('encounter');
      expect(scroll.mock.calls.map(([to]) => to)).toEqual([
        [0, 0],
        [0, 320],
      ]);
      expect(document.activeElement).toBe(find('h2.page-title'));
      // The focus must not scroll the page away from that place.
      expect(focus.mock.contexts.at(-1)).toBe(document.activeElement);
      expect(focus.mock.calls.at(-1)).toEqual([{ preventScroll: true }]);
    });

    it('does not scroll on the first load, nor for the address one is on', async () => {
      await open();
      const scroll = scrolled();
      expect(document.activeElement).toBe(document.body);
      await elsewhere(simLink('party'));
      expect(scroll).not.toHaveBeenCalled();
    });

    it('leaves "Back" to the router', async () => {
      await open();
      TestBed.inject(Router).setUpLocationChangeListener();
      await fixture.go('encounter');
      const scroll = scrolled();
      routerScrollsTo(500);
      await back();
      expect(TestBed.inject(Router).url).toBe(simLink('party'));
      expect(document.activeElement).toBe(find('h2.page-title'));
      expect(scroll.mock.calls.map(([to]) => to)).toEqual([[0, 500]]);
    });

    it('leads from a reason to the editor, and "Back" twice leads back again', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        stored('Ash').replace('"level":5}', '"level":5,"species":{"species":"elf"}}'),
      );
      await open('party');
      TestBed.inject(Router).setUpLocationChangeListener();
      await fixture.go('encounter');
      for (const request of http.match((r) => r.url === SPECIES_URL)) {
        request.flush(speciesList('fighter', 5));
      }
      await play();
      await press('.errors__go');
      expect(find<HTMLDialogElement>('dialog.editor')!.open).toBe(true);

      await back();
      expect(TestBed.inject(Router).url).toBe(simLink('party'));
      expect(find<HTMLDialogElement>('dialog.editor')!.open).toBe(false);
      await back();
      expect(TestBed.inject(Router).url).toBe(simLink('encounter'));
    });

    it('says the end of a fight once, though it comes as one moves', async () => {
      await open();
      await add('Rogue');
      await play();
      await fixture.go('party');
      answer();
      answer();
      const heard: string[] = [];
      const region = find('.frame > [role="status"]')!;
      const watch = new MutationObserver(() => heard.push(clean(region)));
      watch.observe(region, { childList: true, characterData: true, subtree: true });
      place('encounter').click();
      answer();
      await fixture.settle();
      watch.disconnect();
      expect(heard.filter((text) => text.includes('fights'))).toHaveLength(1);
      expect(TestBed.inject(Router).url).toBe(simLink('encounter'));
    });

    it('keeps the focus in the editor when a fight is refused behind it, until it closes', async () => {
      await open();
      await add('Rogue');
      await play();
      await fixture.go('party');
      await press('.card__toggle');
      await press('app-hero-card .row[data-part="basics"]');
      const editor = find<HTMLDialogElement>('dialog.editor')!;
      find<HTMLInputElement>('#hero-name')!.focus();
      http
        .expectOne(SIMULATE_URL)
        .flush(
          { errors: [{ field: 'party[0].level', message: 'Bad level.' }] },
          { status: 422, statusText: 'No' },
        );
      await fixture.settle();
      expect(editor.open).toBe(true);
      expect(editor.contains(document.activeElement)).toBe(true);

      await press('.editor__x');
      expect(document.activeElement).toBe(find('.blocks'));
    });

    it('leaves the focus on the reasons when a fight is refused before the move ends', async () => {
      await open();
      await add('Rogue');
      find('.bar__play')!.click();
      http
        .expectOne(SIMULATE_URL)
        .flush(
          { errors: [{ field: 'party[0].level', message: 'Bad level.' }] },
          { status: 422, statusText: 'No' },
        );
      await fixture.settle();
      expect(TestBed.inject(Router).url).toBe(simLink('results'));
      expect(document.activeElement).toBe(find('.blocks'));
    });

    it('says once that a fight waits, though the seconds count down', async () => {
      await open();
      await add('Rogue');
      vi.useFakeTimers();
      await play();
      http
        .expectOne(SIMULATE_URL)
        .flush(
          { code: 'busy' },
          { status: 503, statusText: 'No', headers: { 'Retry-After': '30' } },
        );
      await fixture.settle();
      expect(said()).toMatch(/Trying again shortly\.$/);
      let told = 0;
      const region = find('.frame > [role="status"]')!;
      const watch = new MutationObserver(() => told++);
      watch.observe(region, { childList: true, characterData: true, subtree: true });
      for (let second = 0; second < 3; second++) {
        await vi.advanceTimersByTimeAsync(1000);
        await fixture.settle();
      }
      watch.disconnect();
      expect(told).toBe(0);
    });

    it.each([
      ['is turned down', () => Promise.resolve(false)],
      ['fails', () => Promise.reject(new Error('No such file.'))],
    ])('forgets what was to be done there when a move %s', async (_, move) => {
      await open('encounter');
      const act = vi.fn();
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockImplementationOnce(move);
      fixture.desk.open('party', act);
      await fixture.settle();
      await fixture.go('party');
      expect(act).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(find('h2.page-title'));
    });

    it('does not do on one sub-page what was to be done on another', async () => {
      await open('encounter');
      const act = vi.fn();
      // A move that is still on its way when another sub-page is reached.
      const never = Promise.race<boolean>([]);
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockReturnValueOnce(never);
      fixture.desk.open('party', act);
      await fixture.go('results');
      expect(act).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(find('h2.page-title'));
    });
  });

  describe('the bar after a fight', () => {
    const won = /^\d+% of 500 fights won\. Last change: Rogue 1 is added\.$/;
    const unseen = /^\d+% of 500 fights won\. Last change: Rogue 1 is added\. See the results$/;

    it('says the result until something is changed again', async () => {
      await open();
      await fight();
      expect(bar()).toMatch(won);
      await fixture.go('party');
      expect(bar()).toMatch(won);
      await add('Fighter');
      expect(bar()).toBe('Fighter 1 is added. 2 of 6.');
      // The change is taken back, and the result counts again.
      await press('.bar__undo');
      expect(bar()).toMatch(won);
    });

    it('says the result alone where there is nothing to undo', async () => {
      localStorage.setItem(STORAGE_KEY, stored('Ash'));
      await open('results');
      await play();
      for (let step = 0; step < 3; step++) answer();
      await fixture.settle();
      expect(bar()).toMatch(/^\d+% of 500 fights won\.$/);
      expect(find('.bar__undo')).toBeNull();
    });

    it('says of a fight that a change made while it ran is not in it', async () => {
      await open();
      await add('Rogue');
      await play();
      await fixture.go('party');
      await add('Fighter');
      for (let step = 0; step < 3; step++) answer();
      await fixture.settle();
      const said =
        /^\d+% of 500 fights won, before your changes\. Last change: Fighter 1 is added\./;
      expect(bar()).toMatch(said);
      expect(bar()).toMatch(/See the results$/);
      expect(live('results')).toMatch(/^New: \d+% won, before your changes$/);

      await press('.bar__text a');
      expect(bar()).toMatch(said);
      expect(bar()).not.toMatch(/See the results/);
      expect(live('results')).toMatch(/^\d+% won, before your changes$/);
    });

    it('says the result of the fights played before "Cancel"', async () => {
      await open();
      await add('Rogue');
      await play();
      await fixture.go('party');
      answer();
      await press('.bar__cancel');
      const played = /^\d+% of 50 fights won\. Last change: Rogue 1 is added\./;
      expect(bar()).toMatch(played);
      expect(bar()).toMatch(/See the results$/);
      expect(live('results')).toMatch(/^New: \d+% of 50 won$/);

      await press('.bar__text a');
      expect(bar()).toMatch(played);
      expect(bar()).not.toMatch(/See the results/);
      expect(live('results')).toMatch(/^\d+% of 50 fights won$/);
    });

    it('has nothing new after "Cancel" on Results', async () => {
      await open();
      await add('Rogue');
      await play();
      answer();
      await press('.progress__cancel');
      await fixture.go('party');
      expect(find('.bar__text a')).toBeNull();
      expect(live('results')).toMatch(/^\d+% of 50 fights won$/);
    });

    it('names a change made after the end of a fight that is not seen yet', async () => {
      await open();
      await fight('party');
      expect(bar()).toMatch(unseen);
      await add('Fighter');
      expect(bar()).toBe('Fighter 1 is added. 2 of 6.');
      expect(live('results')).toMatch(/^New: /);
      await press('.bar__undo');
      expect(bar()).toMatch(unseen);
    });

    it('keeps the last change when "Cancel" came before any fight', async () => {
      await open();
      await add('Rogue');
      await play();
      await fixture.go('party');
      await press('.bar__cancel');
      expect(bar()).toBe('Rogue 1 is added. 1 of 6.');
    });
  });

  describe('a party changed in another tab', () => {
    const visit = async () => {
      await elsewhere('/monsters');
      await comeBack('party');
      await fixture.settle();
    };

    it('is read when one comes back, with nothing to undo', async () => {
      await open();
      await add('Rogue');
      await elsewhere('/monsters');
      localStorage.setItem(STORAGE_KEY, stored('Wren', 'Ash'));
      await comeBack('party');
      expect(names()).toEqual(['Wren', 'Ash']);
      expect(find('.bar__undo')).toBeNull();
      expect(said()).toBe('');
    });

    it('leaves "Undo" as it was when it is the same party', async () => {
      await open();
      await add('Rogue');
      await visit();
      expect(names()).toEqual(['Rogue 1']);
      expect(find('.bar__undo')).not.toBeNull();
    });

    it('leaves "Undo" as it was when another tab only numbered the characters anew', async () => {
      await open();
      await add('Rogue');
      await elsewhere('/monsters');
      const theirs = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
      theirs.heroes[0].id = 7;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(theirs));
      await comeBack('party');
      expect(find('.bar__undo')).not.toBeNull();
    });

    it('is not read over what is still to be written', async () => {
      await open();
      await add('Rogue');
      fixture.editing.flush();
      vi.useFakeTimers();
      fixture.editing.change('The whole party is level 6.', { level: 6 });
      localStorage.setItem(STORAGE_KEY, stored('Wren'));
      fixture.editing.reread(0);
      vi.useRealTimers();
      expect(fixture.editing.heroes().map((hero) => hero.name)).toEqual(['Rogue 1']);
      expect(fixture.editing.level()).toBe(6);
    });

    it.each([
      ['unreadable', 'no party'],
      ['gone', null],
    ])('leaves the party when what is stored is %s', async (_, kept) => {
      await open();
      await add('Rogue');
      await elsewhere('/monsters');
      if (kept === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, kept);
      await comeBack('party');
      expect(names()).toEqual(['Rogue 1']);
    });

    it('says what of it could not be read', async () => {
      await open();
      await add('Rogue');
      await elsewhere('/monsters');
      localStorage.setItem(STORAGE_KEY, stored('Wren').replace('"heroes":[', '"heroes":[{},'));
      await comeBack('party');
      expect(names()).toEqual(['Wren']);
      expect(fixture.editing.notice()).toBe('1 saved character could not be read and is left out.');
    });

    const ash = { name: 'Ash' };
    const birk = { name: 'Birk', classSlug: 'rogue', level: 3 };
    const cato = { name: 'Cato', classSlug: 'cleric', level: 7 };
    const zed = { name: 'Zed', classSlug: 'rogue', level: 9 };
    /** Each character with the Hit Points on their card, and whether it calls them old. */
    const cards = () =>
      fixture.editing
        .heroes()
        .map((hero) => [
          hero.name,
          fixture.plays.numbersOf(hero)?.hp ?? null,
          fixture.plays.isOld(hero),
        ]);
    const ids = () => fixture.editing.heroes().map((hero) => hero.id);
    const theirs = async (...party: Parameters<typeof stored>) => {
      await elsewhere('/monsters');
      localStorage.setItem(STORAGE_KEY, stored(...party));
      await comeBack('party');
      await fixture.settle();
    };
    const playThree = async () => {
      localStorage.setItem(STORAGE_KEY, stored(ash, birk, cato));
      await open('results');
      await play();
    };
    const answered = async () => {
      for (let step = 0; step < 3; step++) answer();
      await fixture.settle();
    };
    const [a, b, c, z] = [
      ['Ash', 52, false],
      ['Birk', 36, false],
      ['Cato', 68, false],
      ['Zed', null, false],
    ];

    it.each([
      ['without the first', [birk, cato], [b, c]],
      ['with one put in front', [zed, ash, birk, cato], [z, a, b, c]],
      ['with one in the place of another', [ash, birk, zed], [a, b, z]],
      ['with one renamed', [ash, { ...birk, name: 'Bo' }, cato], [a, ['Bo', 36, false], c]],
    ])('leaves each their own numbers when it comes %s', async (_, party, shown) => {
      await playThree();
      await answered();
      await theirs(...party);
      expect(cards()).toEqual(shown);
      expect(new Set(ids()).size).toBe(party.length);
    });

    it('keeps who is still there as they are', async () => {
      await playThree();
      await answered();
      const [, second] = fixture.editing.heroes();
      await theirs(birk, cato);
      expect(fixture.editing.heroes()[0]).toBe(second);
    });

    it('gives nobody the numbers of one who was removed here', async () => {
      await playThree();
      await answered();
      const two = fixture.editing.heroes().slice(0, 2);
      fixture.editing.change('Cato is removed.', { heroes: two });
      await theirs(ash, birk, zed);
      expect(cards()).toEqual([a, b, z]);
    });

    it('counts each of two alike once', async () => {
      localStorage.setItem(STORAGE_KEY, stored(ash, ash));
      await open('results');
      await play();
      await answered();
      await theirs(ash, ash, ash);
      expect(cards()).toEqual([a, a, ['Ash', null, false]]);
      expect(ids()).toEqual([1, 2, 3]);
    });

    it('takes the one of the same name, of two who play the same', async () => {
      localStorage.setItem(STORAGE_KEY, stored('Ash', 'Birk'));
      await open();
      await theirs('Birk');
      expect(ids()).toEqual([2]);
    });

    it('leaves each their own numbers when it is read while a fight runs', async () => {
      await playThree();
      await theirs(zed, ash, birk, cato);
      await answered();
      expect(cards()).toEqual([z, a, b, c]);
    });

    it('is not read where this browser does not keep the party', async () => {
      await open();
      await add('Rogue');
      const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('Full.');
      });
      fixture.editing.flush();
      full.mockRestore();
      await theirs('Wren');
      expect(names()).toEqual(['Rogue 1']);
    });

    it('starts with no card open', async () => {
      await open();
      await add('Rogue');
      await press('.card__toggle');
      expect(fixture.editing.openId()).not.toBeNull();
      // The open one is still there, so only its place in the party has changed.
      const [mine] = fixture.editing.heroes();
      await theirs('Wren', { ...mine });
      expect(names()).toEqual(['Wren', 'Rogue 1']);
      expect(new Set(ids()).size).toBe(2);
      expect(fixture.editing.openId()).toBeNull();
    });

    it('lets a running fight go on', async () => {
      await open();
      await add('Rogue');
      await play();
      await elsewhere('/monsters');
      const running = http.expectOne(SIMULATE_URL);
      localStorage.setItem(STORAGE_KEY, stored('Wren'));
      await comeBack('party');
      expect(names()).toEqual(['Wren']);
      expect(running.cancelled).toBe(false);
      running.flush(simulate(running.request.body as SimulateRequest));
      await fixture.settle();
      expect(live('results')).toMatch(/of 500 fights played$/);
      http.expectOne(SIMULATE_URL);
    });
  });
});
