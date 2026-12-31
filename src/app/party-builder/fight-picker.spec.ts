import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MonsterListRow } from '../core/game-data/game-data.service';
import { DEFAULT_FIGHT } from '../core/party/party.model';
import { FightPicker, SEARCH_DELAY_MS } from './fight-picker';

describe('FightPicker', () => {
  let fixture: ComponentFixture<FightPicker>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const settings = () => fixture.componentInstance.settings();
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  };
  const search = async (query: string) => {
    const box = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    box.value = query;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS);
    fixture.detectChanges();
  };
  const list = async (items: object[], nextCursor: string | null = null) => {
    const request = http.expectOne((r) => r.url === '/api/party/monsters');
    expect(request.request.params.get('limit')).toBe('20');
    request.flush({ items, nextCursor });
    await settle();
  };
  const monsters = [
    { slug: 'wolf', name: 'Wolf', cr: 0.25, hasAttack: true },
    { slug: 'shrieker-fungus', name: 'Shrieker Fungus', cr: 0, hasAttack: false },
  ];

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [FightPicker],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(FightPicker);
    fixture.componentRef.setInput('settings', { ...DEFAULT_FIGHT, mode: 'monsters' });
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    vi.useRealTimers();
  });

  it('has the name of the search field written above it', () => {
    const box = page.querySelector('input[type="search"]')!;
    expect(box.closest('label')!.textContent!.trim()).toBe('Find a monster by name');
  });

  it('searches only from the second letter on', async () => {
    await search('w');
    http.expectNone(() => true);
    await search('wo');
    await list(monsters);
    expect(page.textContent).toContain('Wolf');
  });

  it('adds a monster, counts it up and keeps to 30', async () => {
    await search('wo');
    await list(monsters, 'more');
    const [wolf, shrieker] = page.querySelectorAll<HTMLButtonElement>('.rows .btn');
    expect(shrieker.disabled).toBe(true);
    expect(page.textContent).toContain('No attack the simulator can play.');
    expect(page.textContent).toContain('More monsters match.');

    wolf.click();
    wolf.click();
    fixture.detectChanges();
    expect(settings().picks).toEqual([{ slug: 'wolf', name: 'Wolf', cr: 0.25, count: 2 }]);

    // The counts are changed in "This encounter"; here they arrive as settings.
    fixture.componentRef.setInput('settings', {
      ...settings(),
      picks: [{ slug: 'wolf', name: 'Wolf', cr: 0.25, count: 30 }],
    });
    fixture.detectChanges();
    expect(wolf.disabled).toBe(true);
    wolf.click();
    expect(settings().picks[0].count).toBe(30);
  });

  // Nothing is laid out here: the bar and the button say where they stand.
  it('keeps the pressed "Add" above the bar, which the first pick can make higher', async () => {
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const bar = document.body.appendChild(document.createElement('app-party-bar'));
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 600 } as DOMRect);
    await search('wo');
    await list(monsters);
    const wolf = page.querySelector<HTMLButtonElement>('.rows .btn')!;
    vi.spyOn(wolf, 'getBoundingClientRect').mockReturnValue({ bottom: 640 } as DOMRect);

    wolf.click();
    await settle();
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 48);
    bar.remove();
    scroll.mockRestore();
  });

  it('says so when the list does not load, and offers to try again', async () => {
    await search('wo');
    http
      .expectOne((r) => r.url === '/api/party/monsters')
      .flush({}, { status: 502, statusText: 'No' });
    await settle();
    expect(page.textContent).toContain('The monster list did not load');

    page.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await settle();
    await list(monsters);
    expect(page.textContent).toContain('Wolf');
    expect(document.activeElement).toBe(page.querySelector('input[type="search"]'));
  });

  it.each([
    [429, { code: 'busy' }, 'The simulator is busy with other people’s fights.'],
    [503, { code: 'closed' }, 'The encounter simulator is switched off for now.'],
  ])('says why the list did not come with a %i', async (status, body, message) => {
    await search('wo');
    http
      .expectOne((r) => r.url === '/api/party/monsters')
      .flush(body, { status, statusText: 'No' });
    await settle();
    expect(page.textContent).toContain(message);
  });

  it('says of a broken answer that it cannot be read', async () => {
    await search('wo');
    http
      .expectOne((r) => r.url === '/api/party/monsters')
      .error(new ProgressEvent('error'), { status: 200, statusText: 'OK' });
    await settle();
    expect(page.textContent).toContain('The simulator sent an answer this page cannot read.');
  });

  const row = (slug: string, xp: number) => ({ monsterSlug: slug, xp }) as MonsterListRow;

  it('gives a found monster "Details" and its XP only where the site\u2019s list knows it', async () => {
    fixture.componentRef.setInput('monsters', new Map([['wolf', row('wolf', 50)]]));
    await search('wo');
    await list(monsters);
    const [wolf, shrieker] = page.querySelectorAll('app-monster-line');
    expect(wolf.textContent!.replace(/\s+/g, ' ')).toContain('CR 1/4, 50 XP');
    expect(wolf.querySelector('button.details')!.getAttribute('aria-expanded')).toBe('false');
    expect(shrieker.textContent).not.toContain('XP');
    expect(shrieker.querySelector('button.details')).toBeNull();
    // The room of the button is kept, and nobody is told of it.
    expect(shrieker.querySelector('.details--none')!.getAttribute('aria-hidden')).toBe('true');
  });

  const choose = (name: string, value: string) => {
    page.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!.click();
    fixture.detectChanges();
  };
  const chosen = (name: string) =>
    page.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!.value;
  const pick = (value: string) => {
    const select = page.querySelector('select')!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const text = () => page.textContent!.replace(/\s+/g, ' ');
  const show = () => {
    fixture.componentRef.setInput('settings', DEFAULT_FIGHT);
    fixture.detectChanges();
  };

  it('offers the three ways, the Challenge Rating between the two others', () => {
    show();
    const ways = [...page.querySelectorAll('input[name="fight-mode"]')];
    const said = (input: Element, attribute: string) =>
      page.querySelector(`#${input.getAttribute(attribute)}`)!.textContent!.trim();
    expect(ways.map((input) => said(input, 'aria-labelledby'))).toEqual([
      'By difficulty',
      'By Challenge Rating',
      'Pick monsters',
    ]);
    expect(ways.map((input) => said(input, 'aria-describedby'))).toEqual([
      'A size from the book, for your party.',
      'As big as one monster of that rating.',
      'Name each one, up to 30.',
    ]);
  });

  it('keeps the three ways one group of radio buttons', () => {
    show();
    const ways = [...page.querySelectorAll<HTMLInputElement>('input[name="fight-mode"]')];
    // Native radios of one name: one choice, and the arrow keys move it.
    expect(ways.map((input) => input.type)).toEqual(['radio', 'radio', 'radio']);
    expect(new Set(ways.map((input) => input.closest('fieldset'))).size).toBe(1);
    expect(ways[0].closest('fieldset')!.querySelector('legend')!.textContent).toBe(
      'How to choose the fight',
    );
    expect(ways.some((input) => input.hasAttribute('tabindex'))).toBe(false);
    ways[2].click();
    fixture.detectChanges();
    expect(ways.map((input) => input.checked)).toEqual([false, false, true]);
    expect(settings().mode).toBe('monsters');
  });

  it('offers every rating the simulator has a monster of, and starts at 5 and one monster', () => {
    show();
    choose('fight-mode', 'cr');
    const select = page.querySelector('select')!;
    expect(select.closest('label')!.textContent).toContain('Challenge Rating');
    expect([...select.options].map((option) => option.text).join(' ')).toBe(
      '1/8 1/4 1/2 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 19 20 21 22 23 24 30',
    );
    expect(select.selectedOptions[0].text).toBe('5');
    expect(chosen('shape')).toBe('single');
    expect(page.querySelectorAll('select')).toHaveLength(1);
    expect(page.querySelector('input[name="difficulty"]')).toBeNull();
    expect(text()).not.toContain('percentage');
    expect(text()).not.toContain('%');
  });

  it('says what a rating means, and for a group what it is worth', () => {
    const book =
      'By the book, one monster whose Challenge Rating equals the party’s level is worth about as much XP as a Low fight for four characters.';
    const together = 'The group together is worth as much XP as one monster of this rating.';
    show();
    expect(text()).not.toContain(book);
    choose('fight-mode', 'cr');
    expect(text()).toContain(book);
    expect(text()).not.toContain(together);
    for (const shape of ['pack', 'swarm', 'mixed']) {
      choose('shape', shape);
      expect(text(), shape).toContain(`${book} ${together}`);
    }
    choose('shape', 'single');
    expect(text()).not.toContain(together);
  });

  it('keeps what each way had while switching, the kind of group too', () => {
    show();
    choose('difficulty', 'high');
    choose('shape', 'swarm');
    pick('50');

    choose('fight-mode', 'cr');
    expect(chosen('shape')).toBe('single');
    pick('0.25');
    choose('shape', 'pack');

    choose('fight-mode', 'monsters');
    choose('fight-mode', 'difficulty');
    expect([chosen('difficulty'), chosen('shape')]).toEqual(['high', 'swarm']);
    expect(page.querySelector('select')!.selectedOptions[0].text).toBe('50% more');

    choose('fight-mode', 'cr');
    expect(chosen('shape')).toBe('pack');
    expect(page.querySelector('select')!.selectedOptions[0].text).toBe('1/4');
    expect(settings()).toMatchObject({
      mode: 'cr',
      cr: 0.25,
      crShape: 'pack',
      difficulty: 'high',
      percent: 50,
      shape: 'swarm',
    });
  });

  it('writes the difficulty, percentage and kind of group into the settings', () => {
    fixture.componentRef.setInput('settings', DEFAULT_FIGHT);
    fixture.detectChanges();
    page.querySelector<HTMLInputElement>('input[name="difficulty"][value="high"]')!.click();
    page.querySelector<HTMLInputElement>('input[name="shape"][value="swarm"]')!.click();
    expect(page.textContent).toContain('Harder or easier than that');
    const percent = page.querySelector('select')!;
    expect(percent.selectedOptions[0].text).toBe('As the book says');
    percent.value = '-25';
    percent.dispatchEvent(new Event('change'));
    expect(settings()).toMatchObject({ difficulty: 'high', shape: 'swarm', percent: -25 });
  });
});
