import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulate } from '../../dev/party.fixture';
import { SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';

describe('the bar and the old result of the Encounter Simulator', () => {
  let fixture: Simulator;
  let page: HTMLElement;
  let http: HttpTestingController;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const tap = (name: string, within: Element = page) => {
    const found = [...within.querySelectorAll('button')].find((b) => clean(b) === name);
    expect(found, `button "${name}"`).toBeTruthy();
    found!.click();
    fixture.detectChanges();
  };
  const add = (className: string) => {
    if (!page.querySelector('.class-choice')) tap('Add a character');
    tap(className);
    http.match((r) => r.url === '/api/party/monsters');
  };
  const playButton = () => find<HTMLButtonElement>('.bar__play');
  // "Play" leads to the results, so this is waited for.
  const play = async () => {
    playButton().click();
    fixture.detectChanges();
    await fixture.settle();
  };
  const answer = () => {
    const request = http.expectOne(SIMULATE_URL);
    request.flush(simulate(request.request.body as SimulateRequest));
    fixture.detectChanges();
  };
  const answerAll = () => {
    for (let step = 0; step < 3; step++) answer();
  };
  const barText = () => clean(find('.bar__text'));
  const old = () => (find('.result-old') ? clean(find('.result-old')) : '');
  const note = (what: string) =>
    `This result is from before your changes. ${what} Play again to see what they do.`;
  const undo = () => tap('Undo', find('app-party-bar'));
  const openCard = (index: number) => {
    const toggle = page.querySelectorAll<HTMLButtonElement>('.card__toggle')[index];
    if (toggle.getAttribute('aria-expanded') === 'true') return;
    toggle.click();
    fixture.detectChanges();
  };
  // The editor on the name, class, level and role of one character.
  const basics = (index = 0) => {
    const id = Number(page.querySelectorAll<HTMLElement>('app-hero-card')[index].dataset['hero']);
    const at = fixture.desk.editAt();
    if (at?.id !== id || at.part !== 'basics') {
      openCard(index);
      const card = page.querySelectorAll('app-hero-card')[index];
      card.querySelector<HTMLElement>('.row[data-part="basics"]')!.click();
      fixture.detectChanges();
    }
    return page.querySelector<HTMLElement>('dialog.editor')!;
  };
  const nameField = (index = 0) => basics(index).querySelector<HTMLInputElement>('#hero-name')!;
  const type = (field: HTMLInputElement, value: string) => {
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  // The party is changed on its own sub-page; the result is looked at on another.
  const change = async (what: () => void) => {
    await fixture.go('party');
    what();
    await fixture.go('results');
  };
  const level = (value: string) =>
    change(() => type(find<HTMLInputElement>('.party__level input'), value));

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    fixture = await mountSimulator();
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
  });

  afterEach(() => fixture.destroy());

  it('has the only "Play" and says what it would play', async () => {
    expect(barText()).toBe('Add a character first.');
    expect(clean(playButton())).toBe('Play');
    expect(
      [...page.querySelectorAll('button')].filter((b) => clean(b).startsWith('Play')),
    ).toHaveLength(1);
    add('Rogue');
    expect(barText()).toBe('Rogue 1 is added. 1 of 6.');
    undo();
    expect(barText()).toBe('Add a character first.');
  });

  it('asks for a character when "Play" is tapped without one', async () => {
    await play();
    expect(find('.blocks')).toBeTruthy();
    http.expectNone(SIMULATE_URL);
  });

  it('says "Playing…" and takes no second tap while the fight plays', async () => {
    add('Rogue');
    await play();
    expect(clean(playButton())).toBe('Playing…');
    expect(playButton().getAttribute('aria-disabled')).toBe('true');
    await play();
    answerAll();
    expect(clean(playButton())).toBe('Play again');
    expect(playButton().getAttribute('aria-disabled')).toBeNull();
  });

  it('moves the focus to the result when it arrives and the focus is still on "Play"', async () => {
    add('Rogue');
    await fixture.go('results');
    playButton().focus();
    await play();
    answer();
    TestBed.tick();
    expect(document.activeElement).toBe(find('.result-title'));
  });

  it('calls a result old from a change until that change is undone', async () => {
    add('Rogue');
    add('Bard');
    await play();
    answerAll();
    expect(old()).toBe('');
    await level('7');
    expect(old()).toBe(note('The whole party is level 7.'));
    undo();
    expect(old()).toBe('');
  });

  it('keeps a result current through a new name', async () => {
    add('Rogue');
    await play();
    answerAll();
    await change(() => type(nameField(), 'Wren'));
    expect(old()).toBe('');
  });

  it('calls a result old after another order and after another fight', async () => {
    add('Rogue');
    add('Bard');
    await play();
    answerAll();
    await change(() => {
      openCard(0);
      tap('Copy Rogue 1');
    });
    expect(old()).toBe(note('Rogue 2 is added.'));
    undo();
    await fixture.go('encounter');
    find<HTMLInputElement>('input[name="fight-mode"][value="cr"]').click();
    fixture.detectChanges();
    await fixture.go('results');
    expect(old()).toBe(note('The encounter is changed.'));
  });

  it('says in the bar that the result is old when no change is left to take back', async () => {
    add('Rogue');
    await play();
    answerAll();
    await level('7');
    expect(barText()).toBe('The whole party is level 7.');
    undo();
    undo();
    expect(barText()).toBe('The result is from before your changes.');
    expect(find('.bar__undo')).toBeNull();
  });

  it('shows the percentage of the fight before this one after the next result', async () => {
    add('Rogue');
    await play();
    answerAll();
    expect(find('.since__sum')).toBeNull();
    const first = clean(find('.chance')).match(/\d+%/)![0];
    await level('7');
    await play();
    answerAll();
    expect(old()).toBe('');
    expect(clean(find('.since__sum'))).toContain(`: ${first} then, `);
  });

  it('gives each character of the result a place to be found', async () => {
    add('Rogue');
    await play();
    answerAll();
    const name = find('#did-1');
    expect(clean(name)).toBe('Rogue 1');
    expect(name.getAttribute('tabindex')).toBe('-1');
  });
});

describe('the height of the bar', () => {
  const watched: { resize: () => void; bar?: Element; box?: string; left: boolean }[] = [];
  const root = document.documentElement;
  const written = () => root.style.getPropertyValue('--bar');

  beforeEach(() => {
    // Nothing is laid out here: the test says when the size of the bar changes.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly one: (typeof watched)[number];
        constructor(resize: () => void) {
          this.one = { resize, left: false };
          watched.push(this.one);
        }
        observe(bar: Element, options: ResizeObserverOptions) {
          this.one.bar = bar;
          this.one.box = options.box;
        }
        disconnect() {
          this.one.left = true;
        }
      },
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('is written down for the page to keep clear of, as long as the bar is there', async () => {
    const fixture = await mountSimulator();
    const [{ resize, bar, box }] = watched;
    expect(bar).toBe(fixture.nativeElement.querySelector('app-party-bar'));
    // The frame and the padding are part of what covers the page.
    expect(box).toBe('border-box');

    Object.defineProperty(bar, 'offsetHeight', { value: 92, configurable: true });
    resize();
    expect(written()).toBe('92px');

    fixture.destroy();
    expect(watched[0].left).toBe(true);
    expect(written()).toBe('');
  });
});
