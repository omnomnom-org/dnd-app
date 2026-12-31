import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulate, spellList } from '../../dev/party.fixture';
import { SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { SPELLS_URL } from '../core/party/spell-lists';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { LEVEL_DELAY_MS } from './hero-card';
import { FOUND_DELAY_MS } from './spell-picker';

describe('picking spells in the Encounter Simulator', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const text = () => clean(page);
  const card = (index = 0) => page.querySelectorAll<HTMLElement>('app-hero-card')[index];
  const button = (name: string, within: Element = page) => {
    const found = [...within.querySelectorAll('button')].find((b) => clean(b) === name);
    expect(found, `button "${name}"`).toBeTruthy();
    return found!;
  };
  const tap = (name: string, within?: Element) => {
    button(name, within).click();
    fixture.detectChanges();
  };
  const type = (field: HTMLInputElement | HTMLSelectElement, value: string, event = 'input') => {
    field.value = value;
    field.dispatchEvent(new Event(event));
    fixture.detectChanges();
  };
  const add = (className: string) => {
    if (!page.querySelector('.class-choice')) tap('Add a character');
    tap(className);
    http.match((r) => r.url === '/api/party/monsters');
  };
  const addWizard = (level = 5) => {
    add('Wizard');
    if (level !== 5) setLevel(level);
  };
  const editor = () => page.querySelector<HTMLDialogElement>('dialog.editor')!;
  const row = (part: string, index = 0) => {
    const toggle = card(index).querySelector<HTMLButtonElement>('.card__toggle')!;
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      toggle.click();
      fixture.detectChanges();
    }
    return card(index).querySelector<HTMLButtonElement>(`.row[data-part="${part}"]`);
  };
  // The editor on one part of one character, opened from its row where it shows something else.
  const edit = (part: string, index = 0) => {
    const at = fixture.desk.editAt();
    if (at?.id !== Number(card(index).dataset['hero']) || at.part !== part) {
      row(part, index)?.click();
      fixture.detectChanges();
    }
    return editor();
  };
  const done = () => tap('Done', editor());
  const act = (name: string, index = 0) => {
    row('basics', index);
    tap(name, card(index));
  };
  const levelField = (index = 0) =>
    edit('basics', index).querySelector<HTMLSelectElement>('.hero-level')!;
  const setLevel = (level: number | string, index = 0) =>
    type(levelField(index), String(level), 'change');
  const asked = () =>
    http
      .match((r) => r.url === SPELLS_URL)
      .map((request) => {
        const { params } = request.request;
        return { request, key: `${params.get('class')} ${params.get('level')}` };
      });
  /** Answers every list that is asked for, and says which. */
  const serve = () => {
    const requests = asked();
    for (const { request } of requests) {
      const { params } = request.request;
      request.flush(spellList(params.get('class')!, Number(params.get('level'))));
    }
    fixture.detectChanges();
    return requests.map((r) => r.key);
  };
  // Level 1 as the simulator has it: nothing above its first slot.
  const serveOne = () => {
    const [{ request }] = asked();
    const full = spellList('wizard', 1)!;
    const spells = full.spells.filter((spell) => spell.level <= 1);
    request.flush({ ...full, highestSlot: 1, spells });
    fixture.detectChanges();
  };
  const open = (index = 0) => {
    edit('spells', index);
    return serve();
  };
  const box = (slug: string, within: Element = editor()) =>
    within.querySelector<HTMLInputElement>(`input[type="checkbox"][value="${slug}"]`)!;
  const tick = (slug: string, within?: Element) => {
    box(slug, within).click();
    fixture.detectChanges();
  };
  const count = (section: string, within: Element = editor()) =>
    clean(within.querySelector(`[data-section="${section}"] .count`)!);
  const notices = () => clean(editor().querySelector('.spells__notices')!);
  const alert = () => clean(page.querySelector('.blocks .errors__list')!);
  // What became of a fight is shown on the results' own sub-page.
  const results = async () => {
    await fixture.go('results');
    return page.querySelector('app-fight-result')!;
  };
  // "Play" leads to the results; the test goes on at the party.
  const play = async () => {
    page.querySelector<HTMLButtonElement>('.bar__play')!.click();
    fixture.detectChanges();
    await fixture.go('party');
  };
  const answer = () => {
    const request = http.expectOne(SIMULATE_URL);
    request.flush(simulate(request.request.body as SimulateRequest));
    fixture.detectChanges();
    return request.request.body as SimulateRequest;
  };
  const answerAll = () => {
    const body = answer();
    answer();
    answer();
    return body;
  };
  const wait = () => {
    vi.advanceTimersByTime(LEVEL_DELAY_MS);
    fixture.detectChanges();
    TestBed.tick();
  };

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
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
    page.remove();
    http.verify();
  });

  it('asks for no list until somebody opens the choice', async () => {
    addWizard();
    expect(clean(row('spells')!)).toContain('The class’s standard list');
    expect(asked()).toEqual([]);
    expect(open()).toEqual(['wizard 5']);
  });

  it('shows nothing for a class without spells', async () => {
    add('Fighter');
    expect(row('spells')).toBeNull();
    expect(editor().querySelector('.spells')).toBeNull();
  });

  it('starts with the standard list and says how many places are left', async () => {
    addWizard();
    open();
    expect(count('cantrips')).toBe('Cantrips: 2 of 4 chosen');
    expect(count('prepared')).toBe('Prepared spells: 7 of 9 chosen');
    expect(box('fire-bolt').checked).toBe(true);
    expect(text()).toContain('A list you pick is the whole list; nothing is added to it.');
    expect(clean(row('spells')!)).toContain('The class’s standard list');
  });

  it('closes again, and keeps the list for the visit', async () => {
    addWizard();
    open();
    done();
    expect(editor().querySelector('app-spell-picker')).toBeNull();
    expect(open()).toEqual([]);
    expect(editor().querySelector('app-spell-picker')).not.toBeNull();
  });

  it('shows the spells it does not play only when asked', async () => {
    addWizard();
    open();
    const unplayed = spellList('wizard', 5)!.spells.filter(
      (s) => s.level === 0 && s.grade === 'not-played',
    );
    expect(box(unplayed[0].slug)).toBeNull();
    const show = editor().querySelector<HTMLButtonElement>('[data-section="cantrips"] .behind')!;
    const name = `the ${unplayed.length} spells the simulator does not play yet`;
    expect(clean(show)).toBe(`Show ${name}`);
    expect(show.getAttribute('aria-expanded')).toBe('false');
    show.click();
    fixture.detectChanges();

    expect(show.getAttribute('aria-expanded')).toBe('true');
    expect(clean(show)).toBe(`Hide ${name}`);
    const added = box(unplayed[0].slug);
    expect(clean(added.closest('label')!)).toBe(`${unplayed[0].name}, Not played yet.`);
    tick(unplayed[0].slug);
    show.click();
    fixture.detectChanges();
    expect(box(unplayed[0].slug).checked).toBe(true);
    expect(box(unplayed[1].slug)).toBeNull();
  });

  it('keeps the focus on the spell that was ticked', async () => {
    addWizard();
    open();
    const fireball = box('fireball');
    fireball.focus();
    tick('fireball');
    expect(document.activeElement).toBe(box('fireball'));
    expect(box('fireball')).toBe(fireball);
  });

  it('finds a spell by its name', async () => {
    addWizard();
    edit('spells');
    // The made-up list is short; the simulator's are long enough for the search.
    const list = spellList('wizard', 5)!;
    const more = Array.from({ length: 31 }, (_, i) => ({
      ...list.spells[0],
      slug: `more-${i}`,
      name: `More ${i}`,
    }));
    asked()[0].request.flush({ ...list, spells: [...list.spells, ...more] });
    fixture.detectChanges();
    type(editor().querySelector<HTMLInputElement>('app-search-box input')!, 'fireb');
    expect(editor().querySelectorAll('input[type="checkbox"]')).toHaveLength(1);
    type(editor().querySelector<HTMLInputElement>('app-search-box input')!, 'zzz');
    expect(text()).toContain('No spell of that name.');
  });

  it('sends the whole of every list once something is picked', async () => {
    addWizard();
    open();
    tick('fireball');
    expect(clean(row('spells')!)).toContain('Your own list');
    await play();
    const body = answerAll();

    const { standard } = spellList('wizard', 5)!;
    const before = standard['prepared'].includes('fireball');
    expect(body.party[0].spells).toEqual([
      {
        cantrips: standard['cantrips'],
        prepared: before
          ? standard['prepared'].filter((s) => s !== 'fireball')
          : [...standard['prepared'], 'fireball'],
      },
    ]);
  });

  it('sends no list for a character that only looked', async () => {
    addWizard();
    open();
    await play();
    expect(answerAll().party[0]).not.toHaveProperty('spells');
  });

  it('goes back to the standard list, with the focus on the button that stays', async () => {
    addWizard();
    open();
    tick('fireball');
    tap('Back to the standard list', editor());
    TestBed.tick();
    expect(clean(row('spells')!)).toContain('The class’s standard list');
    expect(document.activeElement).toBe(editor().querySelector('#ed-title'));
    await play();
    expect(answerAll().party[0]).not.toHaveProperty('spells');
  });

  it('says at once that there are too many, and only the fight refuses them', async () => {
    addWizard();
    edit('spells');
    // Two places for cantrips, both taken by the standard list.
    const list = spellList('wizard', 5)!;
    asked()[0].request.flush({ ...list, allowed: { ...list.allowed, cantrips: 2 } });
    fixture.detectChanges();
    editor().querySelector<HTMLButtonElement>('[data-section="cantrips"] .behind')!.click();
    fixture.detectChanges();
    expect(count('cantrips')).toBe('Cantrips: 2 of 2 chosen');

    const free = [
      ...editor().querySelectorAll<HTMLInputElement>('[data-section="cantrips"] input'),
    ];
    tick(free.find((input) => !input.checked)!.value);
    expect(count('cantrips')).toBe('Cantrips: 3 of 2 chosen, 1 too many');
    expect(notices()).toBe('');
    // At the field itself too, where the list of problems leads to.
    expect(clean(editor().querySelector('.spells__faults')!)).toBe(
      '3 cantrips chosen, there are 2 places.',
    );

    await play();
    expect(alert()).toContain('Wizard 1, spells: 3 cantrips chosen, there are 2 places');
    http.expectNone(SIMULATE_URL);

    done();
    expect(clean(row('spells')!)).toContain('3 cantrips chosen, there are 2 places');
  });

  it('shows a refusal of the simulator at its character, with the spell’s name', async () => {
    add('Fighter');
    add('Wizard');
    open(1);
    tick('fireball');
    await play();
    const request = http.expectOne(SIMULATE_URL);
    const sentSpells = (request.request.body as SimulateRequest).party[1].spells![0];
    request.flush(
      {
        code: 'spell-level-too-high',
        errors: [
          {
            field: `party[1].spells[0].cantrips[1]`,
            message: 'is not for this wizard',
            code: 'spell-not-on-list',
          },
        ],
      },
      { status: 422, statusText: 'No' },
    );
    fixture.detectChanges();

    const slug = sentSpells.cantrips![1];
    const name = spellList('wizard', 5)!.spells.find((s) => s.slug === slug)!.name;
    expect(alert()).toContain(`Wizard 1, spells, ${name}: is not for this wizard`);
  });

  it('brings a list that is led to into view from its top, where its faults are', async () => {
    // jsdom lays nothing out, so it has no scrolling of its own.
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    addWizard();
    open();
    tick('fire-bolt');
    vi.useFakeTimers();
    setLevel(1);
    wait();
    serveOne();
    done();
    card().querySelector<HTMLButtonElement>('.card__toggle')!.click();
    fixture.detectChanges();
    card().querySelector<HTMLButtonElement>('.bad')!.click();
    fixture.detectChanges();
    TestBed.tick();
    expect(scrolled).toHaveBeenLastCalledWith({ block: 'start' });
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('heads each level one step below the title of the editor', async () => {
    addWizard();
    open();
    const levels = [...editor().querySelectorAll('h2, h3, h4')].map((h) => h.tagName);
    expect(levels.slice(0, 2)).toEqual(['H2', 'H3']);
    expect(levels).not.toContain('H4');
  });

  it('says once what the simulator and the page both find', async () => {
    addWizard();
    open();
    // The wizard's own list now, with Fireball from the standard one still in it.
    tick('fire-bolt');
    vi.useFakeTimers();
    setLevel(1);
    wait();
    done();
    // The list of this level is still on its way, so the simulator is the first to judge.
    // Not answered yet, so the page cannot judge the picks itself.
    const [{ request: listOfOne }] = asked();
    await play();
    const request = http.expectOne(SIMULATE_URL);
    const sent = (request.request.body as SimulateRequest).party[0].spells![0];
    const reason = 'Fireball is a level 3 spell; a wizard of level 1 has slots up to level 1';
    const at = sent.prepared!.indexOf('fireball');
    expect(at).toBeGreaterThanOrEqual(0);
    const field = `party[0].spells[0].prepared[${at}]`;
    request.flush(
      { code: 'spell-level-too-high', errors: [{ field, message: reason, code: 'spell' }] },
      { status: 422, statusText: 'No' },
    );
    const full = spellList('wizard', 1)!;
    listOfOne.flush({ ...full, highestSlot: 1, spells: full.spells.filter((x) => x.level <= 1) });
    fixture.detectChanges();
    const times = (where: Element) => clean(where).split(reason).length - 1;
    row('spells');
    expect(times(card())).toBe(1);
    edit('spells');
    expect(times(editor().querySelector('.spells')!)).toBe(1);
  });

  it('asks for a level only once it stands', async () => {
    addWizard();
    open();
    tick('fire-bolt');
    vi.useFakeTimers();
    setLevel('1');
    vi.advanceTimersByTime(LEVEL_DELAY_MS - 100);
    setLevel('12');
    vi.advanceTimersByTime(LEVEL_DELAY_MS - 100);
    fixture.detectChanges();
    expect(asked()).toEqual([]);
    wait();
    expect(serve()).toEqual(['wizard 12']);
  });

  it('keeps the picks over another level and names what no longer fits', async () => {
    addWizard();
    open();
    tick('fire-bolt');
    vi.useFakeTimers();
    setLevel(1);
    wait();
    const requests = asked();
    expect(requests.map((r) => r.key)).toEqual(['wizard 1']);
    // Level 1 as the simulator has it: nothing above its first slot.
    const full = spellList('wizard', 1)!;
    requests[0].request.flush({
      ...full,
      highestSlot: 1,
      spells: full.spells.filter((s) => s.level <= 1),
    });
    fixture.detectChanges();
    // Said on the card, before anybody opens the spells.
    expect(clean(row('spells')!)).toContain('slots up to level 1');
    edit('spells');

    expect(notices()).toContain(
      'Fireball is a level 3 spell; a wizard of level 1 has slots up to level 1',
    );
    await play();
    expect(alert()).toContain('Wizard 1, spells: ');
    expect(alert()).toContain('slots up to level 1');
    http.expectNone(SIMULATE_URL);

    const before = editor().querySelectorAll('.spells__notices li').length;
    editor().querySelector<HTMLButtonElement>('.spells__notices button')!.click();
    fixture.detectChanges();
    TestBed.tick();
    expect(editor().querySelectorAll('.spells__notices li')).toHaveLength(before - 1);
    // On to the next one, so nothing is lost on the way through them.
    const next =
      editor().querySelector('.spells__notices button') ?? editor().querySelector('.spells');
    expect(document.activeElement).toBe(next);
  });

  it('never lets the answer for an old level take the place of the newer one', async () => {
    addWizard();
    edit('spells');
    const [old] = asked();
    setLevel(7);
    edit('spells');
    const [newer] = asked();
    newer.request.flush(spellList('wizard', 7));
    fixture.detectChanges();
    old.request.flush({ ...spellList('wizard', 5), allowed: { prepared: 1 } });
    fixture.detectChanges();

    expect(count('prepared')).toBe('Prepared spells: 7 of 9 chosen');
  });

  it('forgets the picks with another class, and says so', async () => {
    addWizard();
    open();
    tick('fireball');
    const select = edit('basics').querySelector<HTMLSelectElement>('.hero-class')!;
    type(select, 'cleric', 'change');

    expect(text()).toContain('The picked spells were for another class and are forgotten.');
    expect(clean(row('spells')!)).toContain('The class’s standard list');
    expect(editor().querySelector('app-spell-picker')).toBeNull();
    expect(asked()).toEqual([]);
    await play();
    expect(answerAll().party[0]).not.toHaveProperty('spells');
  });

  it('gives copies the picks, and reads their list once', async () => {
    addWizard();
    open();
    tick('fireball');
    act('Copy Wizard 1');
    expect(clean(row('spells', 1)!)).toContain('Your own list');
    expect(asked()).toEqual([]);
    await play();
    const [first, copy] = answerAll().party;
    expect(first.spells![0].prepared).not.toContain('fireball');
    expect(copy.spells).toEqual(first.spells);
  });

  it('says that the list did not load and asks again on the button', async () => {
    addWizard();
    edit('spells');
    expect(text()).toContain('Looking for spells.');
    asked()[0].request.flush('', { status: 503, statusText: 'No' });
    fixture.detectChanges();
    expect(text()).toContain('The spell list did not load');

    tap('Try again', editor());
    expect(serve()).toEqual(['wizard 5']);
    expect(editor().querySelector('app-spell-picker')).not.toBeNull();
  });

  it('says what happened with the picked spells, and keeps the unplayed ones folded', async () => {
    addWizard();
    open();
    editor().querySelector<HTMLButtonElement>('[data-section="cantrips"] .behind')!.click();
    fixture.detectChanges();
    const unplayed = spellList('wizard', 5)!.spells.find(
      (s) => s.level === 0 && s.grade === 'not-played',
    )!;
    tick(unplayed.slug);
    await play();
    answerAll();

    const row = (await results()).querySelector('.members > li')!;
    expect(clean(row)).toMatch(/\d+ of these \d+ are played\./);
    const details = [...row.querySelectorAll('details')].find((d) =>
      clean(d.querySelector('summary')!).includes('not played'),
    )!;
    expect(details.open).toBe(false);
    expect(clean(details)).toContain(`${unplayed.name}: Not played yet.`);
    expect(clean(row)).not.toContain('The standard list has no spell');
  });

  const status = () => clean(editor().querySelector('.spells__news')!);
  const search = () => editor().querySelector<HTMLInputElement>('app-search-box input')!;
  /** Level 5 as the made-up list has it, long enough for the search box. */
  const longList = () => {
    const list = spellList('wizard', 5)!;
    const more = Array.from({ length: 31 }, (_, i) => ({
      ...list.spells[0],
      slug: `more-${i}`,
      name: `More ${i}`,
    }));
    return { ...list, spells: [...list.spells, ...more] };
  };

  it('says to a screen reader that it looks, and what came', async () => {
    addWizard();
    edit('spells');
    expect(status()).toBe('Looking for spells.');
    const live = editor().querySelector('.spells__news')!;
    serve();
    // The same region, or nothing is announced.
    expect(editor().querySelector('.spells__news')).toBe(live);
    expect(status()).toBe(`${spellList('wizard', 5)!.spells.length} spells to choose from.`);
  });

  it('says how many a search found, once the typing stops', async () => {
    // Before the picker is there: its first wait must run on these clocks.
    vi.useFakeTimers();
    addWizard();
    edit('spells');
    asked()[0].request.flush(longList());
    fixture.detectChanges();
    const found = () => clean(editor().querySelector('app-spell-picker [role="status"]')!);
    const stop = () => {
      TestBed.tick();
      vi.advanceTimersByTime(FOUND_DELAY_MS);
      fixture.detectChanges();
    };

    type(search(), 'fireb');
    expect(found()).toBe('');
    stop();
    expect(found()).toBe('1 spell found.');
    type(search(), 'more');
    // Still typing, as far as the page knows.
    TestBed.tick();
    vi.advanceTimersByTime(FOUND_DELAY_MS - 100);
    fixture.detectChanges();
    expect(found()).toBe('');
    stop();
    expect(found()).toBe('31 spells found.');
    type(search(), 'zzz');
    stop();
    expect(found()).toBe('No spell of that name.');
    type(search(), '');
    stop();
    expect(found()).toBe('');
  });

  it('has the counts read out as they change', async () => {
    addWizard();
    open();
    const counts = [...editor().querySelectorAll('app-spell-picker .count')];
    expect(counts.length).toBeGreaterThan(1);
    for (const line of counts) {
      expect(line.getAttribute('aria-live')).toBe('polite');
      expect(line.getAttribute('aria-atomic')).toBe('true');
    }
  });

  it('keeps what is always prepared out of the hands, and says so of the list', async () => {
    add('Cleric');
    open();
    const [always] = spellList('cleric', 5)!.alwaysPrepared;
    expect(box(always).checked).toBe(true);
    expect(box(always).disabled).toBe(true);
    expect(text()).toContain(
      'A list you pick is the whole list; only the spells that are always prepared come on top.',
    );
  });

  it('says of a list without any spell that there is none', async () => {
    addWizard();
    edit('spells');
    const list = spellList('wizard', 5)!;
    asked()[0].request.flush({ ...list, spells: [] });
    fixture.detectChanges();
    expect(text()).toContain('The simulator names no spells here.');
  });

  it('keeps the list at the level on screen when it is opened right after typing', async () => {
    addWizard();
    vi.useFakeTimers();
    setLevel(9);
    edit('spells');
    expect(asked().map((r) => r.key)).toEqual(['wizard 9']);
  });

  it('gives the focus back once the list that had failed is there', async () => {
    addWizard();
    edit('spells');
    asked()[0].request.flush('', { status: 503, statusText: 'No' });
    fixture.detectChanges();
    button('Try again', editor()).focus();
    tap('Try again', editor());
    serve();
    TestBed.tick();
    expect(document.activeElement).toBe(editor().querySelector('.spells'));
  });

  it('says why the list did not load', async () => {
    addWizard();
    edit('spells');
    asked()[0].request.flush({ code: 'closed' }, { status: 503, statusText: 'No' });
    fixture.detectChanges();
    expect(clean(editor())).toContain(
      'The encounter simulator is switched off for now. Nothing is lost.',
    );
  });

  const addWarlock = (level: number) => {
    add('Warlock');
    // The level stands before the first tick, or the list of level 5 is asked for too.
    vi.useFakeTimers();
    setLevel(level);
    wait();
    vi.useRealTimers();
    open();
  };
  const arcanum = () => editor().querySelector<HTMLElement>('[data-section="arcanum"]');
  const byLevel = () => [...arcanum()!.querySelectorAll('.count')].map(clean);
  const showAll = () => {
    const folded = editor().querySelectorAll<HTMLButtonElement>('.behind[aria-expanded="false"]');
    for (const more of folded) more.click();
    fixture.detectChanges();
  };
  const said = () => clean(page.querySelector('.bar__text')!);
  const faults = () => clean(editor().querySelector('.spells__faults')!);
  /** To another level and its list, which is read once the level stands. */
  const toLevel = (level: number) => {
    vi.useFakeTimers();
    setLevel(level);
    wait();
    serve();
    vi.useRealTimers();
    edit('spells');
    serve();
  };
  const refuse = async (code: string, field: string, message: string) => {
    await play();
    http
      .expectOne(SIMULATE_URL)
      .flush({ code, errors: [{ field, message, code }] }, { status: 422, statusText: 'No' });
    fixture.detectChanges();
  };

  it('has a section for the Mystic Arcanum only where the list names one', async () => {
    addWarlock(10);
    expect(arcanum()).toBeNull();
    toLevel(11);
    expect(clean(arcanum()!.querySelector('legend')!)).toBe('Mystic Arcanum');
    expect([...arcanum()!.querySelectorAll('.hint')].map(clean)).toEqual([
      'One spell of each level, cast once without a slot.',
      'By the class: none.',
    ]);
    expect(byLevel()).toEqual(['Mystic Arcanum, Level 6: none yet']);
    expect([...arcanum()!.querySelectorAll('h3')].map(clean)).toEqual(['Level 6']);
  });

  it('takes one Mystic Arcanum of each level, a second in the place of the first', async () => {
    addWarlock(17);
    showAll();
    tick('circle-of-death');
    expect(said()).toBe('Warlock 1: Circle of Death is chosen.');
    tick('finger-of-death');
    tick('eyebite');

    expect(said()).toBe('Warlock 1: Eyebite takes the place of Circle of Death.');
    expect(box('circle-of-death').checked).toBe(false);
    expect(box('eyebite').checked).toBe(true);
    expect(byLevel()).toEqual([
      'Mystic Arcanum, Level 6: Eyebite',
      'Mystic Arcanum, Level 7: Finger of Death',
      'Mystic Arcanum, Level 8: none yet',
      'Mystic Arcanum, Level 9: none yet',
    ]);
    expect(clean(row('spells')!)).toContain(
      'Your own list: 1 cantrip, 4 prepared spells, 2 Mystic Arcanum spells',
    );

    await play();
    expect(answerAll().party[0].spells![0].mysticArcanum).toEqual(['finger-of-death', 'eyebite']);
    tap('Undo', page.querySelector('app-party-bar')!);
    edit('spells');
    expect(box('circle-of-death').checked).toBe(true);
    expect(box('eyebite').checked).toBe(false);
  });

  it('sends no Mystic Arcanum once the last one is taken out again', async () => {
    addWarlock(11);
    tick('circle-of-death');
    tick('circle-of-death');
    expect(said()).toBe('Warlock 1: Circle of Death is removed.');
    await play();
    expect(answerAll().party[0].spells![0]).not.toHaveProperty('mysticArcanum');
  });

  it('says of both when two of one level were kept, and plays no fight with them', async () => {
    add('Warlock');
    setLevel(11);
    fixture.editing.heroes.update((heroes) =>
      heroes.map((h) => ({
        ...h,
        spells: { prepared: [], mysticArcanum: ['circle-of-death', 'eyebite'] },
      })),
    );
    fixture.detectChanges();
    open();

    expect(byLevel()).toEqual(['Mystic Arcanum, Level 6: Circle of Death, Eyebite']);
    expect(arcanum()!.querySelector('.count--over')).not.toBeNull();
    expect(faults()).toBe('2 level 6 spells for Mystic Arcanum chosen, there is 1 place.');
    await play();
    http.expectNone(SIMULATE_URL);
  });

  it('keeps the Mystic Arcanum of a level that is gone, and sends it nowhere', async () => {
    addWarlock(17);
    tick('circle-of-death');
    tick('weird');
    toLevel(12);

    const reason =
      'Weird is a level 9 spell; a warlock of level 12 has Mystic Arcanum up to level 6';
    expect(notices()).toBe(`${reason} Remove Weird`);
    expect(byLevel()).toEqual(['Mystic Arcanum, Level 6: Circle of Death']);
    await play();
    expect(alert()).toContain(reason);
    http.expectNone(SIMULATE_URL);

    toLevel(10);
    expect(arcanum()).toBeNull();
    expect(notices()).toContain('Circle of Death: there is no Mystic Arcanum at level 10');
    toLevel(17);
    expect(notices()).toBe('');
    expect(box('circle-of-death').checked).toBe(true);
    expect(box('weird').checked).toBe(true);
  });

  it('names the refused Mystic Arcanum, and says what is wrong with the list of them', async () => {
    addWarlock(17);
    tick('circle-of-death');
    await refuse(
      'spell-not-on-list',
      'party[0].spells[0].mysticArcanum[0]',
      'is not for this warlock',
    );
    expect(alert()).toContain('Warlock 1, spells, Circle of Death: is not for this warlock');
    expect(faults()).toBe('Circle of Death: is not for this warlock');

    tick('weird');
    const reason = 'only a warlock of level 11 or higher has Mystic Arcanum';
    await refuse('arcanum-not-available', 'party[0].spells[0].mysticArcanum', reason);
    expect(alert()).toContain(`Warlock 1, spells: ${reason}`);
    expect(faults()).toBe(reason);
  });

  it('tells a screen reader of as many spells as the sections offer', async () => {
    const offered = () => {
      showAll();
      const boxes = editor().querySelectorAll<HTMLInputElement>('app-spell-picker input[value]');
      return new Set([...boxes].map((input) => input.value)).size;
    };
    const check = () => expect(status()).toBe(`${offered()} spells to choose from.`);
    addWarlock(10);
    check();
    const without = offered();
    toLevel(11);
    check();
    expect(offered()).toBe(without + 2);
    toLevel(17);
    check();
    expect(offered()).toBe(without + 8);
    done();
    add('Bard');
    setLevel(10, 1);
    open(1);
    check();
  });

  it('does not count a spell of a list it has no section for', async () => {
    add('Warlock');
    edit('spells');
    const [{ request }] = asked();
    const full = spellList('warlock', 5)!;
    const stray = { ...full.spells[0], slug: 'stray', for: ['a-list-to-come'] };
    request.flush({ ...full, spells: [...full.spells, stray] });
    fixture.detectChanges();
    expect(status()).toBe(`${full.spells.length} spells to choose from.`);
  });
});
