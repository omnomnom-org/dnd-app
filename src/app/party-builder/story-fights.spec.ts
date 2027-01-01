import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIGHT_62, toldFight } from '../core/party/party-fights.fixture';
import { PartyResult, readAnswer } from '../core/party/party-result';
import { mergeResults } from '../core/party/party-steps';
import { CLOSE_150, CLOSE_300, CLOSE_50 } from '../core/party/party-story.fixture';
import { SIMULATE_URL } from '../core/party/party.service';
import { Fight, Hero } from '../core/party/party.model';
import { FightResult } from './fight-result';

// A fight the party lost in three rounds, everybody down and nobody killed.
const LOST = `
hero     Brakka              hero                44
hero-2   Sister Wren         hero-2              38
hero-3   Orlo                hero-3              32
hero-4   Nim                 hero-4              38
enemy-0  Young Black Dragon  young-black-dragon  127
enemy-1  Wyvern              wyvern              127
R1
enemy-0 attacked
  Acid Breath: hero -20, hero-2 -20, hero-3 -32 zero, hero-4 -20
end hero 24, hero-2 18, hero-3 0 down, hero-4 18
R2
enemy-0 attacked
  Rend: hero -24 zero
  Rend: hero-2 -18 zero
end hero 0 down, hero-2 0 down
R3
enemy-0 attacked
  Rend: hero-4 -18 zero
end hero-4 0 down`;

const won = () => toldFight(FIGHT_62, 3, 62, 0);
const lost = () => toldFight(LOST, 3, 7, 4);
// What the third answer names: both are fights of its 300. The most common ending is shown
// first, here the lost one.
const NAMED = [
  { step: 0, seed: 3, run: 62, rounds: 6 },
  { step: 4, seed: 3, run: 7, rounds: 3 },
];

const heroes: Hero[] = ['Brakka', 'Sister Wren', 'Orlo', 'Nim'].map((name, i) => ({
  id: i + 1,
  name,
  classSlug: 'fighter',
  role: 'tank',
  level: 5,
}));
const fight: Fight = { kind: 'difficulty', difficulty: 'moderate', percent: 0, shape: 'mixed' };
const enemies = [
  { slug: 'young-black-dragon', name: 'Young Black Dragon', count: 1, cr: 7 },
  { slug: 'wyvern', name: 'Wyvern', count: 1, cr: 6 },
];
const member = () => ({ side: 'party', avgDamageDealt: 10, hero: {} });

// A result as the page has it: three answers of 50, 150 and 300 fights, added up.
function result(examples: readonly object[] = NAMED): PartyResult {
  const step = (runs: number, story: { ladder: number[]; [part: string]: unknown }) =>
    readAnswer({
      runs,
      winRate: { point: (story.ladder[0] + story.ladder[1] + story.ladder[2]) / runs },
      engine: { rulesVersion: 7 },
      members: heroes.map(member),
      story,
    })!;
  const merged = mergeResults(
    mergeResults(step(50, CLOSE_50), step(150, CLOSE_150)),
    step(300, { ...CLOSE_300, examples }),
  );
  return { ...merged, fight: { ...merged.fight, enemies } };
}

