import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { featList } from '../../dev/party.fixture';
import { FEATS_URL } from '../core/party/feat-lists';
import { Hero } from '../core/party/party.model';
import { FeatChoice } from './feat-choice';
import { PartyBuilder } from './party-builder';

const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const fromSheet = { way: 'sheet', sheet: ['16', '14', '14', '8', '10', '10'] } as const;

describe('choosing a background', () => {
  let fixture: ComponentFixture<FeatChoice>;
  let http: HttpTestingController;
  let page: HTMLElement;
  let hero: Hero;
  let changes: Partial<Hero>[];

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const input = (name: string, value: string) =>
    page.querySelector<HTMLInputElement>(`input[name="${name}-1"][value="${value}"]`)!;
  const backgrounds = () => [...page.querySelectorAll('.background .option')].map(clean);
  const select = (points: 1 | 2) =>
    page.querySelector<HTMLSelectElement>(`select[data-points="${points}"]`)!;
  const swap = () => page.querySelector<HTMLInputElement>('input[type="checkbox"]')!;

  // What the page does with each change.
  const set = (next: Hero) => {
    hero = next;
    fixture.componentRef.setInput('hero', next);
    fixture.detectChanges();
  };
  const pick = (field: HTMLInputElement) => {
    field.click();
    fixture.detectChanges();
  };
  const give = (points: 1 | 2, key: string) => {
    select(points).value = key;
    select(points).dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const serve = () => {
    for (const request of http.match((r) => r.url === FEATS_URL)) {
      const { params } = request.request;
      request.flush(featList(params.get('class')!, Number(params.get('level'))));
    }
    fixture.detectChanges();
  };
  const show = (who: Hero) => {
    fixture = TestBed.createComponent(FeatChoice);
    page = fixture.nativeElement;
    changes = [];
    fixture.componentInstance.changed.subscribe((change) => {
      changes.push(change);
      set({ ...hero, ...change });
    });
    set(who);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('asks for the list, then offers "None" first and each background with its scores and feat', () => {
    show(fighter);
    expect(page.querySelector('app-skeleton')).toBeTruthy();
    expect(clean(page.querySelector('.feats__news')!)).toBe('Looking for feats.');
    serve();
    expect(backgrounds()).toEqual([
      'None, The two best scores get +2 and +1, and there is no feat from a background.',
      'Acolyte, Intelligence, Wisdom and Charisma. Feat: Magic Initiate.',
      'Criminal, Dexterity, Constitution and Intelligence. Feat: Alert.',
      'Sage, Constitution, Intelligence and Wisdom. Feat: Magic Initiate.',
      'Soldier, Strength, Dexterity and Constitution. Feat: Savage Attacker.',
    ]);
    expect(input('background', '').checked).toBe(true);
    expect(page.querySelector('.raise')).toBeNull();
    expect(clean(page.querySelector('.feats__news')!)).toBe('4 backgrounds to choose from.');
  });

  it('raises the two scores the hero arranges highest, until somebody says otherwise', () => {
    show(fighter);
    serve();
    pick(input('background', 'criminal'));
    // A fighter puts Constitution before Dexterity, and Intelligence last.
    expect(changes).toEqual([
      { background: { slug: 'criminal', raise: ['con', 'con', 'dex'] }, feats: undefined },
    ]);
    expect(input('raise', 'two').checked).toBe(true);
    expect([select(2).value, select(1).value]).toEqual(['con', 'dex']);

    give(2, 'int');
    expect(hero.background!.raise).toEqual(['int', 'int', 'dex']);
    give(1, 'int');
    expect(hero.background!.raise).toEqual(['dex', 'dex', 'int']);
    give(2, 'int');
    expect(hero.background!.raise).toEqual(['int', 'int', 'dex']);
    give(1, 'con');
    expect(hero.background!.raise).toEqual(['int', 'int', 'con']);

    pick(input('raise', 'all'));
    expect(hero.background!.raise).toEqual(['dex', 'con', 'int']);
    expect(select(2)).toBeNull();
    expect(input('raise', 'all').checked).toBe(true);
    pick(input('raise', 'two'));
    expect(hero.background!.raise).toEqual(['con', 'con', 'dex']);

    pick(input('background', ''));
    expect(hero.background).toBeUndefined();
  });

  it('lets an alert character stay where they are in the turn order, and forgets that with the background', () => {
    const own = { feat: 'savage-attacker', from: 'other' } as const;
    show({ ...fighter, feats: [own] });
    serve();
    pick(input('background', 'criminal'));
    expect(clean(page.querySelector('.given')!)).toContain(
      'The background’s feat. Alert: the Proficiency Bonus counts for Initiative',
    );
    expect(swap().checked).toBe(true);
    pick(swap());
    expect(hero.feats).toEqual([
      own,
      { feat: 'alert', from: 'background', choices: { swap: 'never' } },
    ]);
    expect(swap().checked).toBe(false);
    pick(swap());
    expect(hero.feats).toEqual([own]);
    pick(swap());
    pick(input('background', 'soldier'));
    expect(hero.feats).toEqual([own]);
    expect(swap()).toBeNull();
  });

  it('chooses nothing that is raised for scores from a sheet', () => {
    show({ ...fighter, scores: fromSheet });
    serve();
    expect(clean(page.querySelector('.sheet')!)).toBe(
      'Your scores already hold what the background and the feats raised.',
    );
    expect(backgrounds()[0]).toBe('None, There is no feat from a background.');
    pick(input('background', 'criminal'));
    expect(page.querySelector('.raise')).toBeNull();
    expect(swap().checked).toBe(true);
  });

  it('says that the list did not load, and asks again on the way back', () => {
    show(fighter);
    http.expectOne((r) => r.url === FEATS_URL).flush(null, { status: 500, statusText: 'Bad' });
    fixture.detectChanges();
    expect(clean(page)).toContain('The list of feats did not load');
    page.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    serve();
    expect(backgrounds()).toHaveLength(5);
  });
});

describe('a background on the Party Builder', () => {
  let fixture: ComponentFixture<PartyBuilder>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const tap = (name: string, within: Element = page) => {
    const button = [...within.querySelectorAll('button')].find((b) => clean(b) === name);
    expect(button, `button "${name}"`).toBeTruthy();
    button!.click();
    fixture.detectChanges();
  };
  const card = () => page.querySelector<HTMLElement>('app-hero-card')!;
  const row = () => card().querySelector<HTMLElement>('.row[data-part="feats"]')!;
  const editor = () => page.querySelector<HTMLDialogElement>('dialog.editor')!;
  const serve = () => {
    const requests = http.match((r) => r.url === FEATS_URL);
    for (const request of requests) {
      const { params } = request.request;
      request.flush(featList(params.get('class')!, Number(params.get('level'))));
    }
    fixture.detectChanges();
    return requests.length;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PartyBuilder],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(PartyBuilder);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    document.body.append(page);
    fixture.detectChanges();
    tap('Add a character');
    tap('Fighter');
    http.match((r) => r.url === '/api/party/monsters');
    card().querySelector<HTMLButtonElement>('.card__toggle')!.click();
    fixture.detectChanges();
  });

  afterEach(() => page.remove());

  it('is chosen from the card’s row, named there, and taken back with one touch', () => {
    // No list is asked for before the choice is opened.
    expect(http.match((r) => r.url === FEATS_URL)).toHaveLength(0);
    expect(clean(row())).toContain('By the rules');
    row().click();
    fixture.detectChanges();
    expect(clean(editor().querySelector('.editor__state')!)).toBe('By the rules.');
    expect(serve()).toBe(1);
    editor().querySelector<HTMLInputElement>('input[value="criminal"]')!.click();
    fixture.detectChanges();
    expect(clean(row())).toContain('Criminal, Alert');
    expect(clean(card().querySelector('.mine')!)).toBe('Yours: Criminal, 1 feat.');
    expect(clean(editor().querySelector('.editor__said')!)).toBe('Criminal is chosen.');

    tap('Back to the rules', editor());
    expect(clean(row())).toContain('By the rules');
    expect(editor().querySelector<HTMLInputElement>('input[value=""]')!.checked).toBe(true);
    // Once for the class and level, for the card and the editor alike.
    expect(http.match((r) => r.url === FEATS_URL)).toHaveLength(0);
  });
});
