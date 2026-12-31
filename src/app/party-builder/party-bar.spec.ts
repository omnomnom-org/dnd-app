import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { simulate } from '../../dev/party.fixture';
import { SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { PartyBuilder } from './party-builder';

describe('the bar and the old result of the Party Builder', () => {
  let fixture: ComponentFixture<PartyBuilder>;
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
  const play = () => {
    playButton().click();
    fixture.detectChanges();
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
    const at = fixture.componentInstance['editAt']();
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
  const level = (value: string) => type(find<HTMLInputElement>('.party__level input'), value);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PartyBuilder],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PartyBuilder);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    document.body.append(page);
    fixture.detectChanges();
  });

  afterEach(() => page.remove());

  it('has the only "Play" and says what it would play', () => {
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

  it('asks for a character when "Play" is tapped without one', () => {
    play();
    expect(find('.party .errors')).toBeTruthy();
    http.expectNone(SIMULATE_URL);
  });

  it('says "Playing…" and takes no second tap while the fight plays', () => {
    add('Rogue');
    play();
    expect(clean(playButton())).toBe('Playing…');
    expect(playButton().getAttribute('aria-disabled')).toBe('true');
    play();
    answerAll();
    expect(clean(playButton())).toBe('Play again');
    expect(playButton().getAttribute('aria-disabled')).toBeNull();
  });

  it('moves the focus to the result when it arrives and the focus is still on "Play"', () => {
    add('Rogue');
    playButton().focus();
    play();
    answer();
    TestBed.tick();
    expect(document.activeElement).toBe(find('.result-title'));
  });

  it('calls a result old from a change until that change is undone', () => {
    add('Rogue');
    add('Bard');
    play();
    answerAll();
    expect(old()).toBe('');
    level('7');
    expect(old()).toBe('This fight was played before you changed Rogue 1 and Bard 1.');
    undo();
    expect(old()).toBe('');
  });

  it('keeps a result current through a new name', () => {
    add('Rogue');
    play();
    answerAll();
    type(nameField(), 'Wren');
    expect(old()).toBe('');
  });

  it('calls a result old after another order and after another fight', () => {
    add('Rogue');
    add('Bard');
    play();
    answerAll();
    const sentence = 'This fight was played before you changed the party or the fight.';
    openCard(0);
    tap('Copy Rogue 1');
    expect(old()).toBe(sentence);
    undo();
    find<HTMLInputElement>('input[name="fight-mode"][value="cr"]').click();
    fixture.detectChanges();
    expect(old()).toBe(sentence);
  });

  it('says in the bar that the result is old when no change is left to take back', () => {
    add('Rogue');
    play();
    answerAll();
    level('7');
    expect(barText()).toBe('The whole party is level 7.');
    undo();
    undo();
    expect(barText()).toBe('The result is from before your changes.');
    expect(find('.bar__undo')).toBeNull();
  });

  it('shows the percentage of the fight before this one after the next result', () => {
    add('Rogue');
    play();
    answerAll();
    expect(find('.result-before')).toBeNull();
    const first = clean(find('.chance')).match(/\d+%/)![0];
    level('7');
    play();
    answerAll();
    expect(old()).toBe('');
    expect(clean(find('.result-before'))).toBe(`The fight before this one: ${first}.`);
  });

  it('gives each character of the result a place to be found', () => {
    add('Rogue');
    play();
    answerAll();
    const name = find('#did-1');
    expect(clean(name)).toBe('Rogue 1');
    expect(name.getAttribute('tabindex')).toBe('-1');
  });
});
