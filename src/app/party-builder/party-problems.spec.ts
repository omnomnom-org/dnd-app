import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEAT_REFUSALS, featList, spellList } from '../../dev/party.fixture';
import { FEATS_URL } from '../core/party/feat-lists';
import { SIMULATE_URL } from '../core/party/party.service';
import { SPELLS_URL } from '../core/party/spell-lists';
import { HERO_PARTS, HeroPart, PARTS, PartId } from './hero-parts';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';

describe('what stands in the way of a fight in the Encounter Simulator', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const find = <T extends Element = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const all = <T extends Element = HTMLElement>(selector: string) => [
    ...page.querySelectorAll<T>(selector),
  ];
  const settle = async () => {
    fixture.detectChanges();
    await fixture.settle();
    TestBed.tick();
  };
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };
  const button = (name: string) => all('button').find((b) => clean(b) === name)!;
  const tap = (name: string) => click(button(name));
  const type = async (selector: string, value: string, event = 'input') => {
    const field = find<HTMLInputElement | HTMLSelectElement>(selector);
    field.value = value;
    field.dispatchEvent(new Event(event));
    await settle();
  };
  const add = async (className: string) => {
    if (!page.querySelector('.class-choice')) await tap('Add a character');
    await tap(className);
    http.match((r) => r.url === '/api/party/monsters');
  };
  const card = (index = 0) => all('app-hero-card')[index];
  const openCard = async (index = 0) => {
    const toggle = card(index).querySelector<HTMLButtonElement>('.card__toggle')!;
    if (toggle.getAttribute('aria-expanded') !== 'true') await click(toggle);
  };
  const edit = async (part: string, index = 0) => {
    await openCard(index);
    await click(card(index).querySelector<HTMLElement>(`[data-part="${part}"]`)!);
  };
  const close = () => click(find('.editor__done'));
  // "Play" leads to the results; what is looked at here is on the party's own sub-page.
  const play = async () => {
    await click(find('.bar__play'));
    await fixture.go('party');
  };
  const list = () => all('.errors__list li').map(clean);
  const links = () => all('.errors__go').map(clean);
  const follow = (text: string) => click(all('.errors__go').find((link) => clean(link) === text)!);
  const refuse = async (...errors: { field: string; message: string }[]) => {
    http.expectOne(SIMULATE_URL).flush({ errors }, { status: 422, statusText: 'Unprocessable' });
    await settle();
  };
  const title = () => clean(find('#ed-title'));
  const focused = () => document.activeElement as HTMLElement;
  // The text that a field names as what is wrong with it.
  const describedBy = (field: Element) =>
    (field.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((id) => page.querySelector(`#${id}`))
      .filter((element) => !!element)
      .map((element) => clean(element!))
      .join(' ')
      .trim();
  const sheetWithoutCharisma = async (index = 0) => {
    await edit('scores', index);
    const way = all('.editor .scores__way').find((option) => clean(option) === 'From my sheet')!;
    await click(way.querySelector('input')!);
    const fields = all<HTMLInputElement>('.editor app-score-choice input[type="number"]');
    for (const [i, value] of ['8', '18', '14', '10', '12', ''].entries()) {
      fields[i].value = value;
      fields[i].dispatchEvent(new Event('input'));
      fields[i].dispatchEvent(new Event('blur'));
      await settle();
    }
    await close();
  };
  const unnamed = async (index = 0) => {
    await edit('basics', index);
    await type('.editor #hero-name', '');
    await close();
  };

  // The page's parts; a test may add a made-up one.
  let parts: HeroPart[];

  beforeEach(async () => {
    parts = [...PARTS];
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HERO_PARTS, useValue: parts },
      ],
    }).compileComponents();
    fixture = await mountSimulator();
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    http.match((r) => r.url.startsWith('/api/party/content') || r.url === SPELLS_URL);
    http.verify();
  });

  it('lists what every character is missing, and the fight’s own problem, at once', async () => {
    await add('Fighter');
    await add('Fighter');
    await add('Fighter');
    await sheetWithoutCharisma(0);
    await unnamed(2);
    // No monster is picked.
    await fixture.go('encounter');
    await click(find('input[name="fight-mode"][value="monsters"]'));
    await fixture.go('party');
    await click(find('.bar__play'));

    expect(clean(find('.errors__title'))).toBe('The fight cannot be played yet');
    expect(find('.errors').getAttribute('aria-labelledby')).toBe('errors-title');
    expect(list()).toEqual([
      'Fighter 1, ability scores: Charisma is missing.',
      'No name, name, class, level and role: Every character needs a name.',
      'Pick at least one monster.',
    ]);
    expect(links()).toEqual(list());
    expect(focused()).toBe(find('.errors'));
    http.expectNone(SIMULATE_URL);
    await fixture.go('encounter');
    expect(all('.fight [role="alert"] li, .fight [role="alert"]').map(clean).join(' ')).toContain(
      'Pick at least one monster.',
    );
  });

  it('leaves a problem that does not block off the list, and plays', async () => {
    parts.push({
      id: 'items' as PartId,
      title: 'Items',
      paths: ['items'],
      shown: () => true,
      line: () => ({ text: 'A ring', yours: true }),
      issues: () => [{ text: 'The ring is not attuned.', blocks: false }],
      said: () => '',
    });
    await add('Fighter');
    expect(clean(card())).toContain('The ring is not attuned.');
    await unnamed();
    await play();
    expect(list()).toEqual(['No name, name, class, level and role: Every character needs a name.']);

    await edit('basics');
    await type('.editor #hero-name', 'Pip');
    await close();
    await play();
    http.expectOne(SIMULATE_URL);
  });

  it('shows the simulator’s word on the card of whom it is about', async () => {
    await add('Fighter');
    await add('Fighter');
    await play();
    await refuse({ field: 'party[1].genome.weaponName', message: 'No such weapon.' });

    expect(clean(card(1))).toContain('No such weapon.');
    expect(clean(card(0))).not.toContain('No such weapon.');
  });

  it('leads from the list to the field, which says what is wrong', async () => {
    // jsdom lays nothing out, so it has no scrolling of its own.
    const scrolled = vi.fn(function (this: Element) {
      return this.id;
    });
    Element.prototype.scrollIntoView = scrolled;
    await add('Fighter');
    await sheetWithoutCharisma();
    await play();
    await follow('Fighter 1, ability scores: Charisma is missing.');
    expect(scrolled).toHaveBeenLastCalledWith({ block: 'center' });
    expect(scrolled.mock.results.at(-1)!.value).toBe('sheet-1-cha');
    delete (Element.prototype as Partial<Element>).scrollIntoView;

    expect(title()).toBe('Ability scores');
    expect(focused().id).toBe('sheet-1-cha');
    expect(focused().getAttribute('aria-invalid')).toBe('true');
    expect(describedBy(focused())).toContain('Charisma is missing.');
  });

  it('leads to the missing name', async () => {
    await add('Fighter');
    await unnamed();
    await play();
    await follow('No name, name, class, level and role: Every character needs a name.');

    expect(focused().id).toBe('hero-name');
    expect(focused().getAttribute('aria-invalid')).toBe('true');
    expect(describedBy(focused())).toContain('Every character needs a name.');
  });

  it('leads from the closed card to the field too', async () => {
    await add('Fighter');
    await sheetWithoutCharisma();
    await click(card().querySelector<HTMLElement>('.card__toggle')!);
    const problem = card().querySelector<HTMLElement>('button.bad')!;
    expect(clean(card())).toContain('Charisma is missing.');
    await click(problem);

    expect(focused().id).toBe('sheet-1-cha');
  });

  it.each([
    ['party[0].level', 'level', 'hero-level', 'Name, class, level and role'],
    ['party[0].role', 'role', 'hero-role-tank', 'Name, class, level and role'],
    ['party[0].type', 'class', 'hero-class', 'Name, class, level and role'],
    ['party[0].genome.weaponName', 'weapon', 'weapon-1', 'Weapon'],
  ])('puts the simulator’s word on %s at its field', async (field, word, id, part) => {
    await add('Fighter');
    await play();
    await refuse({ field, message: `No such ${word}.` });
    expect(list()).toHaveLength(1);
    await click(find('.errors__go'));

    expect(title()).toBe(part);
    expect(focused().id).toBe(id);
    expect(describedBy(focused())).toContain(`No such ${word}.`);
    const invalid = id.startsWith('hero-role') ? focused() : find(`#${id}`);
    expect(invalid.getAttribute('aria-invalid')).toBe('true');
  });

  it('puts a refused name at the name field, in words', async () => {
    await add('Fighter');
    await play();
    await refuse({ field: 'party[0].name', message: 'must match "x"' });
    await click(find('.errors__go'));

    expect(focused().id).toBe('hero-name');
    expect(describedBy(focused())).toContain('“Fighter 1” cannot be used as a name.');
    expect(describedBy(focused())).not.toContain('must match');
  });

  it('takes what is said of all six scores to where it is said', async () => {
    await add('Fighter');
    await play();
    await refuse({ field: 'party[0].abilityAssignment', message: 'Not six places.' });
    await click(find('.errors__go'));

    expect(title()).toBe('Ability scores');
    expect(focused().id).toBe('unplaced-1');
    expect(clean(focused())).toContain('Not six places.');
  });

  it('puts a refusal of the spells at the spells', async () => {
    await add('Wizard');
    await play();
    await refuse({ field: 'party[0].spells', message: 'Not for this wizard.' });
    expect(list()).toEqual(['Wizard 1, spells: Not for this wizard.']);
    await click(find('.errors__go'));
    http.match(SPELLS_URL).forEach((request) => request.flush(spellList('wizard', 5)));
    await settle();

    expect(title()).toBe('Spells');
    expect(focused().id).toBe('spells-1');
    expect(describedBy(focused())).toContain('Not for this wizard.');
  });

  it('keeps what no part of this character claims with their name and class', async () => {
    await add('Monk');
    await play();
    // A monk's card has no row for a weapon.
    await refuse({ field: 'party[0].genome.weaponName', message: 'A monk takes none.' });
    expect(list()).toEqual(['Monk 1, name, class, level and role: A monk takes none.']);
    await click(find('.errors__go'));

    expect(title()).toBe('Name, class, level and role');
    expect(focused().id).toBe('hero-faults');
    expect(clean(focused())).toContain('A monk takes none.');
  });

  it('forgets the simulator’s word once that character changes', async () => {
    await add('Fighter');
    await play();
    await refuse({ field: 'party[0].level', message: 'No such level.' });
    await edit('basics');
    expect(clean(find('.editor'))).toContain('No such level.');
    await type('.editor #hero-level', '6', 'change');

    expect(clean(find('.editor'))).not.toContain('No such level.');
    expect(find('.editor #hero-level').getAttribute('aria-invalid')).not.toBe('true');
    expect(list()).toEqual([]);
  });

  it('sets the level of everyone with a button, from the highest there is', async () => {
    await add('Fighter');
    await add('Rogue');
    await edit('basics', 1);
    await type('.editor #hero-level', '9', 'change');
    await close();
    const level = () => find<HTMLInputElement>('#party-level');
    const lower = () => button('One level lower for everyone');
    const higher = () => button('One level higher for everyone');
    const subs = () => all('.hero__sub').map((sub) => clean(sub).split(',')[0]);
    expect(level().value).toBe('');
    expect(level().placeholder).toBe('mixed');

    await click(higher());
    expect(subs()).toEqual(['Fighter 10', 'Rogue 10']);
    expect(level().value).toBe('10');
    await click(lower());
    expect(subs()).toEqual(['Fighter 9', 'Rogue 9']);

    await type('#party-level', '20', 'change');
    expect(higher().getAttribute('aria-disabled')).toBe('true');
    expect(lower().getAttribute('aria-disabled')).not.toBe('true');
    await click(higher());
    expect(subs()).toEqual(['Fighter 20', 'Rogue 20']);
    await type('#party-level', '1', 'change');
    expect(lower().getAttribute('aria-disabled')).toBe('true');
    expect(higher().getAttribute('aria-disabled')).not.toBe('true');
    await click(lower());
    expect(subs()).toEqual(['Fighter 1', 'Rogue 1']);
  });

  it('leaves mixed levels alone when the field is left empty', async () => {
    await add('Fighter');
    await add('Rogue');
    await edit('basics', 1);
    await type('.editor #hero-level', '9', 'change');
    await close();
    await type('#party-level', '', 'change');

    expect(all('.hero__sub').map((sub) => clean(sub).split(',')[0])).toEqual([
      'Fighter 5',
      'Rogue 9',
    ]);
  });

  it('keeps the classes open while characters are added, until the party is full', async () => {
    expect(button('Add a character').getAttribute('aria-expanded')).toBe('true');
    await add('Fighter');
    for (let n = 2; n <= 5; n++) {
      const fighter = button('Fighter');
      fighter.focus();
      await click(fighter);
      expect(focused()).toBe(fighter);
      expect(clean(find('[role="status"]'))).toBe(`Fighter ${n} is added. ${n} of 6.`);
    }
    await tap('Fighter');
    expect(page.querySelector('.class-choice')).toBeNull();
    expect(focused()).toBe(find('#party-title'));
  });

  it('brings a refusal of a feat to the row that it is about', async () => {
    await add('Fighter');
    await edit('feats');
    for (const request of http.match((r) => r.url === FEATS_URL)) {
      const { params } = request.request;
      request.flush(featList(params.get('class')!, Number(params.get('level'))));
    }
    await settle();
    await click(find('.editor app-feat-choice .add'));
    await click(find('.editor button[data-value="alert"]'));
    await close();
    await play();
    await refuse(FEAT_REFUSALS.twice);
    expect(links()).toHaveLength(1);
    expect(links()[0]).toContain(FEAT_REFUSALS.twice.message);
    await follow(links()[0]);
    expect(title()).toContain('Background and feats');
    expect(focused().id).toBe('other-1-0');
    expect(describedBy(focused())).toBe(FEAT_REFUSALS.twice.message);
  });
});
