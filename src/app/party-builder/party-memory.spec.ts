import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY } from '../core/party/party-draft';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { WRITE_DELAY_MS } from './party-editing';

describe('undo and memory of the Party Builder', async () => {
  let fixture: Simulator | null;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  // Opened once more in the same test, the site is loaded anew, with what a route keeps.
  const open = async () => {
    if (fixture) TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    fixture = await mountSimulator();
    page = fixture.nativeElement;
  };
  const button = (name: string, within: Element = page) => {
    const found = [...within.querySelectorAll('button')].find((b) => clean(b) === name);
    expect(found, `button "${name}"`).toBeTruthy();
    return found!;
  };
  const tap = (name: string, within?: Element) => {
    button(name, within).click();
    fixture!.detectChanges();
  };
  const type = (field: HTMLInputElement, value: string) => {
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture!.detectChanges();
  };
  const add = (className: string) => {
    if (!page.querySelector('.class-choice')) tap('Add a character');
    tap(className);
    TestBed.inject(HttpTestingController).match((r) => r.url === '/api/party/monsters');
  };
  const card = (index = 0) => page.querySelectorAll<HTMLElement>('app-hero-card')[index];
  const names = () => [...page.querySelectorAll('.hero__name')].map(clean);
  const subs = () => [...page.querySelectorAll('.hero__sub')].map(clean);
  const openCard = (index: number) => {
    const toggle = page.querySelectorAll<HTMLButtonElement>('.card__toggle')[index];
    if (toggle.getAttribute('aria-expanded') === 'true') return;
    toggle.click();
    fixture!.detectChanges();
  };
  // The editor on the name, class, level and role of one character.
  const basics = (index = 0) => {
    const id = Number(page.querySelectorAll<HTMLElement>('app-hero-card')[index].dataset['hero']);
    const at = fixture!.desk.editAt();
    if (at?.id !== id || at.part !== 'basics') {
      openCard(index);
      const card = page.querySelectorAll('app-hero-card')[index];
      card.querySelector<HTMLElement>('.row[data-part="basics"]')!.click();
      fixture!.detectChanges();
    }
    return page.querySelector<HTMLElement>('dialog.editor')!;
  };
  const nameField = (index = 0) => basics(index).querySelector<HTMLInputElement>('#hero-name')!;
  const levelOfAll = () => page.querySelector<HTMLInputElement>('.party__level input')!;
  const bar = () => page.querySelector('app-party-bar')!;
  const lastChange = () => clean(bar().querySelector('.bar__text')!);
  const undoButton = () => bar().querySelector('.bar__undo');
  const undo = () => tap('Undo', bar());
  const status = () => clean(page.querySelector('.visually-hidden[role="status"]')!);
  const notice = () => page.querySelector('.party__notice')?.textContent!.trim();
  const stored = () => localStorage.getItem(STORAGE_KEY);
  const storedNames = () =>
    (JSON.parse(stored()!) as { heroes: { name: string }[] }).heroes.map((h) => h.name);

  beforeEach(() => {
    fixture = null;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('writes the party a moment after a change and finds it again', async () => {
    await open();
    add('Rogue');
    expect(stored()).toBeNull();
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    expect(storedNames()).toEqual(['Rogue 1']);
    type(levelOfAll(), '11');
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    fixture!.destroy();

    await open();
    expect(names()).toEqual(['Rogue 1']);
    expect(subs()[0]).toContain('Rogue 11,');
    expect(levelOfAll().value).toBe('11');
    expect(clean(page)).toContain('This browser keeps the party and the encounter.');
    expect(undoButton()).toBeNull();
  });

  it('writes what is waiting when the window goes away or the page is left', async () => {
    await open();
    add('Rogue');
    window.dispatchEvent(new Event('pagehide'));
    expect(storedNames()).toEqual(['Rogue 1']);
    add('Bard');
    fixture!.destroy();
    expect(storedNames()).toEqual(['Rogue 1', 'Bard 1']);
  });

  it('says that the stored party cannot be read, and leaves it until something changes', async () => {
    localStorage.setItem(STORAGE_KEY, '{broken');
    await open();
    expect(notice()).toBe('The saved party could not be read. Start a new one.');
    window.dispatchEvent(new Event('pagehide'));
    expect(stored()).toBe('{broken');
    add('Rogue');
    expect(notice()).toBeUndefined();
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    expect(storedNames()).toEqual(['Rogue 1']);
  });

  it('says that another class forgot the feats of the class levels, and undoes it', async () => {
    const feats = [{ feat: 'grappler', from: 'class', level: 4, choices: { raise: ['str'] } }];
    const heroes = [{ name: 'Wren', classSlug: 'fighter', role: 'tank', level: 5, feats }];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, level: 5, heroes, fight: {} }));
    await open();
    const select = basics(0).querySelector<HTMLSelectElement>('.hero-class')!;
    select.value = 'monk';
    select.dispatchEvent(new Event('change'));
    fixture!.detectChanges();

    expect(status()).toBe(
      'Wren is now a monk. The feats picked at class levels were for another class and are forgotten.',
    );
    expect(fixture!.editing.heroes()[0].feats).toBeUndefined();
    undo();
    expect(fixture!.editing.heroes()[0].feats).toEqual(feats);
  });

  it.each([
    [1, '1 saved character could not be read and is left out.'],
    [2, '2 saved characters could not be read and are left out.'],
  ])('says how many of the stored characters it left out: %i', async (lost, sentence) => {
    const heroes = [
      { name: 'Wren', classSlug: 'rogue', role: 'burst', level: 3 },
      ...Array.from({ length: lost }, () => ({ classSlug: 'artificer' })),
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, level: 5, heroes, fight: {} }));
    await open();
    expect(names()).toEqual(['Wren']);
    expect(notice()).toBe(sentence);
  });

  const wren = { name: 'Wren', classSlug: 'rogue', role: 'burst', level: 3 };
  const unreadable = { classSlug: 'artificer' };

  it.each([
    [7, [], '1 saved character is left out: only six characters fit.'],
    [8, [], '2 saved characters are left out: only six characters fit.'],
    [
      7,
      [unreadable],
      '1 saved character could not be read and is left out. 1 saved character is left out: only six characters fit.',
    ],
  ])('says that only six fit, of %i readable characters and %j', async (fit, broken, sentence) => {
    const heroes = [...Array.from({ length: fit }, () => wren), ...broken];
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, level: 5, heroes, fight: {} }));
    await open();
    expect(names()).toHaveLength(6);
    expect(notice()).toBe(sentence);
  });

  it.each(['getItem', 'setItem'] as const)(
    'works without storage when %s is refused',
    async (method) => {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('no', 'SecurityError');
      });
      await open();
      add('Rogue');
      vi.advanceTimersByTime(WRITE_DELAY_MS);
      fixture!.detectChanges();
      expect(names()).toEqual(['Rogue 1']);
      expect(clean(page)).toContain('This browser does not keep the party or the encounter.');
    },
  );

  it('clears the party with "Start afresh" and brings it back with "Undo"', async () => {
    await open();
    add('Rogue');
    add('Bard');
    tap('Start afresh');
    expect(names()).toEqual([]);
    expect(status()).toBe('The party is cleared.');
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    expect(storedNames()).toEqual([]);
    undo();
    expect(names()).toEqual(['Rogue 1', 'Bard 1']);
    expect(status()).toBe('Undone: The party is cleared.');
    expect(document.activeElement!.id).toBe('party-title');
  });

  it('undoes adding, copying, filling, removing and a change of class, one at a time', async () => {
    await open();
    add('Rogue');
    add('Bard');
    expect(lastChange()).toBe('Bard 1 is added. 2 of 6.');
    openCard(1);
    tap('Copy Bard 1', card(1));
    openCard(0);
    tap('Fill the party with copies of Rogue 1', card(0));
    expect(names()).toHaveLength(6);
    expect(status()).toBe('3 copies are added. 6 of 6.');
    openCard(1);
    tap('Remove Bard 1', card(1));
    expect(status()).toBe('Bard 1 is removed.');
    const select = basics(0).querySelector<HTMLSelectElement>('.hero-class')!;
    select.value = 'monk';
    select.dispatchEvent(new Event('change'));
    fixture!.detectChanges();
    expect(status()).toBe('Monk 1 is now a monk.');

    undo();
    expect(subs()[0]).toContain('Rogue');
    expect(names()[0]).toBe('Rogue 1');
    undo();
    expect(names()).toHaveLength(6);
    expect(names()[1]).toBe('Bard 1');
    undo();
    expect(names()).toEqual(['Rogue 1', 'Bard 1', 'Bard 2']);
    undo();
    expect(names()).toEqual(['Rogue 1', 'Bard 1']);
    undo();
    undo();
    expect(names()).toEqual([]);
    expect(undoButton()).toBeNull();
  });

  it('takes what is typed into one field for one step', async () => {
    await open();
    add('Rogue');
    add('Bard');
    type(nameField(0), 'W');
    type(nameField(0), 'Wr');
    type(nameField(0), 'Wren');
    type(nameField(1), 'Odile');
    expect(names()).toEqual(['Wren', 'Odile']);
    undo();
    expect(names()).toEqual(['Wren', 'Bard 1']);
    undo();
    expect(names()).toEqual(['Rogue 1', 'Bard 1']);
  });

  it('has nothing to undo where the typing ends as it began', async () => {
    await open();
    add('Rogue');
    type(nameField(), 'Rogue 1x');
    type(nameField(), 'Rogue 1');
    // The step before it is the next one again.
    undo();
    expect(names()).toEqual([]);
  });

  it('undoes the level of the whole party, however it was typed', async () => {
    await open();
    add('Rogue');
    add('Bard');
    type(levelOfAll(), '1');
    type(levelOfAll(), '12');
    expect(subs().map((sub) => sub.split(',')[0])).toEqual(['Rogue 12', 'Bard 12']);
    undo();
    expect(subs().map((sub) => sub.split(',')[0])).toEqual(['Rogue 5', 'Bard 5']);
    expect(levelOfAll().value).toBe('5');
    expect(names()).toHaveLength(2);
  });

  it('undoes a change of the fight', async () => {
    await open();
    add('Rogue');
    await fixture!.go('encounter');
    const mode = () =>
      page.querySelector<HTMLInputElement>('app-fight-picker input:checked')!.value;
    const before = mode();
    const other = page.querySelector<HTMLInputElement>('app-fight-picker input[value="cr"]')!;
    other.click();
    fixture!.detectChanges();
    expect(mode()).toBe('cr');
    expect(status()).toBe('The encounter is changed.');
    undo();
    expect(mode()).toBe(before);
  });
});
