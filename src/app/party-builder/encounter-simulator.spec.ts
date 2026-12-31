import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MONSTERS, featList, itemList, simulate, speciesList } from '../../dev/party.fixture';
import { ITEM_REFUSALS } from '../../dev/party-items.fixture';
import { ITEMS_URL } from '../core/party/item-lists';
import { SimulateRequest } from '../core/party/party.model';
import { FEATS_URL } from '../core/party/feat-lists';
import { STORAGE_KEY } from '../core/party/party-draft';
import { SPECIES_URL } from '../core/party/species-lists';
import { SIMULATE_URL } from '../core/party/party.service';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { SimPage } from './sim-pages';

describe('the Encounter Simulator', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const text = () => page.textContent!.replace(/\s+/g, ' ');
  const button = (name: string) => {
    const found = [...page.querySelectorAll('button')].find(
      (b) => b.textContent!.replace(/\s+/g, ' ').trim() === name,
    );
    expect(found, `button "${name}"`).toBeTruthy();
    return found!;
  };
  const tap = (name: string) => {
    button(name).click();
    fixture.detectChanges();
  };
  const type = (field: HTMLInputElement | HTMLSelectElement, value: string, event = 'input') => {
    field.value = value;
    field.dispatchEvent(new Event(event));
    fixture.detectChanges();
  };
  const names = () => [...page.querySelectorAll('.hero__name')].map((e) => e.textContent!.trim());
  // Each of the three sub-pages holds its own part of what one page held.
  const on = async (sub: SimPage) => {
    if (fixture.desk.page() !== sub) await fixture.go(sub);
  };
  const addRogue = async () => {
    await on('party');
    if (!page.querySelector('.class-choice')) tap('Add a character');
    tap('Rogue');
    http.match((r) => r.method === 'GET');
  };
  const openCard = (index: number) => {
    const toggle = page.querySelectorAll<HTMLButtonElement>('.card__toggle')[index];
    if (toggle.getAttribute('aria-expanded') === 'true') return;
    toggle.click();
    fixture.detectChanges();
  };
  const editBasics = (index: number) => {
    openCard(index);
    page.querySelectorAll('app-hero-card')[index].querySelector<HTMLElement>('.row')!.click();
    fixture.detectChanges();
  };
  const nameField = () => page.querySelector<HTMLInputElement>('.editor #hero-name')!;
  const answer = () => {
    const request = http.expectOne(SIMULATE_URL);
    request.flush(simulate(request.request.body as SimulateRequest));
    fixture.detectChanges();
    return request.request.body as SimulateRequest;
  };
  const answerAll = () => {
    for (let step = 0; step < 3; step++) answer();
  };
  const fail = (status: number, body: object = {}) => {
    http.expectOne(SIMULATE_URL).flush(body, { status, statusText: 'No' });
    fixture.detectChanges();
  };
  const play = async () => {
    page.querySelector<HTMLButtonElement>('.bar__play')!.click();
    await fixture.settle();
  };
  const select = (selector: string) => page.querySelector<HTMLElement>(selector);
  const alert = (where: 'party' | 'fight') =>
    select(where === 'party' ? '.blocks' : '.fight [role="alert"]');
  const errorList = () =>
    [...page.querySelectorAll('.errors__list li')].map((li) => li.textContent!.trim());
  const choose = (selector: string) => {
    select(selector)!.click();
    fixture.detectChanges();
  };
  const way = async (mode: string) => {
    await on('encounter');
    choose(`input[name="fight-mode"][value="${mode}"]`);
  };
  const pickRating = async (cr: string) => {
    await on('encounter');
    type(page.querySelector('.fight select')!, cr, 'change');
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
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  it('asks the server for nothing when it opens', async () => {
    http.expectNone(() => true);
    expect(text()).toContain('No characters yet');
    await on('results');
    expect(text()).toContain('Gather a party first, then press Play to see how often');
    http.expectNone(() => true);
  });

  it('wakes the simulator on the first class that is picked', async () => {
    tap('Rogue');
    expect(http.match((r) => r.method === 'GET').map((r) => r.request.urlWithParams)).toEqual([
      '/api/party/monsters?limit=1',
    ]);
  });

  it('says that a name is changed once, when its field is left', async () => {
    await addRogue();
    openCard(0);
    select('.row[data-part="basics"]')!.click();
    fixture.detectChanges();
    const field = select('#hero-name') as HTMLInputElement;
    const said = () => select('.editor__said')!.textContent!.trim();
    for (const value of ['W', 'Wr', 'Wren']) {
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(said()).toBe('');
    }
    field.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(said()).toBe('The name is changed.');
  });

  it('asks for the class at once with nobody, without "Add a character"', () => {
    expect(page.querySelectorAll('.class-choice button')).toHaveLength(12);
    expect(page.querySelector('.add-hero')).toBeNull();
  });

  it('gives six rogues in three taps', async () => {
    tap('Rogue');
    http.match((r) => r.method === 'GET');
    openCard(0);
    tap('Fill the party with copies of Rogue 1');

    expect(names()).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Rogue ${n}`));
    expect(text()).toContain('6 of 6');
    expect(text()).toContain('The party is full.');
    expect(text()).not.toContain('Add a character');
    openCard(0);
    // A full party has no room for a copy, so the card does not offer one.
    const offered = [...page.querySelectorAll('.card__actions button')];
    expect(offered.map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      'Move Rogue 1 up',
      'Move Rogue 1 down',
      'Remove Rogue 1',
    ]);
  });

  it('copies and removes a character', async () => {
    await addRogue();
    openCard(0);
    tap('Copy Rogue 1');
    expect(names()).toEqual(['Rogue 1', 'Rogue 2']);
    openCard(0);
    tap('Remove Rogue 1');
    expect(names()).toEqual(['Rogue 2']);
  });

  it('sets the level of the whole party, also for who comes later', async () => {
    await addRogue();
    const level = page.querySelector<HTMLInputElement>('.party__level input')!;
    type(level, '9');
    await addRogue();
    expect([...page.querySelectorAll('.hero__sub')].map((e) => e.textContent!.trim())).toEqual([
      'Rogue 9, burst damage',
      'Rogue 9, burst damage',
    ]);
  });

  it('says what is missing and sends nothing', async () => {
    await play();
    expect(errorList()).toEqual(['Add a character first.']);
    http.expectNone(SIMULATE_URL);
  });

  it('plays a fight and shows the result', async () => {
    await addRogue();
    openCard(0);
    tap('Fill the party with copies of Rogue 1');
    await play();

    const body = answer();
    expect(body.party).toHaveLength(6);
    expect(text()).toContain('50 of 500 fights played…');
    // Until the last answer, the page shows the progress and no number yet.
    expect(page.querySelector('.chance')).toBeNull();
    expect(page.querySelector('progress')!.value).toBe(50);
    answer();
    answer();

    expect(text()).toContain('of 500 fights won.');
    expect(text()).toContain('Against ');
    expect(text()).toContain('(CR ');
    expect(page.querySelectorAll('.members li')).toHaveLength(6);
    expect(text()).toContain('Still standing in');
    expect(text()).toContain('is down at 0 Hit Points');
    expect(text()).toContain('A fight still undecided after 50 rounds counts as not won.');
    expect(text()).not.toContain('Cancel');
  });

  it('says once, not on every card, that a role is incomplete', async () => {
    await addRogue();
    openCard(0);
    tap('Copy Rogue 1');
    await play();
    const request = http.expectOne(SIMULATE_URL);
    const note = simulate(request.request.body as SimulateRequest).members[0].hero.notes[0];
    expect(note.code).toBe('role-incomplete');
    request.flush(simulate(request.request.body as SimulateRequest));
    answer();
    answer();
    expect(text().split(note.text)).toHaveLength(2);
    expect(text()).not.toContain('Species are not played');
  });

  it('keeps a result it has when cancelled, and lets no late answer in', async () => {
    await addRogue();
    await play();
    answer();
    const second = http.expectOne(SIMULATE_URL);
    tap('Cancel');
    expect(second.cancelled).toBe(true);
    expect(text()).toContain('Based on 50 fights.');
  });

  it('starts no second fight while one is under way', async () => {
    await addRogue();
    await play();
    const first = http.expectOne(SIMULATE_URL);
    await play();
    expect(first.cancelled).toBe(false);
    http.expectNone(SIMULATE_URL);
  });

  it('keeps the party when the simulator does not answer, and tries again', async () => {
    await addRogue();
    await play();
    http.expectOne(SIMULATE_URL).flush({}, { status: 500, statusText: 'No' });
    fixture.detectChanges();
    expect(text()).toContain('The simulator did not answer. Nothing is lost.');
    await on('party');
    expect(names()).toEqual(['Rogue 1']);
    await on('results');
    tap('Try again');
    answerAll();
    expect(page.querySelector('.chance')).toBeTruthy();
  });

  // Behind the open editor nothing of the page is read out, so the editor says it.
  const editorSaid = () => select('.editor__said')!.textContent!.trim();
  const resultSaid = () => select('.frame > [role="status"]')!.textContent!.trim();

  it('says the result inside the editor that is open when the fight ends', async () => {
    await addRogue();
    await play();
    await on('party');
    editBasics(0);
    answer();
    // Not every step of the way, only how it ended.
    expect(editorSaid()).toBe('');
    answer();
    answer();
    expect(resultSaid()).toContain('fights');
    expect(editorSaid()).toBe(resultSaid());
  });

  it('says a failure inside the editor that is open when it arrives', async () => {
    await addRogue();
    await play();
    await on('party');
    editBasics(0);
    fail(500);
    expect(editorSaid()).toBe('The simulator did not answer. Nothing is lost.');
  });

  it('keeps a refusal of "Try again" off a character that has changed since', async () => {
    await addRogue();
    await play();
    fail(500);
    await on('party');
    editBasics(0);
    type(nameField(), 'Wren');
    // "Try again" stands with the results, so the editor is closed for it and opened again.
    choose('.editor__x');
    await on('results');
    tap('Try again');
    await on('party');
    editBasics(0);
    // The same fight as before, so the refusal is about the rogue as they were.
    fail(422, { errors: [{ field: 'party[0].level', message: 'Bad level.' }] });
    expect(alert('party')).toBeNull();
    expect(select('app-hero-card .bad')).toBeNull();
    expect(select('.editor')!.textContent).not.toContain('Bad level.');
  });

  it('shows errors about the fight there and all others above the cards', async () => {
    await addRogue();
    await play();
    fail(422, {
      errors: [
        { field: 'party[0].level', message: 'Bad level.' },
        { field: 'enemies[0]', message: 'Bad monster.' },
        { field: 'challenge.shape', message: 'No such group.' },
      ],
    });
    expect(errorList()).toEqual([
      'Rogue 1, name, class, level and role: Bad level.',
      'Bad monster.',
      'No such group.',
    ]);
    expect(document.activeElement).toBe(alert('party'));
    expect(text()).toContain('The fight was not played. The reason stands above.');
    await on('encounter');
    expect(alert('fight')!.textContent).toContain('Bad monster.');
    expect(alert('fight')!.textContent).toContain('No such group.');
  });

  it('says whose name was refused, in words', async () => {
    await addRogue();
    openCard(0);
    tap('Copy Rogue 1');
    editBasics(1);
    type(nameField(), 'Bo 🗡');
    await play();
    fail(422, { errors: [{ field: 'party[1].name', message: 'must match "[\\p{L}]"' }] });
    expect(alert('party')!.textContent).toContain('“Bo 🗡” cannot be used as a name.');
    expect(alert('party')!.textContent).not.toContain('must match');
  });

  it('says at the fight that a monster is missing, and moves the focus there', async () => {
    await addRogue();
    await way('monsters');
    await play();
    expect(errorList()).toEqual(['Pick at least one monster.']);
    expect(alert('fight')!.textContent!.trim()).toBe('Pick at least one monster.');
    expect(document.activeElement).toBe(alert('party'));
  });

  it('takes an error away when what it is about changes', async () => {
    await play();
    expect(document.activeElement).toBe(alert('party'));
    await addRogue();
    expect(alert('party')).toBeNull();

    await way('monsters');
    await play();
    await on('party');
    type(page.querySelector<HTMLInputElement>('.party__level input')!, '7');
    await on('encounter');
    expect(alert('fight')).toBeTruthy();
    await way('difficulty');
    expect(alert('fight')).toBeNull();
  });

  it('takes a refusal away with its reason, and keeps the other', async () => {
    await addRogue();
    await play();
    fail(422, {
      errors: [
        { field: 'party[0].level', message: 'Bad level.' },
        { field: 'challenge', message: 'No such fight.' },
      ],
    });
    await on('encounter');
    choose('input[name="difficulty"][value="high"]');
    expect(alert('fight')).toBeNull();
    expect(alert('party')!.textContent).toContain('Bad level.');
    expect(alert('party')!.textContent).not.toContain('No such fight.');
    await on('party');
    type(page.querySelector<HTMLInputElement>('.party__level input')!, '7');
    expect(alert('party')).toBeNull();
    await on('results');
    expect(text()).toContain('Press Play to see how often they walk away.');
    expect(text()).not.toContain('The reason stands above');
  });

  it.each([
    [
      'the fight',
      async () => {
        await on('encounter');
        choose('input[name="shape"][value="swarm"]');
      },
    ],
    ['the party', () => addRogue()],
  ])('takes a refusal without a field away when %s changes', async (_, change) => {
    await addRogue();
    await play();
    fail(422, { detail: 'Too large for one fight.' });
    expect(alert('party')!.textContent).toContain('Too large for one fight.');
    await change();
    expect(alert('party')).toBeNull();
  });

  it('sends the name, role and level typed in a card', async () => {
    await addRogue();
    editBasics(0);
    type(nameField(), 'Vex');
    type(page.querySelector<HTMLSelectElement>('.editor .hero-level')!, '11', 'change');
    choose('.editor input[value="sustained-dps"]');
    await play();
    expect(answer().party[0]).toMatchObject({ name: 'Vex', level: 11, role: 'sustained-dps' });
    answer();
    answer();
  });

  it('puts the level of the whole party into range', async () => {
    await addRogue();
    const level = page.querySelector<HTMLInputElement>('.party__level input')!;
    type(level, '99');
    type(level, '99', 'change');
    expect(level.value).toBe('20');
    expect(text()).toContain('Rogue 20, burst damage');
    // The level does not change now, so only the page can put the field right.
    type(level, '');
    type(level, '', 'change');
    expect(level.value).toBe('20');
  });

  it('keeps one card open at a time', async () => {
    await addRogue();
    openCard(0);
    tap('Copy Rogue 1');
    const expanded = () =>
      [...page.querySelectorAll('.card__toggle')].map((t) => t.getAttribute('aria-expanded'));
    expect(expanded()).toEqual(['false', 'true']);
    openCard(0);
    expect(expanded()).toEqual(['true', 'false']);
  });

  it('follows a new and a removed character with the focus', async () => {
    const summary = (i: number) => page.querySelectorAll('.card__toggle')[i];
    await addRogue();
    // Another of the same class is one tap away, so the focus stays on it.
    button('Rogue').focus();
    tap('Rogue');
    expect(document.activeElement).toBe(button('Rogue'));
    openCard(0);
    tap('Copy Rogue 1');
    expect(document.activeElement).toBe(summary(2));
    openCard(1);
    tap('Remove Rogue 2');
    expect(document.activeElement!.textContent).toContain('Rogue 3');
    openCard(1);
    tap('Remove Rogue 3');
    expect(document.activeElement!.textContent).toContain('Rogue 1');
    openCard(0);
    tap('Remove Rogue 1');
    expect(document.activeElement).toBe(select('.class-choice button'));
  });

  it('moves the focus to the result when "Cancel" goes away', async () => {
    const heading = () => select('.result-title');
    await addRogue();
    await play();
    button('Cancel').focus();
    tap('Cancel');
    http.expectOne(SIMULATE_URL);
    expect(document.activeElement).toBe(heading());
    expect(select('.frame > [role="status"]')!.textContent).toBe('Cancelled.');

    await play();
    answer();
    button('Cancel').focus();
    answer();
    expect(document.activeElement).toBe(button('Cancel'));
    answer();
    expect(document.activeElement).toBe(heading());
  });

  it('leaves the focus alone when the fight ends elsewhere', async () => {
    await addRogue();
    await play();
    await on('party');
    button('Add a character').focus();
    answerAll();
    expect(document.activeElement).toBe(button('Add a character'));
  });

  it('goes on with the fight when the page is left', async () => {
    await addRogue();
    await play();
    answer();
    const second = http.expectOne(SIMULATE_URL);
    fixture.destroy();
    // The fight is kept with the route, for as long as the site is open.
    expect(second.cancelled).toBe(false);
    second.flush(simulate(second.request.body as SimulateRequest));
    http.expectOne(SIMULATE_URL).flush(simulate(second.request.body as SimulateRequest));
  });

  it('tries again with the fight as it was asked, and moves the focus to the result', async () => {
    await addRogue();
    await play();
    fail(500);
    await addRogue();
    await on('encounter');
    choose('input[name="difficulty"][value="high"]');
    await on('results');
    tap('Try again');
    expect(document.activeElement).toBe(select('.result-title'));
    const body = answer();
    expect(body.party).toHaveLength(1);
    expect(body.challenge!.difficulty).toBe('moderate');
    answer();
    answer();
  });

  it('keeps the picked monsters for the later steps', async () => {
    await addRogue();
    await way('monsters');
    fixture.editing.fight.update((fight) => ({
      ...fight,
      picks: [{ ...MONSTERS[0], count: 2 }],
    }));
    fixture.detectChanges();
    await play();
    for (let step = 0; step < 3; step++) {
      expect(answer().enemies).toEqual([{ monsterSlug: 'bandit', count: 2 }]);
    }
  });

  it('plays a Challenge Rating and sends the found monsters on', async () => {
    await addRogue();
    await way('cr');
    await play();
    expect(answer().challenge).toStrictEqual({ cr: 5, shape: 'single' });
    for (let step = 1; step < 3; step++) {
      const body = answer();
      expect(body.challenge).toBeUndefined();
      expect(body.enemies).toEqual([{ monsterSlug: 'hill-giant', count: 1 }]);
    }
    expect(text()).toContain('Against 1 × Hill Giant (CR 5)');
    expect(text()).toContain('1,800 XP,');
    expect(text()).not.toContain('You asked for');
  });

  it('tries a Challenge Rating again as it was asked', async () => {
    await addRogue();
    await way('cr');
    await pickRating('3');
    choose('input[name="shape"][value="mixed"]');
    await play();
    fail(500);
    await pickRating('8');
    await way('difficulty');
    await on('results');
    tap('Try again');
    expect(answer().challenge).toStrictEqual({ cr: 3, shape: 'mixed' });
    answer();
    answer();
    // 700 XP buys one ogre of 450.
    expect(text()).toContain(
      'You asked for Challenge Rating 3; these monsters come to 36% less XP than one such monster.',
    );
  });

  it('shows a refused Challenge Rating at the fight, until it changes', async () => {
    await addRogue();
    await way('cr');
    await play();
    fail(422, { errors: [{ field: 'challenge.cr', message: 'No monster of that rating.' }] });
    expect(errorList()).toEqual(['No monster of that rating.']);
    expect(document.activeElement).toBe(alert('party'));
    await on('encounter');
    expect(alert('fight')!.textContent!.trim()).toBe('No monster of that rating.');
    await pickRating('6');
    expect(alert('fight')).toBeNull();
  });

  it.each([
    ['Ranger', 'The simulator does not play the ranger’s spell slots yet.', false],
    ['Wizard', 'The standard list has no spell above level 3', true],
  ])('says what is missing for a %s', async (className, sentence, onlyHigh) => {
    const level = () => page.querySelector<HTMLInputElement>('.party__level input')!;
    tap(className);
    http.match((r) => r.method === 'GET');
    type(level(), onlyHigh ? '7' : '3');
    await play();
    // Without the simulator's own word on it.
    for (let step = 0; step < 3; step++) {
      const request = http.expectOne(SIMULATE_URL);
      const body = simulate(request.request.body as SimulateRequest);
      body.members.forEach((member) => (member.hero.notes = []));
      request.flush(body);
    }
    fixture.detectChanges();
    expect(text()).toContain(sentence);
  });
});

describe('the Encounter Simulator with magic items', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element | null) =>
    element?.textContent!.replace(/\s+/g, ' ').trim() ?? '';
  const all = (selector: string) => [...page.querySelectorAll<HTMLElement>(selector)];
  const click = (selector: string) => {
    page.querySelector<HTMLElement>(selector)!.click();
    fixture.detectChanges();
  };
  const set = (selector: string, value: string, event = 'change') => {
    const field = page.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event(event));
    fixture.detectChanges();
  };
  const serveItems = () => {
    for (const request of http.match((r) => r.url === ITEMS_URL)) {
      const { params } = request.request;
      request.flush(itemList(params.get('class')!, Number(params.get('level'))));
    }
    fixture.detectChanges();
  };
  const openItems = (card = 0) => {
    const toggle = all('.card__toggle')[card];
    if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
    fixture.detectChanges();
    all('app-hero-card')[card].querySelector<HTMLElement>('.row[data-part="items"]')!.click();
    fixture.detectChanges();
    serveItems();
  };
  const take = (slug: string) => {
    click('.editor .add');
    click(`.editor .pick[data-value="${slug}"]`);
  };
  // "Play" leads to the results; the test goes on at the party.
  const play = async () => {
    click('.bar__play');
    await fixture.go('party');
  };
  /** Answers all steps, and gives back what the last one asked. */
  const answer = (items: object[]) => {
    let asked!: SimulateRequest;
    for (let step = 0; step < 3; step++) {
      const request = http.expectOne(SIMULATE_URL);
      asked = request.request.body as SimulateRequest;
      const body = simulate(asked);
      Object.assign(body.members[0].hero, { fidelity: { text: 'Told.', entries: items } });
      request.flush(body);
    }
    fixture.detectChanges();
    return asked;
  };
  const refuse = (body: object) => {
    http.expectOne(SIMULATE_URL).flush(body, { status: 422, statusText: 'No' });
    fixture.detectChanges();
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
    fixture.detectChanges();
    page = fixture.nativeElement;
    const tap = (name: string) => {
      all('button')
        .find((button) => clean(button) === name)!
        .click();
      fixture.detectChanges();
    };
    tap('Fighter');
    http.match((r) => r.method === 'GET');
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  const bag = { of: 'item', name: 'cloak-of-protection', grade: 'no-effect', text: 'Outdone.' };
  const row = () => page.querySelector('.editor .item');

  it('shows the answer’s word on an item until the character changes', async () => {
    openItems();
    take('cloak-of-protection');
    click('.editor__x');
    await play();
    answer([bag]);

    openItems();
    expect(clean(row()!.querySelector('.item__mark'))).toBe('No effect in a fight');
    expect(clean(row()!.querySelector('.item__text'))).toBe('Outdone.');

    take('ring-of-protection');
    expect(row()!.querySelector('.item__mark')).toBeNull();
    expect(clean(row()!.querySelector('.item__text'))).not.toBe('Outdone.');
  });

  it('puts a refusal at the item it names', async () => {
    openItems();
    take('cloak-of-protection');
    take('ring-of-protection');
    click('.editor__x');
    await play();
    refuse({
      errors: [
        { field: 'party[0].items[1].item', message: 'no such ring here', code: 'item-attunement' },
      ],
    });
    openItems();
    const [cloak, ring] = all('.editor .item');
    expect(clean(cloak.querySelector('.faults'))).toBe('');
    expect(clean(ring.querySelector('.faults'))).toContain('no such ring here');
  });

  it('puts too many attuned items at the head of the part', async () => {
    openItems();
    take('cloak-of-protection');
    click('.editor__x');
    await play();
    refuse(ITEM_REFUSALS.tooManyAttuned);
    expect(clean(page.querySelector('app-hero-card'))).toContain('leave 1 out');
    openItems();
    expect(clean(page.querySelector('.editor .items > .faults'))).toContain('leave 1 out');
    expect(row()!.querySelector('.faults')).toBeNull();
  });

  it('copies a character with their items', async () => {
    openItems();
    take('cloak-of-protection');
    click('.editor__x');
    click('.card__copy');
    await play();
    const { party } = answer([]);
    expect(party.map((member) => ('items' in member ? member.items : undefined))).toEqual([
      [{ item: 'cloak-of-protection' }],
      [{ item: 'cloak-of-protection' }],
    ]);
  });

  it('keeps the items when the class changes, and does not send what it cannot use', async () => {
    openItems();
    // An item with a bonus opens its kinds first.
    click('.editor .add');
    click('.editor .pick[data-value="weapon"]');
    click('.editor .pick[data-value="weapon-1"]');
    take('cloak-of-protection');
    click('.editor__x');
    const toggle = all('.card__toggle')[0];
    if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
    fixture.detectChanges();
    click('app-hero-card .row[data-part="basics"]');
    set('.editor #hero-class', 'monk');
    http.match((r) => r.url !== ITEMS_URL);
    serveItems();
    click('.editor__x');

    openItems();
    expect(all('.editor .item__name').map((name) => clean(name))).toEqual([
      'Weapon +1',
      'Cloak of Protection',
    ]);
    expect(clean(row()!.querySelector('.item__unused'))).toContain('Not used:');
    click('.editor__x');
    await play();
    const request = http.expectOne(SIMULATE_URL);
    const { party } = request.request.body as SimulateRequest;
    expect('items' in party[0] ? party[0].items : undefined).toEqual([
      { item: 'cloak-of-protection' },
    ]);
    // The simulator counts those it was sent: its first is their second.
    const error = { field: 'party[0].items[0].item', message: 'not this cloak' };
    request.flush({ errors: [error] }, { status: 422, statusText: 'No' });
    fixture.detectChanges();
    openItems();
    const [weapon, cloak] = all('.editor .item');
    expect(clean(weapon.querySelector('.faults'))).toBe('');
    expect(clean(cloak.querySelector('.faults'))).toContain('not this cloak');
  });
});

describe('the Encounter Simulator with a kept party that was edited, or whose lists did not load', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const kept = (heroes: object[]) =>
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, level: 5, heroes, fight: {} }));
  const hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
  const start = async (lists: boolean) => {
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
    TestBed.tick();
    for (const request of http.match((r) => r.method === 'GET')) {
      const { url } = request.request;
      if (!lists) request.flush(null, { status: 502, statusText: 'Bad Gateway' });
      else if (url === SPECIES_URL) request.flush(speciesList('fighter', 5));
      else if (url === FEATS_URL) request.flush(featList('fighter', 5));
    }
    fixture.detectChanges();
  };
  const play = async () => {
    page.querySelector<HTMLElement>('.bar__play')!.click();
    await fixture.go('party');
    return http.expectOne(SIMULATE_URL);
  };

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  it('sends what the choices offer only, and puts a refusal of the rest at its place', async () => {
    kept([
      {
        ...hero,
        species: { species: 'human' },
        feats: [
          { feat: 'grappler', from: 'species' },
          { feat: 'savage-attacker', from: 'other' },
        ],
      },
      { ...hero, id: 2, name: 'Bo', species: { species: 'dwarf', option: 'elven-lineage-drow' } },
    ]);
    await start(true);
    const request = await play();
    const { party } = request.request.body as SimulateRequest;
    const sent = party as { species?: unknown; feats?: unknown[] }[];
    expect(sent[0].feats).toEqual([{ feat: 'savage-attacker', from: 'other' }]);
    expect(sent[1].species).toEqual({ species: 'dwarf' });
    // The simulator counts the feats it was sent: its first is their second.
    const error = { field: 'party[0].feats[0].feat', message: 'not this feat' };
    request.flush({ errors: [error] }, { status: 422, statusText: 'No' });
    fixture.detectChanges();
    expect(clean(page.querySelector('.blocks')!)).toContain(
      'Ash, background and feats: not this feat',
    );
    // What is kept is left as it is.
    expect(localStorage.getItem(STORAGE_KEY)).toContain('grappler');
  });

  it('says a missing choice in its own words where the list did not load', async () => {
    kept([{ ...hero, species: { species: 'elf' } }]);
    await start(false);
    const request = await play();
    const message = 'an elf has a lineage: name elven-lineage-drow or elven-lineage-wood-elf';
    request.flush(
      { errors: [{ field: 'party[0].species.option', message }] },
      { status: 422, statusText: 'No' },
    );
    fixture.detectChanges();
    const card = clean(page.querySelector('app-hero-card')!);
    expect(card).toContain('Choose a lineage.');
    expect(card).not.toContain('elven-lineage');
  });
});
