import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';

// How the Party Builder is laid out. The widths of its columns are CSS, which no spec here sees.
describe('the Party Builder page', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const all = <T extends HTMLElement = HTMLElement>(selector: string) => [
    ...page.querySelectorAll<T>(selector),
  ];
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector);
  const redraw = async () => {
    fixture.detectChanges();
    TestBed.tick();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const click = async (element: HTMLElement | string) => {
    (typeof element === 'string' ? find(element)! : element).click();
    await redraw();
  };
  const button = (label: string) => all('button').find((b) => clean(b) === label)!;
  const add = async (className: string) => {
    if (!find('.class-choice')) await click('.add-hero');
    await click(button(className));
    http.match((r) => r.method === 'GET');
  };
  const openCard = async (index: number) => {
    const toggle = all('.card__toggle')[index];
    if (toggle.getAttribute('aria-expanded') !== 'true') await click(toggle);
  };
  const act = async (index: number, selector: string) => {
    await openCard(index);
    await click(all('app-hero-card')[index].querySelector<HTMLElement>(selector)!);
  };
  const names = () => all('.hero__name').map(clean);
  /** What stands in each place of the list of cards. */
  const places = () =>
    all('.cards > li').map((li) =>
      li.querySelector('.hero__name') ? clean(li.querySelector('.hero__name')!) : clean(li),
    );
  const follows = (first: string, second: string) =>
    find(first)!.compareDocumentPosition(find(second)!) === Node.DOCUMENT_POSITION_FOLLOWING;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = await mountSimulator();
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
  });

  afterEach(() => fixture.destroy());

  it('has the classes and nothing to add to with nobody', () => {
    expect(find('.party.panel app-empty-state')).not.toBeNull();
    expect(all('.class-choice button')).toHaveLength(12);
    expect(find('.cards')).toBeNull();
    expect(find('.add-hero')).toBeNull();
    expect(find('.party__level')).toBeNull();
    expect(find('.party__kept')).toBeNull();
    expect(clean(find('.party__head')!)).toContain('0 of 6');
  });

  it('gives each character a place in a list, with "Add a character" in the last', async () => {
    await add('Fighter');
    await add('Rogue');

    expect(find('.party.panel')).toBeNull();
    expect(places()).toEqual(['Fighter 1', 'Rogue 1', 'Add a character']);
  });

  it('opens the classes below the cards, and closes them again', async () => {
    await add('Fighter');
    expect(follows('.cards', '.class-choice')).toBe(true);
    expect(follows('.class-choice', '.party__kept')).toBe(true);
    expect(find('.add-hero')!.getAttribute('aria-expanded')).toBe('true');

    await click('.add-hero');
    expect(find('.class-choice')).toBeNull();
    expect(find('.add-hero')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the focus on the class that was picked, from the first one on', async () => {
    const fighter = button('Fighter');
    fighter.focus();
    await click(fighter);
    expect(document.activeElement).toBe(fighter);

    await click(fighter);
    expect(names()).toEqual(['Fighter 1', 'Fighter 2']);
    expect(document.activeElement).toBe(fighter);
  });

  it('keeps the tile with five characters, and says that six are all', async () => {
    for (let n = 0; n < 5; n++) await add('Rogue');
    expect(places()).toHaveLength(6);
    expect(places().at(-1)).toBe('Add a character');
    expect(find('.party__full')).toBeNull();

    await add('Rogue');
    expect(places()).toHaveLength(6);
    expect(find('.add-hero')).toBeNull();
    expect(find('.class-choice')).toBeNull();
    expect(clean(find('.party__full')!)).toBe('The party is full.');
    expect(follows('.cards', '.party__full')).toBe(true);
  });

  it('closes the classes when a card fills the party', async () => {
    await add('Fighter');
    expect(find('.class-choice')).not.toBeNull();
    await act(0, '.card__fill');

    expect(names()).toHaveLength(6);
    expect(find('.class-choice')).toBeNull();
  });

  it('keeps the classes closed once a full party has lost a card again', async () => {
    await add('Fighter');
    await act(0, '.card__fill');
    await act(0, '.card__remove');

    expect(find('.add-hero')).not.toBeNull();
    expect(find('.class-choice')).toBeNull();
    expect(find('.add-hero')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('is gone through with Tab in the order in which it is read', async () => {
    await add('Fighter');
    await act(0, '.card__fill');
    await click(all('.card__toggle')[0]);

    const stops = all('app-party-page :is(a[href], button, input, select, [tabindex="0"])');
    const called = (stop: HTMLElement) =>
      clean(stop.querySelector('.hero__name') ?? stop) || stop.id;
    expect(stops.map(called)).toEqual([
      'One level lower for everyone',
      'party-level',
      'One level higher for everyone',
      ...names(),
      'Start afresh',
    ]);
    // Nothing is taken out of its place in that order.
    expect(all('app-party-page [tabindex]:not([tabindex="-1"])')).toHaveLength(0);
  });

  it('puts a copy in the place before "Add a character", with the focus on it', async () => {
    await add('Fighter');
    await add('Rogue');
    await act(0, '.card__copy');

    expect(places()).toEqual(['Fighter 1', 'Rogue 1', 'Fighter 2', 'Add a character']);
    expect(document.activeElement).toBe(all('.card__toggle')[2]);
  });

  it('moves a card from place to place and keeps the focus on the button', async () => {
    await add('Fighter');
    await add('Rogue');

    await act(0, '.card__down');
    expect(places()).toEqual(['Rogue 1', 'Fighter 1', 'Add a character']);
    expect(document.activeElement).toBe(all('app-hero-card')[1].querySelector('.card__down'));

    await click(document.activeElement as HTMLElement);
    expect(clean(find('[role="status"]')!)).toBe('Fighter 1 is last already.');
    await click(all('app-hero-card')[1].querySelector<HTMLElement>('.card__up')!);
    expect(places()).toEqual(['Fighter 1', 'Rogue 1', 'Add a character']);
    expect(document.activeElement).toBe(all('app-hero-card')[0].querySelector('.card__up'));
  });

  // Nothing is laid out here: the bar and the button say where they stand.
  it('keeps the picked class above the bar, which the new card pushes it under', async () => {
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const stands = (element: Element, top: number, bottom: number) =>
      vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ top, bottom } as DOMRect);
    stands(find('app-party-bar')!, 600, 660);
    stands(button('Fighter'), 596, 640);

    await add('Fighter');
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 48);
    scroll.mockRestore();
  });

  it('scrolls after the picked class, which each new card pushes down', async () => {
    let scrolled = 0;
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(((_: number, by: number) => {
      scrolled += by;
    }) as typeof window.scrollBy);
    await add('Fighter');
    vi.spyOn(find('app-party-bar')!, 'getBoundingClientRect').mockReturnValue({
      top: 600,
    } as DOMRect);
    vi.spyOn(button('Fighter'), 'getBoundingClientRect').mockImplementation(() => {
      const top = 300 + 116 * all('app-hero-card').length - scrolled;
      return { top, bottom: top + 44 } as DOMRect;
    });

    await add('Fighter');
    expect(scrolled).toBe(116);
    scroll.mockRestore();
  });

  it('leads to the first class after "Start afresh"', async () => {
    await add('Fighter');
    await click(button('Start afresh'));

    expect(document.activeElement).toBe(find('.class-choice button'));
    expect(find('.add-hero')).toBeNull();
  });

  it('wakes the simulator on "Add a character" with a party that was kept', async () => {
    fixture.editing.heroes.set([
      { id: 1, name: 'Wren', classSlug: 'fighter', level: 5, role: 'tank' },
    ]);
    await redraw();

    await click('.add-hero');
    expect(http.match((r) => r.method === 'GET').map((r) => r.request.urlWithParams)).toEqual([
      '/api/party/monsters?limit=1',
    ]);
    expect(find('.class-choice')).not.toBeNull();
  });
});
