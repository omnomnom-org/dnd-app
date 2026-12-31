import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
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
    card.edit.subscribe((part) => said.push(`edit ${part}`));
    card.copied.subscribe(() => said.push('copy'));
    card.filled.subscribe(() => said.push('fill'));
    card.removed.subscribe(() => said.push('remove'));
    fixture.detectChanges();
    page = fixture.nativeElement;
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

  it('has a row for each part of the class, with its value', () => {
    show('open', true);
    expect(rows().map((r) => r.dataset['part'])).toEqual(['basics', 'scores', 'weapon']);
    expect(value('basics')).toBe('Fighter, level 5, tank');
    expect(value('scores')).toBe('By the role');
    expect(value('weapon')).toBe('By the role');
    show('hero', { ...hero, classSlug: 'wizard', role: 'controller' });
    expect(rows().map((r) => r.dataset['part'])).toEqual(['basics', 'scores', 'spells']);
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
      'Copy Ash',
      'Fill the party with copies of Ash',
      'Remove Ash',
    ]);
    for (const button of acts()) (button as HTMLButtonElement).click();
    expect(said).toEqual(['copy', 'fill', 'remove']);
  });

  it('offers no copy when the party is full', () => {
    show('open', true);
    show('full', true);
    expect(acts().map(clean)).toEqual(['Remove Ash']);
  });

  it('reads no spell list for somebody who picked nothing', () => {
    show('open', true);
    show('hero', { ...hero, classSlug: 'wizard', role: 'controller' });
    TestBed.inject(HttpTestingController).verify();
  });
});