describe('Fights to look at', () => {
  let fixture: ComponentFixture<FightResult>;
  let page: HTMLElement;
  let http: HttpTestingController;

  const show = (of: PartyResult | null) => {
    const state = { playing: !of, waking: false, wait: null, result: of, failure: null };
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('standing', of && { played: { heroes, fight }, result: of });
    fixture.detectChanges();
  };
  const all = (selector: string, within: Element = page) =>
    [...within.querySelectorAll(selector)].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
  const panel = () => page.querySelector('#results-fights')?.closest('.panel') ?? null;
  const said = () => all('app-story-fights [role="status"]')[0];
  const links = () => all('app-page-links a');
  const button = (name: string) =>
    [...page.querySelectorAll('button')].find((each) => each.textContent!.trim() === name)!;

  /** The one request under way, once the panel's code has come and asked. */
  const request = () =>
    vi.waitFor(() => {
      fixture.detectChanges();
      const found = http.match(SIMULATE_URL);
      expect(found).toHaveLength(1);
      return found[0];
    });
  const answer = (to: TestRequest, body: object) => {
    to.flush(body);
    fixture.detectChanges();
  };
  const told = (...storyFights: object[]) => ({ engine: { rulesVersion: 7 }, storyFights });
  const both = () => told(lost(), won());

  /** A result shown, and the panel's fights told. */
  const opened = async (of = result()) => {
    show(of);
    answer(await request(), both());
    return of;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FightResult],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(FightResult);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('has a panel of its own before what each one did, and a link to it', async () => {
    await opened();

    const headings = all('h3');
    expect(headings.indexOf('Fights to look at')).toBe(
      headings.indexOf('What each one did, per fight') - 1,
    );
    expect(links()).toContain('Fights to look at');
    expect(links().indexOf('Fights to look at')).toBe(links().indexOf('Each character') - 1);
    expect(page.querySelector('#results-fights')!.getAttribute('tabindex')).toBe('-1');
    expect(all('.hint', panel()!)[0]).toBe(
      'Real fights out of the 500, one for each ending worth a look. Each stands for itself: another fight with the same ending went differently in its details.',
    );
  });

  it('asks once, for the fights named, with one fight each', async () => {
    const of = result();
    show(of);
    const asked = await request();

    expect(asked.request.body.runs).toBe(1);
    expect(asked.request.body.storyFights).toEqual([
      { seed: 3, run: 7 },
      { seed: 3, run: 62 },
    ]);
    answer(asked, both());

    // Another look at the same result asks nothing; `verify` would tell.
    show(null);
    show(of);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(page.querySelector('app-story-fight')).not.toBeNull();
    });
  });

  it('shows one of the fights at a time, by a list of tabs', async () => {
    await opened();

    expect(all('[role="tab"]')).toEqual([
      expect.stringMatching(/^.+ · 227 of 500$/),
      expect.stringMatching(/^.+ · 175 of 500$/),
    ]);
    const tabs = [...page.querySelectorAll<HTMLElement>('[role="tab"]')];
    const panels = [...page.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    const state = () => [
      tabs.map((tab) => tab.getAttribute('aria-selected')),
      tabs.map((tab) => tab.tabIndex),
      panels.map((each) => each.hidden),
    ];
    const first = [
      ['true', 'false'],
      [0, -1],
      [false, true],
    ];
    const second = [
      ['false', 'true'],
      [-1, 0],
      [true, false],
    ];
    expect(state()).toEqual(first);
    expect(tabs.map((tab) => tab.getAttribute('aria-controls'))).toEqual(panels.map((p) => p.id));
    expect(panels.map((p) => p.getAttribute('aria-labelledby'))).toEqual(tabs.map((t) => t.id));
    expect(all('.chip', panels[0])).toEqual(['One fight: number 208 of 500']);
    expect(all('.chip', panels[1])).toEqual(['One fight: number 263 of 500']);

    tabs[1].click();
    fixture.detectChanges();
    expect(state()).toEqual(second);

    // Whether the key was taken from the page, which would scroll on it.
    const press = (from: HTMLElement, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      from.dispatchEvent(event);
      fixture.detectChanges();
      return event.defaultPrevented;
    };
    const moves: [number, string, number][] = [
      [1, 'ArrowRight', 0],
      [0, 'ArrowLeft', 1],
      [1, 'ArrowLeft', 0],
      [0, 'ArrowRight', 1],
      [1, 'Home', 0],
      [0, 'End', 1],
    ];
    for (const [from, key, to] of moves) {
      expect(press(tabs[from], key), key).toBe(true);
      expect(document.activeElement, key).toBe(tabs[to]);
      expect(state(), key).toEqual(to ? second : first);
    }
    expect(press(tabs[1], 'a')).toBe(false);
    expect(state()).toEqual(second);
  });

  it('draws each fight as a table of creature by round, and tells it in words', async () => {
    await opened();

    const shown = page.querySelectorAll('[role="tabpanel"]')[1];
    const region = shown.querySelector('.map')!;
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.getAttribute('aria-label')).toMatch(/^Fight number 263: /);
    expect(all('thead th[scope="col"]', shown)).toEqual([
      'Start',
      ...[1, 2, 3, 4, 5, 6].map((round) => `Round ${round}`),
    ]);
    expect(all('tbody th[scope="row"]', shown)).toHaveLength(6);
    // Every sign is a picture beside its words.
    const pictures = [...shown.querySelectorAll('td svg, td .hp')];
    expect(pictures.length).toBeGreaterThan(20);
    expect(pictures.filter((each) => !each.closest('[aria-hidden="true"]'))).toEqual([]);
    const words = shown.querySelector<HTMLDetailsElement>('details')!;
    expect(words.open).toBe(false);
    expect(all('summary', words)).toEqual(['This fight round by round, in words']);
    expect(all('ol > li > strong', words)).toEqual(
      [1, 2, 3, 4, 5, 6].map((round) => `Round ${round}`),
    );
    expect(all('.key li', shown)).not.toContain('3how many of a kind still stand');
  });

  it('has no tabs where there is one fight, and speaks of one', async () => {
    show(result([NAMED[0]]));
    answer(await request(), told(won()));

    expect(page.querySelector('[role="tablist"], [role="tab"], [role="tabpanel"]')).toBeNull();
    expect(all('app-story-fight .chip')).toEqual(['One fight: number 263 of 500']);
    expect(all('.hint', panel()!)[0]).toBe(
      'A real fight out of the 500. It stands for itself: another fight with the same ending went differently in its details.',
    );
  });

  it('says that it fetches, then that it could not, and asks again when told to', async () => {
    const of = result();
    show(of);
    const first = await request();
    expect(said()).toBe('Fetching the fights…');

    first.flush('busy', { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(said()).toBe('The fights could not be fetched just now.');
    expect(page.querySelector('app-story-fight')).toBeNull();
    // What stands above is as it was.
    expect(all('h3')).toContain('How the 500 fights ended');

    button('Try again').click();
    const second = await request();
    expect(said()).toBe('Fetching the fights…');
    expect(document.activeElement).toBe(page.querySelector('app-story-fights .box'));
    answer(second, both());
    expect(said()).toBe('');
    expect(page.querySelectorAll('app-story-fight')).toHaveLength(2);
    expect(button('Try again')).toBeUndefined();
  });

  it.each([
    [
      'the rules have moved on',
      { engine: { rulesVersion: 8 }, storyFights: [lost(), won()] },
      'These fights can no longer be shown. Play again.',
    ],
    [
      'only other fights are told',
      told({ ...lost(), roundCount: 7 }, { ...won(), roundCount: 7 }),
      'These fights cannot be shown.',
    ],
    ['none is told', told(), 'These fights cannot be shown.'],
  ])('shows no fight where %s, and says so', async (_, body, words) => {
    show(result());
    answer(await request(), body);

    expect(said()).toBe(words);
    expect(page.querySelector('app-story-fight, table, [role="tab"]')).toBeNull();
    expect(button('Try again')).toBeUndefined();
  });

  it.each([
    ['another fight', told(lost(), { ...won(), roundCount: 7 })],
    ['a fight too few', told(lost())],
  ])('shows the fight it can where the answer has %s, without a tab', async (_, body) => {
    show(result());
    answer(await request(), body);

    expect(said()).toBe('');
    expect(page.querySelectorAll('app-story-fight')).toHaveLength(1);
    expect(page.querySelector('app-story-fights [role="tab"]')).toBeNull();
  });

  it('shows the first tab again for another result', async () => {
    await opened();
    const tabs = () => [...page.querySelectorAll<HTMLElement>('app-story-fights [role="tab"]')];
    const selected = () => tabs().map((tab) => tab.getAttribute('aria-selected'));
    tabs()[1].click();
    fixture.detectChanges();
    expect(selected()).toEqual(['false', 'true']);

    await opened();

    expect(selected()).toEqual(['true', 'false']);
  });

  it('is not there at all where the simulator tells no fights', async () => {
    show(result());
    answer(await request(), { engine: { rulesVersion: 7 } });

    expect(panel()).toBeNull();
    expect(links()).not.toContain('Fights to look at');
  });

  it('is not there where the answer names no fight, or one that was not counted', () => {
    // Seed 9 is the seed of none of the three steps.
    for (const examples of [[], [{ ...NAMED[0], seed: 9 }]]) {
      show(result(examples));
      expect(all('h3')).toContain('How the 500 fights ended');
      expect(panel()).toBeNull();
      expect(links()).not.toContain('Fights to look at');
    }
  });

  it('never puts a late answer under another result', async () => {
    show(result());
    const first = await request();

    show(result([NAMED[0]]));
    const second = await request();
    expect(first.cancelled).toBe(true);
    expect(said()).toBe('Fetching the fights…');
    answer(second, told(won()));
    expect(page.querySelectorAll('app-story-fight')).toHaveLength(1);

    // What was told of one result goes when another takes its place.
    show(result());
    expect(said()).toBe('Fetching the fights…');
    expect(page.querySelector('app-story-fight')).toBeNull();
    answer(await request(), both());

    // Nor does a new play leave the fights of the last standing.
    show(null);
    expect(page.querySelector('app-story-fight')).toBeNull();
  });

  it('draws monsters of one kind as one row, and says how to read it', async () => {
    const two = [enemies[0], { ...enemies[1], count: 2 }];
    const table = LOST.replace('R1', 'enemy-2  Wyvern              wyvern              127\nR1');
    const of = result([NAMED[1]]);
    show({ ...of, fight: { ...of.fight, enemies: two } });
    answer(await request(), told(toldFight(table, 3, 7, 4)));

    expect(all('tbody th')).toHaveLength(6);
    expect(all('tbody tr.foe .count')).toContain('2');
    const counts = [...page.querySelectorAll('tbody .count')];
    expect(counts.filter((each) => !each.closest('[aria-hidden="true"]'))).toEqual([]);
    expect(all('.key li')).toContain('3how many of a kind still stand');
    expect(all('app-story-fight .hint')[0]).toContain(
      'In a row of several, the sign is the first of this list that goes for any of them, and a ' +
        'count stands in place of the second.',
    );
  });

  describe('until it comes near the view', () => {
    let near: (entries: { isIntersecting: boolean }[]) => void;
    let watched: Element | null;

    beforeEach(() => {
      watched = null;
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(seen: typeof near) {
            near = seen;
          }
          observe(element: Element) {
            watched = element;
          }
          disconnect() {
            watched = null;
          }
        },
      );
    });

    const place = () => page.querySelector<HTMLElement>('app-fights-place')!;

    it('asks nothing, and holds its place', async () => {
      show(result());
      await fixture.whenStable();

      expect(watched).toBe(place());
      expect(place().getAttribute('tabindex')).toBe('-1');
      expect(parseInt(place().style.minHeight)).toBeGreaterThan(400);
      near([{ isIntersecting: false }]);
      // Still watched: what is not in view loads nothing.
      expect(watched).toBe(place());
      http.expectNone(SIMULATE_URL);

      near([{ isIntersecting: true }]);
      expect(watched).toBeNull();
      answer(await request(), both());
      expect(place().style.minHeight).toBe('');
    });

    it('asks when a print is made of the page, and says what the print lacks', async () => {
      show(result());
      await fixture.whenStable();
      expect(all('.on-paper', place())).toEqual([
        'These fights were not fetched before printing. Print again to have them.',
      ]);

      window.dispatchEvent(new Event('beforeprint'));
      const asked = await request();
      expect(all('.on-paper', place())).toEqual(['Print again to have them.']);
      answer(asked, both());
      expect(page.querySelector('.on-paper')).toBeNull();
    });
  });
});
