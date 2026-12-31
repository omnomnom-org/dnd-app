import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FEAT_REFUSALS, featList } from '../../dev/party.fixture';
import { FEATS_URL } from '../core/party/feat-lists';
import { FeatPick, Hero } from '../core/party/party.model';
import { FeatChoice } from './feat-choice';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';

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
  const backgrounds = () => [...page.querySelectorAll('.background .option')].map((e) => clean(e));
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
  const values = () => [...page.querySelectorAll('.level__value')].map((e) => clean(e));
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
    expect([...page.querySelectorAll('h4')].map((e) => clean(e))).toEqual([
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
    expect(clean(warning()!)).toBe('This takes the place of the +2 that the rules would add.');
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
    expect(clean(page.querySelector('.kept .hint')!)).toBe('Level 8: Grappler, from level 8 on');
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
    // The rules have raised Strength at level 4: two more points would not both count.
    expect(hero.feats![1]).toEqual({
      feat: 'ability-score-improvement',
      from: 'other',
      choices: { raise: ['con', 'con'] },
    });
    expect(titles()).toEqual(['Alert', '+2 Constitution']);
    expect(clean(remove(1))).toBe('Remove +2 Constitution');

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

  const at = (selector: string) => {
    const found = page.querySelector(selector)!;
    const id = found.getAttribute('aria-describedby');
    return id ? clean(page.querySelector(`#${id}`)!) : '';
  };
  const price = () => page.querySelector('.price');
  const over = () => page.querySelector('.over');

  it('keeps what is taken in its place, says so in words and does not let it be chosen', () => {
    show({
      ...fighter,
      level: 8,
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
      feats: [{ feat: 'archery', from: 'class', level: 6 }],
    });
    serve();
    touch(row(4));
    for (const slug of ['alert', 'archery']) {
      expect(option(slug).getAttribute('aria-disabled'), slug).toBe('true');
      expect(clean(option(slug))).toContain(', already taken');
      // A button that is disabled outright would not be reached.
      expect(option(slug).disabled).toBe(false);
    }
    expect(option('defense').getAttribute('aria-disabled')).toBeNull();
    expect(clean(option('grappler'))).toContain(', Needs Strength or Dexterity 13');
    touch(option('alert'));
    expect(changes).toEqual([]);
    expect(page.querySelector('app-pick-list')).toBeTruthy();

    // What may be taken again, and the row’s own pick, stay free.
    touch(row(6));
    expect(option('archery').getAttribute('aria-disabled')).toBeNull();
    expect(option('skilled').getAttribute('aria-disabled')).toBeNull();
    touch(add()!);
    expect(option('archery').getAttribute('aria-disabled')).toBe('true');
  });

  it('judges a score it knows at the place of the row, not at the end', () => {
    // Strength and Dexterity get the two lowest of the six numbers; one level is left to the rules.
    show({
      ...fighter,
      level: 6,
      scores: {
        way: 'array',
        sheet: ['', '', '', '', '', ''],
        order: { places: [5, 4, 0, 1, 2, 3], classSlug: 'fighter', role: 'tank' },
      },
      background: { slug: 'acolyte', raise: ['int', 'int', 'wis'] },
    });
    serve();
    touch(row(4));
    expect(clean(option('grappler'))).toContain(', they have less in both');
    expect(option('grappler').getAttribute('aria-disabled')).toBe('true');
    // Behind the level left to the rules the page does not know them.
    touch(row(6));
    expect(option('grappler').getAttribute('aria-disabled')).toBeNull();
  });

  it('says what the simulator would refuse at the row where it can be put right', () => {
    show({
      ...fighter,
      classSlug: 'wizard',
      role: 'controller',
      level: 8,
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
      feats: [
        { feat: 'archery', from: 'class', level: 4 },
        { feat: 'alert', from: 'other' },
      ],
    });
    serve();
    expect(at('#level-1-4')).toBe('Archery does not fit: it needs the Fighting Style feature.');
    expect(at('#other-1-0')).toBe('Alert is taken twice: Criminal already gives it.');
    // The same reason from the simulator is not said twice.
    fixture.componentRef.setInput('reported', [
      {
        field: 'party[0].feats[1].feat',
        message: 'Alert is taken twice: Criminal already gives it',
      },
    ]);
    fixture.detectChanges();
    expect(page.querySelectorAll('#other-1-0-faults li')).toHaveLength(1);
  });

  it('offers only the way back at a level that gives no feat any more', () => {
    show({
      ...fighter,
      classSlug: 'wizard',
      role: 'controller',
      level: 8,
      feats: [{ feat: 'skilled', from: 'class', level: 6 }],
    });
    serve();
    expect(at('#level-1-6')).toContain('they get no feat from their class at level 6');
    touch(row(6));
    expect(offered()).toEqual([]);
    expect([...page.querySelectorAll('app-pick-list button')].map((e) => clean(e))).toEqual([
      'By the rules: raises the best score',
    ]);
    expect(price()).toBeNull();
    touch(page.querySelector<HTMLButtonElement>('app-pick-list button.pick')!);
    expect(hero.feats).toBeUndefined();
  });

  it('removes what waits for a level with its own button', () => {
    const feats: FeatPick[] = [
      { feat: 'alert', from: 'class', level: 8 },
      { feat: 'skilled', from: 'other' },
    ];
    show({ ...fighter, level: 4, feats });
    serve();
    const button = page.querySelector<HTMLButtonElement>('.kept button')!;
    expect(clean(button)).toBe('Remove Alert');
    touch(button);
    expect(hero.feats).toEqual([feats[1]]);
    expect(page.querySelector('.kept')).toBeNull();
  });

  it('says before anything is picked at a level what it takes the place of', () => {
    show(fighter);
    serve();
    expect(clean(row(4).querySelector('.level__act')!)).toBe('Choose');
    expect(price()).toBeNull();
    touch(row(4));
    expect(clean(price()!)).toBe('A feat takes the place of the +2 that the rules would add.');
    touch(option('grappler'));
    expect(clean(row(4).querySelector('.level__act')!)).toBe('Change');
    // One point where the rules would add two, and a boon likewise.
    expect(clean(warning()!)).toBe('This takes the place of the +2 that the rules would add.');
    // From elsewhere nothing is given up.
    touch(add()!);
    expect(price()).toBeNull();
    touch(option('skilled'));
    expect(page.querySelector('.other .warning')).toBeNull();

    show({ ...fighter, scores: fromSheet });
    serve();
    touch(row(4));
    expect(price()).toBeNull();
  });

  it('says that no score goes above 20, and with the page’s own numbers only when a point is lost', () => {
    show(fighter);
    serve();
    take(4, 'ability-score-improvement');
    expect(clean(over()!)).toBe('No score goes above 20. What is over is lost.');
    take(4, 'alert');
    expect(over()).toBeNull();

    // Strength 15 from the array, +2 from the background: 17 before level 4.
    show({
      ...fighter,
      scores: { way: 'array', sheet: [] },
      background: { slug: 'soldier', raise: ['str', 'str', 'con'] },
    });
    serve();
    take(4, 'ability-score-improvement');
    expect(over()).toBeNull();
    const one: FeatPick = {
      feat: 'ability-score-improvement',
      from: 'class',
      level: 4,
      choices: { raise: ['str', 'str'] },
    };
    set({ ...hero, level: 8, feats: [one, { ...one, level: 6 }] });
    serve();
    expect(clean(page.querySelector('#level-1-6 .over')!)).toBe(
      'No score goes above 20: Strength is 19 before this, so 1 point is lost.',
    );
  });

  it('shares the points out to what still has room', () => {
    show({
      ...fighter,
      level: 8,
      feats: [{ feat: 'archery', from: 'class', level: 6 }],
    });
    serve();
    // Level 4 is left to the rules, which raise Strength: two more would not both count.
    take(8, 'ability-score-improvement');
    expect(hero.feats![1].choices).toEqual({ raise: ['con', 'con'] });
    touch(shape('two'));
    expect(hero.feats![1].choices!.raise).toEqual(['con', 'dex']);
    touch(shape('one'));
    expect(hero.feats![1].choices!.raise).toEqual(['con', 'con']);
  });

  it('counts only the feats of levels the character has against the 20', () => {
    const skilled: FeatPick = { feat: 'skilled', from: 'other' };
    show({
      ...fighter,
      feats: [
        { feat: 'alert', from: 'class', level: 8 },
        ...Array.from({ length: 19 }, () => ({ ...skilled })),
      ],
    });
    serve();
    expect(add()).toBeTruthy();
    set({ ...hero, level: 8 });
    serve();
    expect(add()).toBeNull();
    set({ ...hero, feats: [...hero.feats!, { ...skilled }] });
    expect(at('.feats')).toBe('21 feats are named, and a character has at most 20. Take 1 away.');
  });

  it('says why the simulator refused at the row that it is about', () => {
    const grappler: FeatPick = { feat: 'grappler', from: 'class', choices: { raise: ['str'] } };
    show({
      ...fighter,
      level: 8,
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
      feats: [
        { ...grappler, level: 4 },
        { feat: 'skilled', from: 'other' },
      ],
    });
    fixture.componentRef.setInput('reported', [
      FEAT_REFUSALS.background,
      FEAT_REFUSALS.scores,
      { ...FEAT_REFUSALS.twice, field: 'party[0].feats[1].feat' },
    ]);
    serve();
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

describe('a background in the Encounter Simulator', () => {
  let fixture: Simulator;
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
    tap('Add a character');
    tap('Fighter');
    http.match((r) => r.url === '/api/party/monsters');
    card().querySelector<HTMLButtonElement>('.card__toggle')!.click();
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('does not play a feat that is taken twice, and says where it is', () => {
    const level = page.querySelector<HTMLInputElement>('#party-level')!;
    level.value = '4';
    level.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    row().click();
    fixture.detectChanges();
    serve();
    editor().querySelector<HTMLButtonElement>('.level__row')!.click();
    fixture.detectChanges();
    editor().querySelector<HTMLButtonElement>('button[data-value="alert"]')!.click();
    fixture.detectChanges();
    // Alert of the background comes after: it cannot be kept from being chosen.
    editor().querySelector<HTMLInputElement>('input[value="criminal"]')!.click();
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('.bar__play')!.click();
    fixture.detectChanges();
    expect([...page.querySelectorAll('.errors__list li')].map((e) => clean(e))).toEqual([
      expect.stringContaining(
        'Fighter 1, background and feats: Alert is taken twice: Criminal already gives it.',
      ),
    ]);
    expect(http.match((r) => r.method === 'POST')).toHaveLength(0);
  });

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
    expect(clean(card().querySelector('.mine')!)).toBe('Yours: Criminal.');
    expect(clean(editor().querySelector('.editor__said')!)).toBe('Criminal is chosen.');

    tap('Back to the rules', editor());
    expect(clean(row())).toContain('By the rules');
    expect(editor().querySelector<HTMLInputElement>('input[value=""]')!.checked).toBe(true);
    // Once for the class and level, for the card and the editor alike.
    expect(http.match((r) => r.url === FEATS_URL)).toHaveLength(0);
  });
});
