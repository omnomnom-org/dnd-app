import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { featList, itemList, speciesList } from '../../dev/party.fixture';
import { FEATS_URL } from '../core/party/feat-lists';
import { ITEMS_URL } from '../core/party/item-lists';
import { SPECIES_URL } from '../core/party/species-lists';
import { Hero } from '../core/party/party.model';
import { HeroCard } from './hero-card';

describe('HeroCard', () => {
  let fixture: ComponentFixture<HeroCard>;
  let page: HTMLElement;
  let said: string[];

  const hero: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const show = (name: string, value: unknown) => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };
  const toggle = () => page.querySelector<HTMLButtonElement>('.card__toggle')!;
  const rows = () => [...page.querySelectorAll<HTMLButtonElement>('.row')];
  const row = (part: string) => page.querySelector<HTMLButtonElement>(`[data-part="${part}"]`)!;
  const value = (part: string) => clean(row(part).querySelector('.row__value')!);
  const acts = () => [...page.querySelectorAll('.card__actions button')];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeroCard],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(HeroCard);
    fixture.componentRef.setInput('hero', hero);
    said = [];
    const card = fixture.componentInstance;
    card.openChange.subscribe((open) => said.push(`open ${open}`));
    card.edit.subscribe((at) => said.push(`edit ${at.part}`));
    card.copied.subscribe(() => said.push('copy'));
    card.filled.subscribe(() => said.push('fill'));
    card.removed.subscribe(() => said.push('remove'));
    card.moved.subscribe((by) => said.push(`move ${by}`));
    card.storyWanted.subscribe(() => said.push('story'));
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  it('asks for the list that names a background, and only when there is one', () => {
    const http = TestBed.inject(HttpTestingController);
    const asked = () => http.match((r) => r.url === FEATS_URL);
    expect(asked()).toHaveLength(0);
    show('hero', { ...hero, background: { slug: 'soldier' } });
    TestBed.tick();
    const [request] = asked();
    request.flush(featList('fighter', 5));
    show('open', true);
    expect(value('feats')).toBe('Soldier, Savage Attacker');
  });

  it('asks for the magic items of a character who has some, and only then', () => {
    const http = TestBed.inject(HttpTestingController);
    const asked = () => http.match((r) => r.url === ITEMS_URL);
    expect(asked()).toHaveLength(0);
    show('hero', { ...hero, items: [{ item: 'cloak-of-protection' }] });
    TestBed.tick();
    const [request] = asked();
    expect(request.request.params.get('class')).toBe('fighter');
    expect(request.request.params.get('level')).toBe('5');
    request.flush(itemList('fighter', 5));
  });

  it('asks for the species list for a character who has one, and only then', () => {
    const http = TestBed.inject(HttpTestingController);
    const asked = () => http.match((r) => r.url === SPECIES_URL);
    expect(asked()).toHaveLength(0);
    const species = { species: 'elf', option: 'elven-lineage-wood-elf' };
    show('hero', { ...hero, species });
    TestBed.tick();
    const [request] = asked();
    request.flush(speciesList('fighter', 5));
    show('open', true);
    expect(value('species')).toBe('Elf, Wood Elf');
  });

  it('has "Choose" on the items of somebody who has none, and "Change" on the others', () => {
    show('open', true);
    const word = (part: string) => clean(row(part).querySelector('.row__word')!);
    expect([word('items'), word('weapon')]).toEqual(['Choose', 'Change']);
    show('hero', { ...hero, items: [{ item: 'cloak-of-protection' }] });
    expect(word('items')).toBe('Change');
  });

  it('shows the name, class, level and role, and "No name" without one', () => {
    expect(page.querySelector('.hero__name')!.textContent).toContain('Ash');
    expect(clean(page.querySelector('.hero__sub')!)).toBe('Fighter 5, tank');
    show('hero', { ...hero, name: '' });
    expect(page.querySelector('.hero__name')!.textContent).toContain('No name');
  });

  it('is closed until asked, and says which way it wants to go', () => {
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(rows()).toEqual([]);
    expect(acts()).toEqual([]);
    toggle().click();
    show('open', true);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    toggle().click();
    expect(said).toEqual(['open true', 'open false']);
  });

  it('shows what the last Play said of them, once, with its way to the field', () => {
    const sheet = { way: 'sheet', sheet: ['8', '18', '14', '10', '12', ''] } as const;
    show('hero', { ...hero, scores: sheet });
    show('errors', [
      { part: 'scores', field: 'sheet-1-cha', text: 'Charisma is missing.' },
      { part: 'weapon', field: 'weapon-1', text: 'No such weapon.' },
    ]);
    const problems = () => [...page.querySelectorAll<HTMLButtonElement>('button.bad')];
    expect(problems().map((b) => clean(b.querySelector('.bad__text')!))).toEqual([
      'Charisma is missing.',
      'No such weapon.',
    ]);
    expect(problems()[1].classList).toContain('bad--blocks');
    let asked: unknown;
    fixture.componentInstance.edit.subscribe((at) => (asked = at));
    problems()[1].click();
    expect(asked).toEqual({ part: 'weapon', field: 'weapon-1' });
    show('open', true);
    expect(clean(row('weapon'))).toContain('No such weapon.');
    expect(clean(row('scores')).split('Charisma is missing.')).toHaveLength(2);
  });

  it('has a row for each part of the class, with its value', () => {
    show('open', true);
    const parts = () => rows().map((r) => r.dataset['part']);
    expect(parts()).toEqual(['basics', 'species', 'feats', 'scores', 'weapon', 'items']);
    expect(value('basics')).toBe('Fighter, level 5, tank');
    expect(value('scores')).toBe('By the role');
    expect(value('weapon')).toBe('By the role');
    show('hero', { ...hero, classSlug: 'wizard', role: 'controller' });
    expect(parts()).toEqual(['basics', 'species', 'feats', 'scores', 'spells', 'items']);
    row('spells').click();
    expect(said).toEqual(['edit spells']);
  });

  it('marks what somebody chose as theirs, and nothing else', () => {
    show('open', true);
    const theirs = () =>
      rows()
        .filter((r) => r.querySelector('.row__yours'))
        .map((r) => r.dataset['part']);
    expect(theirs()).toEqual([]);
    show('hero', { ...hero, weapon: 'Longsword' });
    expect(theirs()).toEqual(['weapon']);
    expect(value('weapon')).toBe('Longsword');
    expect(row('scores').classList).toContain('row--role');
    expect(row('weapon').classList).not.toContain('row--role');
    expect(row('basics').classList).not.toContain('row--role');
  });

  it('says on the row what is wrong with a part', () => {
    show('open', true);
    expect(page.querySelector('.row__issue')).toBeNull();
    show('hero', { ...hero, name: '' });
    expect(clean(row('basics').querySelector('.row__issue--blocks')!)).toBe(
      'Every character needs a name.',
    );
  });

  it('passes on copying, filling and removing, and names whom', () => {
    show('open', true);
    expect(acts().map(clean)).toEqual([
      'Move Ash up',
      'Move Ash down',
      'Copy Ash',
      'Remove Ash',
      'Fill the party with copies of Ash',
    ]);
    for (const button of acts()) (button as HTMLButtonElement).click();
    expect(said).toEqual(['move -1', 'move 1', 'copy', 'remove', 'fill']);
  });

  it('offers no copy when the party is full', () => {
    show('open', true);
    show('full', true);
    expect(acts().map(clean)).toEqual(['Move Ash up', 'Move Ash down', 'Remove Ash']);
  });

  it('reads no spell list for somebody who picked nothing', () => {
    show('open', true);
    show('hero', { ...hero, classSlug: 'wizard', role: 'controller' });
    expect(TestBed.inject(HttpTestingController).match(() => true)).toEqual([]);
  });

  it('has no numbers until a fight gave them, and then eight of them', () => {
    expect(page.querySelector('.nums')).toBeNull();
    show('numbers', { hp: 44, ac: 18, scores: [16, 13, 15, 8, 12, 10] });
    const read = [...page.querySelectorAll('.nums div')].map((pair) => [
      clean(pair.querySelector('dt [aria-hidden]')!),
      clean(pair.querySelector('dt .visually-hidden')!),
      clean(pair.querySelector('dd')!),
    ]);
    expect(read).toEqual([
      ['HP', 'Hit Points', '44'],
      ['AC', 'Armor Class', '18'],
      ['STR', 'Strength', '16'],
      ['DEX', 'Dexterity', '13'],
      ['CON', 'Constitution', '15'],
      ['INT', 'Intelligence', '8'],
      ['WIS', 'Wisdom', '12'],
      ['CHA', 'Charisma', '10'],
    ]);
  });

  it('shows a gap for a number that did not come', () => {
    show('numbers', { hp: null, ac: null, scores: null });
    expect([...page.querySelectorAll('.nums dd')].map(clean)).toEqual(Array(8).fill('–'));
  });

  it('says when the numbers are from before a change', () => {
    show('old', true);
    expect(page.textContent).not.toContain('before your change');
    show('numbers', { hp: 44, ac: 18, scores: null });
    expect(page.querySelector('.nums')!.classList).toContain('nums--old');
    expect(clean(page.querySelector('.mine')!)).toContain(
      'The numbers are from before your change.',
    );
    // A space between the two sentences of the line.
    expect(clean(page.querySelector('.mine')!)).toContain('your change. Everything by');
    show('old', false);
    expect(page.querySelector('.nums')!.classList).not.toContain('nums--old');
    expect(page.textContent).not.toContain('before your change');
  });

  it('says in a line what is theirs, in the order of the parts', () => {
    const mine = () => clean(page.querySelector('.mine')!);
    expect(mine()).toBe('Everything by the rules and the role.');
    show('hero', { ...hero, weapon: 'Longsword', scores: { way: 'array' } });
    expect(mine()).toBe('Yours: standard array, Longsword.');
  });

  it('shows what is wrong while closed, at most twice, each with its way there', () => {
    const boxes = () => [...page.querySelectorAll<HTMLButtonElement>('.bad')];
    expect(boxes()).toEqual([]);
    const sheet = { way: 'sheet', sheet: ['', '', '', '', '', ''] } as const;
    show('hero', { ...hero, name: '', scores: sheet });
    expect(boxes().map((b) => b.dataset['part'])).toEqual(['basics', 'scores']);
    expect(clean(boxes()[0])).toBe(
      'Every character needs a name. Change name, class, level and role of A character',
    );
    expect(boxes()[0].classList).toContain('bad--blocks');
    boxes()[1].click();
    expect(said).toEqual(['edit scores']);
    // The open card says it on the rows.
    show('open', true);
    expect(boxes()).toEqual([]);
  });

  it('moves no further than the party goes', () => {
    show('open', true);
    const move = (way: string) => page.querySelector(`.card__${way}`)!;
    expect(move('up').getAttribute('aria-disabled')).toBeNull();
    show('first', true);
    expect(move('up').getAttribute('aria-disabled')).toBe('true');
    expect(move('down').getAttribute('aria-disabled')).toBeNull();
    show('last', true);
    expect(move('down').getAttribute('aria-disabled')).toBe('true');
  });

  it('says below the rows how the character fought, after a fight they were in', () => {
    show('open', true);
    expect(page.querySelector('.after')).toBeNull();
    show('summary', 'Weaker than at the table.');
    show('story', true);
    expect(clean(page.querySelector('.after__summary')!)).toBe('Weaker than at the table.');
    const link = page.querySelector<HTMLButtonElement>('.after__story')!;
    expect(clean(link)).toBe('What Ash did in the last fight');
    link.click();
    expect(said).toEqual(['story']);
  });
});
