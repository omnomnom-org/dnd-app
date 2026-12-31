import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulate, speciesList } from '../../dev/party.fixture';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { FEATS_URL } from '../core/party/feat-lists';
import { ITEMS_URL } from '../core/party/item-lists';
import { STORAGE_KEY } from '../core/party/party-draft';
import { SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { SPECIES_URL } from '../core/party/species-lists';
import { SPELLS_URL } from '../core/party/spell-lists';
import { SimDesk } from './sim-desk';
import { SimPage, simLink } from './sim-pages';

/** Any other page of the site. */
@Component({ selector: 'app-elsewhere', template: '<p>Monsters</p>' })
class Elsewhere {}

// As the page before the three sub-pages wrote it down.
const KEPT =
  '{"v":1,"level":7,"heroes":[{"id":1,"name":"Wren","classSlug":"fighter","role":"tank","level":7},' +
  '{"id":2,"name":"Wizard 1","classSlug":"wizard","role":"controller","level":7}],' +
  '"fight":{"mode":"cr","difficulty":"moderate","percent":0,"shape":"mixed","cr":5,' +
  '"crShape":"single","picks":[]}}';

describe('the sub-pages of the Encounter Simulator', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element | null | undefined) =>
    element?.textContent!.replace(/\s+/g, ' ').trim() ?? '';
  const find = <T extends Element = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector);
  const url = () => TestBed.inject(Router).url;
  const said = () => clean(find('.frame > [role="status"]'));
  const bar = () => clean(find('.bar__text'));
  const names = () => [...page.querySelectorAll('.hero__name')].map(clean);
  const reasons = () => [...page.querySelectorAll('.blocks li')].map(clean);
  const focused = () => document.activeElement;

  const open = async (at: SimPage = 'party') => {
    fixture = await mountSimulator(at);
    page = fixture.nativeElement;
  };
  const press = async (selector: string) => {
    find(selector)!.click();
    await fixture.settle();
  };
  const tap = async (name: string) => {
    [...page.querySelectorAll('button')].find((b) => clean(b) === name)!.click();
    await fixture.settle();
  };
  const add = async (name: string) => {
    if (!find('.class-choice')) await tap('Add a character');
    await tap(name);
    http.match((r) => r.method === 'GET');
  };
  const play = () => press('.bar__play');
  const answer = () => {
    const request = http.expectOne(SIMULATE_URL);
    request.flush(simulate(request.request.body as SimulateRequest));
    fixture.detectChanges();
  };
  const refuse = async (errors: { field: string; message: string }[]) => {
    http.expectOne(SIMULATE_URL).flush({ errors }, { status: 422, statusText: 'No' });
    await fixture.settle();
  };
  const goElsewhere = async () => {
    await TestBed.inject(Router).navigateByUrl('/monsters');
    await fixture.settle();
  };
  /** Back to the site's Encounter Simulator, on the page as it is built anew. */
  const comeBack = async (at: SimPage) => {
    await TestBed.inject(Router).navigateByUrl(simLink(at));
    await fixture.settle();
    page = fixture.harness.routeNativeElement!;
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
  });

  it.each(['/party', '/encounter-simulator', '/encounter-simulator/nothing'])(
    'leads from %s to the Party Builder',
    async (address) => {
      await open('encounter');
      await TestBed.inject(Router).navigateByUrl(address);
      await fixture.settle();
      expect(url()).toBe('/encounter-simulator/party');
      expect(clean(find('h2.page-title'))).toBe('Party Builder');
    },
  );

  it('has the three sub-pages as links, each with its address and its title', async () => {
    await open();
    const places = () => [...page.querySelectorAll('nav[aria-label="Encounter Simulator"] a')];
    expect(places().map((a) => a.getAttribute('href'))).toEqual([
      '/encounter-simulator/party',
      '/encounter-simulator/encounter',
      '/encounter-simulator/results',
    ]);
    for (const [at, name] of [
      ['party', 'Party Builder'],
      ['encounter', 'Encounter Builder'],
      ['results', 'Results'],
    ] as const) {
      await fixture.go(at);
      expect(document.title).toBe(`${name} · Encounter Simulator · Adventurer’s Ledger`);
      expect(clean(find('h2.page-title'))).toBe(name);
      expect(places().map((a) => a.getAttribute('aria-current'))).toEqual(
        ['party', 'encounter', 'results'].map((p) => (p === at ? 'page' : null)),
      );
    }
  });

  it('takes no focus when it is opened, and gives it to the heading after a move', async () => {
    await open('encounter');
    expect(focused()).toBe(document.body);
    await fixture.go('results');
    expect(focused()).toBe(find('h2.page-title'));
  });

  it('keeps the party and a running fight while another page of the site is seen', async () => {
    await open();
    await add('Rogue');
    await play();
    answer();
    const second = http.expectOne(SIMULATE_URL);
    await goElsewhere();
    expect(second.cancelled).toBe(false);
    second.flush(simulate(second.request.body as SimulateRequest));
    answer();

    await comeBack('results');
    expect(clean(find('app-fight-result'))).toContain('of 500 fights won.');
    await fixture.go('party');
    expect(names()).toEqual(['Rogue 1']);
  });

  it('keeps the reasons between the sub-pages, and drops them when the site moves on', async () => {
    await open('encounter');
    await press('input[name="fight-mode"][value="monsters"]');
    http.match((r) => r.method === 'GET');
    await fixture.go('party');
    await add('Rogue');
    await play();
    await fixture.go('results');
    await fixture.go('encounter');
    expect(reasons()).toEqual(['Pick at least one monster.']);

    await goElsewhere();
    await comeBack('encounter');
    http.match((r) => r.method === 'GET');
    expect(find('.blocks')).toBeNull();
    // What is still missing is found again.
    await play();
    expect(reasons()).toEqual(['Pick at least one monster.']);
  });

  it('says on return why a fight was refused that was answered elsewhere', async () => {
    await open();
    await add('Rogue');
    await play();
    await goElsewhere();
    await refuse([{ field: 'party[0].level', message: 'Bad level.' }]);
    await comeBack('party');
    expect(reasons()).toEqual(['Rogue 1, name, class, level and role: Bad level.']);
    expect(focused()).not.toBe(find('.blocks'));
  });

  it('hears a fight once after it was left and entered again', async () => {
    const told = vi.spyOn(SimDesk.prototype, 'tell');
    await open();
    await add('Rogue');
    await play();
    await goElsewhere();
    await comeBack('party');
    told.mockClear();
    answer();
    expect(told).toHaveBeenCalledTimes(1);
    told.mockRestore();
  });

  it('leaves the focus on "Play" while the fight goes on', async () => {
    await open('results');
    await fixture.go('party');
    await add('Rogue');
    await fixture.go('results');
    find('.bar__play')!.focus();
    await play();
    answer();
    await fixture.settle();
    // The first fights played: the focus goes to what they said.
    expect(focused()).toBe(find('.result-title'));
    find('.bar__play')!.focus();
    answer();
    await fixture.settle();
    expect(focused()).toBe(find('.bar__play'));
  });

  it('writes down what was typed last as the page is left', async () => {
    await open();
    await add('Rogue');
    await press('.card__toggle');
    await press('app-hero-card .row[data-part="basics"]');
    const field = find<HTMLInputElement>('#hero-name')!;
    field.value = 'Wren';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(localStorage.getItem(STORAGE_KEY) ?? '').not.toContain('Wren');
    await goElsewhere();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('Wren');
  });

  it('opens a party that was kept before, and leaves what is stored as it is', async () => {
    localStorage.setItem(STORAGE_KEY, KEPT);
    await open();
    expect(names()).toEqual(['Wren', 'Wizard 1']);
    expect(find<HTMLInputElement>('#party-level')!.value).toBe('7');
    await fixture.go('encounter');
    expect(find<HTMLInputElement>('input[name="fight-mode"][value="cr"]')!.checked).toBe(true);
    await goElsewhere();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(KEPT);
  });

  it('leads to the results at once when "Play" is pressed, with the focus on their head', async () => {
    await open();
    await add('Rogue');
    await play();
    expect(url()).toBe('/encounter-simulator/results');
    expect(focused()).toBe(find('h2.page-title'));
    http.expectOne(SIMULATE_URL);
  });

  it('says in the bar how far the fight is, and takes "Cancel" there', async () => {
    await open();
    await add('Rogue');
    await play();
    expect(find('.bar__cancel')).toBeNull();
    expect(said()).toBe('Playing the fight.');
    await fixture.go('party');
    expect(bar()).toBe('Playing the fight.');
    answer();
    expect(bar()).toBe('50 of 500 fights played.');
    // A step on the way is not read out.
    expect(said()).toBe('Playing the fight.');

    const second = http.expectOne(SIMULATE_URL);
    await press('.bar__cancel');
    expect(second.cancelled).toBe(true);
    expect(said()).toContain('Cancelled.');
    expect(focused()).toBe(find('.bar__play'));
    expect(find('.bar__cancel')).toBeNull();
  });

  it('offers the result of a fight that ended elsewhere, until it is seen', async () => {
    await open();
    await add('Rogue');
    await play();
    await fixture.go('party');
    for (let step = 0; step < 3; step++) answer();
    await fixture.settle();
    expect(bar()).toMatch(
      /^\d+% of 500 fights won\. Last change: Rogue 1 is added\. See the results$/,
    );
    expect(said()).toContain('fights');

    await press('.bar__text a');
    expect(url()).toBe('/encounter-simulator/results');
    expect(find('.bar__text a')).toBeNull();
    await fixture.go('party');
    expect(find('.bar__text a')).toBeNull();
  });

  it('says in the bar that a fight failed elsewhere, until it is looked at', async () => {
    await open();
    await add('Rogue');
    await play();
    await fixture.go('encounter');
    http.expectOne(SIMULATE_URL).flush({}, { status: 500, statusText: 'No' });
    await fixture.settle();
    const failed = bar();
    expect(failed).toMatch(/\. See the results$/);
    expect(failed).toContain(said());

    await press('.bar__text a');
    expect(url()).toBe('/encounter-simulator/results');
    expect(clean(find('app-fight-result'))).toContain(said());
    await fixture.go('encounter');
    expect(find('.bar__text a')).toBeNull();
  });

  it('says in the bar that a fight stopped early, with what was won until then', async () => {
    await open();
    await add('Rogue');
    await play();
    await fixture.go('party');
    answer();
    http.expectOne(SIMULATE_URL).flush({}, { status: 500, statusText: 'No' });
    await fixture.settle();
    expect(bar()).toMatch(
      /\. \d+% of 50 fights won\. Last change: Rogue 1 is added\. See the results$/,
    );
  });

  it('points to no result for a fight that was refused', async () => {
    await open();
    await add('Rogue');
    await play();
    await fixture.go('party');
    await refuse([{ field: 'party[0].level', message: 'too high' }]);
    expect(reasons()).toHaveLength(1);
    expect(find('.bar__text a')).toBeNull();
  });

  it('says on every sub-page what was wrong with the stored party', async () => {
    localStorage.setItem(STORAGE_KEY, '{broken');
    await open('encounter');
    expect(clean(find('.party__notice'))).toContain('could not be read');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{broken');
  });

  it('opens no editor for a character that is gone on arrival', async () => {
    await open('encounter');
    const gone = { id: 99, part: 'basics', said: 'Too high.' } as const;
    fixture.desk.goTo(gone);
    await fixture.settle();
    expect(url()).toBe('/encounter-simulator/party');
    // From here at once, so that an error is not lost in the router.
    expect(() => fixture.desk.goTo(gone)).not.toThrow();
    expect(fixture.desk.editAt()).toBeNull();
  });

  it('shows a refusal on the sub-page one is on, and moves the focus to it', async () => {
    await open();
    await add('Rogue');
    await play();
    await fixture.go('party');
    await refuse([{ field: 'party[0].level', message: 'Bad level.' }]);
    expect(url()).toBe('/encounter-simulator/party');
    expect(reasons()).toEqual(['Rogue 1, name, class, level and role: Bad level.']);
    expect(focused()).toBe(find('.blocks'));
  });

  it('leads from a reason on Encounter to the part of the character on Party, and back', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        v: 1,
        level: 5,
        heroes: [
          {
            id: 1,
            name: 'Ash',
            classSlug: 'fighter',
            role: 'tank',
            level: 5,
            species: { species: 'elf' },
          },
        ],
        fight: {},
      }),
    );
    await open('encounter');
    // "Back" of the browser, which a bootstrapped site listens to.
    TestBed.inject(Router).setUpLocationChangeListener();
    TestBed.tick();
    for (const request of http.match((r) => r.url === SPECIES_URL)) {
      request.flush(speciesList('fighter', 5));
    }
    fixture.detectChanges();
    await play();
    http.expectNone(SIMULATE_URL);
    expect(url()).toBe('/encounter-simulator/encounter');
    expect(reasons()).toEqual([expect.stringContaining('lineage')]);
    expect(focused()).toBe(find('.blocks'));

    await press('.errors__go');
    expect(url()).toBe('/encounter-simulator/party');
    expect(find<HTMLDialogElement>('dialog.editor')!.open).toBe(true);
    expect(clean(find('dialog.editor'))).toContain('Lineage');

    await press('.editor__x');
    TestBed.inject(Location).back();
    // The router follows the browser a task later.
    await new Promise((done) => setTimeout(done));
    await fixture.settle();
    expect(url()).toBe('/encounter-simulator/encounter');
  });

  it('asks for the lists of the party also where no card of it is shown', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        v: 1,
        level: 5,
        heroes: [
          {
            id: 1,
            name: 'Ash',
            classSlug: 'wizard',
            role: 'controller',
            level: 5,
            species: { species: 'elf' },
            feats: [{ feat: 'alert', from: 'other' }],
            spells: { prepared: [] },
            items: [{ item: 'bag-of-holding' }],
          },
        ],
        fight: {},
      }),
    );
    await open('results');
    TestBed.tick();
    const asked = http.match((r) => r.method === 'GET').map((r) => r.request.url);
    expect(asked.sort()).toEqual([FEATS_URL, ITEMS_URL, SPECIES_URL, SPELLS_URL]);
  });

  it('opens the editor at once for a reason of the sub-page one is on', async () => {
    await open();
    await add('Rogue');
    await play();
    await fixture.go('party');
    await refuse([{ field: 'party[0].level', message: 'Bad level.' }]);
    const before = TestBed.inject(Location).getState();
    await press('.errors__go');
    expect(url()).toBe('/encounter-simulator/party');
    expect(find<HTMLDialogElement>('dialog.editor')!.open).toBe(true);
    expect(focused()).not.toBe(find('h2.page-title'));
    expect(TestBed.inject(Location).getState()).not.toEqual(before);
  });

  it('leads from a reason about the encounter to the Encounter Builder', async () => {
    await open('encounter');
    await press('input[name="fight-mode"][value="monsters"]');
    http.match((r) => r.method === 'GET');
    await fixture.go('party');
    await add('Rogue');
    await play();
    expect(url()).toBe('/encounter-simulator/party');
    expect(reasons()).toEqual(['Pick at least one monster.']);

    await press('.errors__go');
    expect(url()).toBe('/encounter-simulator/encounter');
    expect(focused()).toBe(find('app-fight-picker .errors'));
  });

  it('undoes on another sub-page, says what, and keeps the focus on "Undo"', async () => {
    await open();
    await add('Rogue');
    await add('Fighter');
    await fixture.go('encounter');
    find('.bar__undo')!.focus();
    await press('.bar__undo');
    expect(said()).toBe('Undone: Fighter 1 is added.');
    expect(focused()).toBe(find('.bar__undo'));
    expect(url()).toBe('/encounter-simulator/encounter');

    // The last step: the button goes, and the sentence beside it takes the focus.
    await press('.bar__undo');
    expect(find('.bar__undo')).toBeNull();
    expect(focused()).toBe(find('.bar__text'));
    await fixture.go('party');
    expect(names()).toEqual([]);
  });
});
