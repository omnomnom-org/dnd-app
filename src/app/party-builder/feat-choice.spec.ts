import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FEAT_REFUSALS, featList } from '../../dev/party.fixture';
import { FEATS_URL } from '../core/party/feat-lists';
import { FeatPick, Hero } from '../core/party/party.model';
import { FeatChoice } from './feat-choice';
import { PartyBuilder } from './party-builder';

const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const fromSheet = { way: 'sheet', sheet: ['16', '14', '14', '8', '10', '10'] } as const;

describe('choosing a background and feats', () => {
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

  const row = (level: number) =>
    page.querySelector<HTMLButtonElement>(`#level-1-${level} .level__row`)!;
  const rows = () => [...page.querySelectorAll('.level__row')];
  const values = () => [...page.querySelectorAll('.level__value')].map(clean);
  const touch = (button: HTMLElement) => {
    button.click();
    fixture.detectChanges();
  };
  const option = (value: string) =>
    page.querySelector<HTMLButtonElement>(`button[data-value="${value}"]`)!;
  const offered = () =>
    [...page.querySelectorAll<HTMLElement>('button[data-value]')].map((b) => b.dataset['value']);
  const behind = () => page.querySelector<HTMLButtonElement>('button.behind')!;
  const take = (level: number, value: string) => {
    touch(row(level));
    if (!option(value)) touch(behind());
    touch(option(value));
  };
  const field = (selector: string, value: string) => {
    const box = page.querySelector<HTMLSelectElement>(selector)!;
    box.value = value;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const raised = () => hero.feats![0].choices!.raise;
  const shape = (value: string) =>
    page.querySelector<HTMLInputElement>(`input[name$="-shape"][value="${value}"]`)!;
  const warning = () => page.querySelector('.warning');

  it('has a row for each level at which the class gives a feat, one list open at a time', () => {
    show({ ...fighter, level: 8 });
    serve();
    expect(rows().map((r) => clean(r.querySelector('.level__title')!))).toEqual([
      'Level 4',
      'Level 6',
      'Level 8',
    ]);
    expect(values()).toEqual(Array(3).fill('By the rules: raises the best score'));
    expect(offered()).toEqual([]);

    touch(row(4));
    expect(row(4).getAttribute('aria-expanded')).toBe('true');
    expect([...page.querySelectorAll('h4')].map(clean)).toEqual([
      'Improvement',
      'General',
      'Origin',
      'Fighting Style',
    ]);
    // Boons do not fit yet; what is not played waits behind its button.
    expect(offered()).not.toContain('boon-of-fate');
    expect(offered()).not.toContain('two-weapon-fighting');
    expect(clean(behind())).toBe('Show the 2 feats the simulator does not play yet');
    touch(behind());
    expect(clean(option('two-weapon-fighting'))).toContain('is not played yet');

    touch(row(8));
    expect(row(4).getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelectorAll('app-pick-list')).toHaveLength(1);
    touch(row(8));
    expect(page.querySelector('app-pick-list')).toBeNull();
    expect(changes).toEqual([]);
  });

  it('takes an improvement with the best score raised, to be shared out, and gives it back', async () => {
    show(fighter);
    serve();
    take(4, 'ability-score-improvement');
    await fixture.whenStable();
    expect(changes).toEqual([
      {
        feats: [
          {
            feat: 'ability-score-improvement',
            from: 'class',
            level: 4,
            choices: { raise: ['str', 'str'] },
          },
        ],
      },
    ]);
    expect(values()).toEqual(['+2 Strength']);
    expect(page.querySelector('app-pick-list')).toBeNull();
    expect(document.activeElement).toBe(row(4));

    touch(shape('two'));
    expect(raised()).toEqual(['str', 'con']);
    field('select[data-place="1"]', 'str');
    expect(raised()).toEqual(['con', 'str']);
    field('select[data-place="0"]', 'wis');
    expect(raised()).toEqual(['wis', 'str']);
    expect(shape('two').checked).toBe(true);
    touch(shape('one'));
    expect(raised()).toEqual(['str', 'str']);
    field('select[data-place="0"]', 'cha');
    expect(raised()).toEqual(['cha', 'cha']);

    touch(row(4));
    expect(option('ability-score-improvement').getAttribute('aria-pressed')).toBe('true');
    // Taking the same one again changes nothing.
    const before = changes.length;
    touch(option('ability-score-improvement'));
    expect(changes).toHaveLength(before);
    touch(row(4));
    touch(page.querySelector<HTMLButtonElement>('app-pick-list button.pick')!);
    expect(hero.feats).toBeUndefined();
  });

  it('shows what a feat does and the one score it raises', () => {
    show({ ...fighter, level: 8 });
    serve();
    take(4, 'archery');
    take(8, 'grappler');
    expect(hero.feats).toEqual([
      { feat: 'archery', from: 'class', level: 4 },
      { feat: 'grappler', from: 'class', level: 8, choices: { raise: ['str'] } },
    ]);
    const detail = page.querySelector('#level-1-8 app-feat-detail')!;
    expect(clean(detail)).toContain('Grappler: only the +1 to Strength or Dexterity is played');
    expect(shape('one')).toBeNull();
    field('#level-1-8 select', 'dex');
    expect(hero.feats![1].choices).toEqual({ raise: ['dex'] });
    take(4, 'defense');
    expect(hero.feats!.map((pick) => pick.feat)).toEqual(['defense', 'grappler']);
  });

  it('says once that a feat without effect costs the increase of the level', () => {
    show(fighter);
    serve();
    take(4, 'savage-attacker');
    expect(warning()).toBeNull();
    take(4, 'skilled');
    expect(clean(warning()!)).toBe('This takes the place of +2 to their best score.');
    take(4, 'two-weapon-fighting');
    expect(warning()).toBeTruthy();
    // What was taken stays in sight, though it is not played.
    touch(row(4));
    expect(offered()).toContain('two-weapon-fighting');
    expect(clean(behind())).toBe('Show the 1 feat the simulator does not play yet');
  });

  it('asks for the swap of an alert character and the list of a magic initiate', () => {
    show(fighter);
    serve();
    take(4, 'alert');
    pick(swap());
    expect(hero.feats![0].choices).toEqual({ swap: 'never' });
    pick(swap());
    expect(hero.feats![0].choices).toBeUndefined();
    take(4, 'magic-initiate');
    field('select[data-list]', 'druid');
    expect(hero.feats![0].choices).toEqual({ list: 'druid' });
    field('select[data-list]', '');
    expect(hero.feats![0].choices).toBeUndefined();
  });

  it('offers a boon only from the level that may take it, and finds any feat by name', () => {
    show({ ...fighter, level: 20 });
    serve();
    expect(rows()).toHaveLength(7);
    touch(row(4));
    expect(offered()).not.toContain('boon-of-fate');
    touch(row(19));
    expect(offered()).toContain('boon-of-fate');
    expect(offered()).not.toContain('boon-of-spell-recall');

    const search = (words: string) => {
      const box = page.querySelector<HTMLInputElement>('app-search-box input')!;
      box.value = words;
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    search('two-weapon');
    expect(offered()).toEqual(['two-weapon-fighting']);
    expect(behind()).toBeNull();
    search('nothing of the kind');
    expect(offered()).toEqual([]);
    expect(clean(page.querySelector('app-pick-list .hint')!)).toBe('No feat of that name.');
  });

  it('names what waits for a level the character does not have, and what it does not know', () => {
    show({
      ...fighter,
      level: 6,
      feats: [
        { feat: 'grappler', from: 'class', level: 8, choices: { raise: ['str'] } },
        { feat: 'lucky', from: 'class', level: 5 },
      ],
    });
    serve();
    // Level 5 gives no feat: what stands there has a row, so that it can be taken back.
    expect(values()).toEqual([
      'By the rules: raises the best score',
      'Lucky',
      'By the rules: raises the best score',
    ]);
    expect(clean(page.querySelector('#level-1-5')!)).toContain(
      'The simulator does not know this feat.',
    );
    expect(clean(page.querySelector('.kept')!)).toBe('Level 8: Grappler, from level 8 on');
    // It can be taken back where it stands.
    touch(row(5));
    touch(page.querySelector<HTMLButtonElement>('app-pick-list button.pick')!);
    expect(hero.feats!.map((p) => p.feat)).toEqual(['grappler']);
  });

  it('promises no raise and asks for none with scores from a sheet', () => {
    show({ ...fighter, scores: fromSheet });
    serve();
    expect(values()).toEqual(['By the rules: your scores stay as they are']);
    take(4, 'ability-score-improvement');
    expect(values()).toEqual(['Ability Score Improvement']);
    expect(page.querySelector('app-feat-detail select, app-feat-detail input')).toBeNull();
    take(4, 'two-weapon-fighting');
    expect(warning()).toBeNull();
  });

  const add = () => page.querySelector<HTMLButtonElement>('#add-1');
  const others = () => [...page.querySelectorAll<HTMLElement>('.other')];
  const titles = () => others().map((o) => clean(o.querySelector('.other__head span')!));
  const remove = (i: number) => others()[i].querySelector<HTMLButtonElement>('.other__remove')!;

  it('adds a feat from elsewhere out of the same list, and takes it away again', async () => {
    show(fighter);
    serve();
    expect(clean(page.querySelector('.others')!)).toContain(
      'Your game master gave it, or another rule did.',
    );
    expect(add()!.getAttribute('aria-expanded')).toBe('false');
    touch(add()!);
    expect(add()!.getAttribute('aria-expanded')).toBe('true');
    // No row "by the rules", nothing marked as chosen, and no boon at level 5.
    expect(page.querySelector('.others button[aria-pressed]')).toBeNull();
    expect(offered()).toContain('savage-attacker');
    expect(offered()).not.toContain('');
    expect(offered()).not.toContain('boon-of-fate');
    expect(offered()).not.toContain('two-weapon-fighting');
    expect(clean(behind())).toContain('not play');

    touch(option('alert'));
    expect(hero.feats).toEqual([{ feat: 'alert', from: 'other' }]);
    expect(offered()).toEqual([]);
    await fixture.whenStable();
    expect(document.activeElement).toBe(add());
    expect(others()[0].querySelector('app-feat-detail')).toBeTruthy();

    touch(add()!);
    touch(option('ability-score-improvement'));
    expect(hero.feats![1]).toEqual({
      feat: 'ability-score-improvement',
      from: 'other',
      choices: { raise: ['str', 'str'] },
    });
    expect(titles()).toEqual(['Alert', '+2 Strength']);
    expect(clean(remove(1))).toBe('Remove +2 Strength');

    add()!.blur();
    touch(remove(0));
    expect(hero.feats!.map((p) => p.feat)).toEqual(['ability-score-improvement']);
    await fixture.whenStable();
    expect(document.activeElement).toBe(add());
    touch(remove(0));
    expect(hero.feats).toBeUndefined();
    expect(others()).toHaveLength(0);
  });

  it('keeps the other feats of the character when one from elsewhere is changed', () => {
    const asi: FeatPick = {
      feat: 'ability-score-improvement',
      from: 'other',
      choices: { raise: ['str', 'str'] },
    };
    show({ ...fighter, feats: [{ feat: 'alert', from: 'other' }, { ...asi }] });
    serve();
    field('#other-1-1 select', 'dex');
    expect(hero.feats![0]).toEqual({ feat: 'alert', from: 'other' });
    expect(hero.feats![1].choices!.raise).toContain('dex');
  });

  it('stops adding at twenty feats', () => {
    const skilled = { feat: 'skilled', from: 'other' } as const;
    show({ ...fighter, feats: Array.from({ length: 19 }, () => ({ ...skilled })) });
    serve();
    expect(add()).toBeTruthy();
    set({ ...hero, feats: [...hero.feats!, { ...skilled }] });
    expect(add()).toBeNull();
    expect(clean(page.querySelector('.others')!)).toContain('At most 20 feats can be named.');
  });

  it('names an improvement from elsewhere by its name under a sheet, and a feat it does not know', () => {
    show({
      ...fighter,
      scores: fromSheet,
      feats: [
        { feat: 'ability-score-improvement', from: 'other', choices: { raise: ['str', 'str'] } },
        { feat: 'lucky', from: 'other' },
      ],
    });
    serve();
    expect(titles()).toEqual(['Ability Score Improvement', 'Lucky']);
    expect(clean(others()[1])).toContain('The simulator does not know this feat.');
    expect(clean(remove(1))).toBe('Remove Lucky');
  });

  it('says why the simulator refused at the row that it is about', () => {
    const grappler: FeatPick = { feat: 'grappler', from: 'class', choices: { raise: ['str'] } };
    show({
      ...fighter,
      level: 8,
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
      feats: [
        { ...grappler, level: 4 },
        { feat: 'alert', from: 'other' },
      ],
    });
    fixture.componentRef.setInput('reported', [
      FEAT_REFUSALS.background,
      FEAT_REFUSALS.scores,
      { ...FEAT_REFUSALS.twice, field: 'party[0].feats[1].feat' },
    ]);
    serve();
    const at = (selector: string) => {
      const found = page.querySelector(selector)!;
      const id = found.getAttribute('aria-describedby');
      return id ? clean(page.querySelector(`#${id}`)!) : '';
    };
    expect(at('.background')).toBe(FEAT_REFUSALS.background.message);
    expect(at('#level-1-4')).toBe(FEAT_REFUSALS.scores.message);
    expect(at('#level-1-6')).toBe('');
    expect(at('#other-1-0')).toBe(FEAT_REFUSALS.twice.message);
    expect(page.querySelectorAll('.faults')).toHaveLength(3);

    fixture.componentRef.setInput('reported', []);
    fixture.detectChanges();
    expect(page.querySelector('.faults')).toBeNull();
    expect(at('#level-1-4')).toBe('');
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
