import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { simulate } from '../../dev/party.fixture';
import { SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { PartyBuilder } from './party-builder';

describe('PartyBuilder', () => {
  let fixture: ComponentFixture<PartyBuilder>;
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
  const addRogue = () => {
    tap('Add a character');
    http.match((r) => r.method === 'GET');
    tap('Rogue');
  };
  const answer = () => {
    const request = http.expectOne(SIMULATE_URL);
    request.flush(simulate(request.request.body as SimulateRequest));
    fixture.detectChanges();
    return request.request.body as SimulateRequest;
  };
  const answerAll = () => {
    for (let step = 0; step < 3; step++) answer();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PartyBuilder],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(PartyBuilder);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  it('asks the server for nothing when it opens', () => {
    http.expectNone(() => true);
    expect(text()).toContain('No characters yet');
    expect(text()).toContain('Play a fight to see how it goes.');
  });

  it('wakes the simulator on the first "Add a character"', () => {
    tap('Add a character');
    expect(http.match((r) => r.method === 'GET').map((r) => r.request.urlWithParams)).toEqual([
      '/api/party/weapons?level=5',
      '/api/party/armors?level=5',
    ]);
  });

  it('gives six rogues in three taps', () => {
    tap('Add a character');
    http.match((r) => r.method === 'GET');
    tap('Rogue');
    tap('Fill the party with copies of Rogue 1');

    expect(names()).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Rogue ${n}`));
    expect(text()).toContain('6 of 6');
    expect(text()).toContain('The party is full.');
    expect(text()).not.toContain('Add a character');
    expect(button('Copy Rogue 1').disabled).toBe(true);
  });

  it('copies and removes a character', () => {
    addRogue();
    tap('Copy Rogue 1');
    expect(names()).toEqual(['Rogue 1', 'Rogue 2']);
    tap('Remove Rogue 1');
    expect(names()).toEqual(['Rogue 2']);
  });

  it('sets the level of the whole party, also for who comes later', () => {
    addRogue();
    const level = page.querySelector<HTMLInputElement>('.party__level input')!;
    type(level, '9');
    addRogue();
    expect([...page.querySelectorAll('.hero__sub')].map((e) => e.textContent!.trim())).toEqual([
      'Rogue 9, burst damage',
      'Rogue 9, burst damage',
    ]);
  });

  it('says what is missing and sends nothing', () => {
    tap('Play the fight');
    expect(page.querySelector('.party [role="alert"]')!.textContent).toContain(
      'Add a character first.',
    );
    http.expectNone(SIMULATE_URL);
  });

  it('plays a fight and shows the result', () => {
    addRogue();
    tap('Fill the party with copies of Rogue 1');
    tap('Play the fight');

    const body = answer();
    expect(body.party).toHaveLength(6);
    expect(text()).toContain('50 of 500 fights played…');
    expect(page.querySelector('.chance')).toBeTruthy();
    answer();
    answer();

    expect(text()).toContain('of 500 fights won.');
    expect(text()).toContain('Against ');
    expect(text()).toContain('(CR ');
    expect(page.querySelectorAll('.members li')).toHaveLength(6);
    expect(text()).toContain('Alive at the end in');
    expect(text()).toContain('A fight still undecided after 50 rounds counts as not won.');
    expect(text()).not.toContain('Cancel');
  });

  it('says once, not on every card, that a role is incomplete', () => {
    addRogue();
    tap('Copy Rogue 1');
    tap('Play the fight');
    const request = http.expectOne(SIMULATE_URL);
    const note = simulate(request.request.body as SimulateRequest).members[0].hero.notes[0];
    expect(note.code).toBe('role-incomplete');
    request.flush(simulate(request.request.body as SimulateRequest));
    answer();
    answer();
    expect(text().split(note.text)).toHaveLength(2);
  });

  it('keeps a result it has when cancelled, and lets no late answer in', () => {
    addRogue();
    tap('Play the fight');
    answer();
    const second = http.expectOne(SIMULATE_URL);
    tap('Cancel');
    expect(second.cancelled).toBe(true);
    expect(text()).toContain('Based on 50 fights.');
  });

  it('drops the fight under way when a new one is started', () => {
    addRogue();
    tap('Play the fight');
    const first = http.expectOne(SIMULATE_URL);
    tap('Play the fight');
    expect(first.cancelled).toBe(true);
    answerAll();
  });

  it('keeps the party when the simulator does not answer, and tries again', () => {
    addRogue();
    tap('Play the fight');
    http.expectOne(SIMULATE_URL).flush({}, { status: 500, statusText: 'No' });
    fixture.detectChanges();
    expect(text()).toContain('The simulator did not answer. Nothing is lost.');
    expect(names()).toEqual(['Rogue 1']);
    tap('Try again');
    answerAll();
    expect(page.querySelector('.chance')).toBeTruthy();
  });

  it('shows errors about monsters at the fight and all others above the cards', () => {
    addRogue();
    tap('Play the fight');
    http.expectOne(SIMULATE_URL).flush(
      {
        errors: [
          { field: 'party[0].name', message: 'Bad name.' },
          { field: 'enemies[0]', message: 'Bad monster.' },
        ],
      },
      { status: 422, statusText: 'No' },
    );
    fixture.detectChanges();
    expect(page.querySelector('.party [role="alert"]')!.textContent).toContain('Bad name.');
    expect(page.querySelector('.party [role="alert"]')!.textContent).not.toContain('Bad monster.');
    expect(page.querySelector('.fight [role="alert"]')!.textContent).toContain('Bad monster.');
  });

  it.each([
    ['Ranger', 'The simulator does not play the ranger’s spell slots yet.', false],
    ['Wizard', 'Spells above level 3 are not played yet', true],
  ])('says what is missing for a %s', (className, sentence, onlyHigh) => {
    const level = () => page.querySelector<HTMLInputElement>('.party__level input')!;
    tap('Add a character');
    http.match((r) => r.method === 'GET');
    tap(className);
    type(level(), onlyHigh ? '6' : '3');
    tap('Play the fight');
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
