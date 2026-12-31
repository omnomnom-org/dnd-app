import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Hero } from '../core/party/party.model';
import { HeroCard } from './hero-card';

describe('HeroCard', () => {
  let fixture: ComponentFixture<HeroCard>;
  let page: HTMLElement;
  let changes: Partial<Hero>[];
  let said: string[];

  const hero: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
  const inputs = () => page.querySelectorAll('input');
  const selects = () => page.querySelectorAll('select');
  const type = (field: HTMLInputElement | HTMLSelectElement, value: string, event = 'input') => {
    field.value = value;
    field.dispatchEvent(new Event(event));
  };
  const button = (name: string) =>
    [...page.querySelectorAll('button')].find((b) =>
      b.textContent!.replace(/\s+/g, ' ').trim().startsWith(name),
    )!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HeroCard] }).compileComponents();
    fixture = TestBed.createComponent(HeroCard);
    fixture.componentRef.setInput('hero', hero);
    changes = [];
    said = [];
    const card = fixture.componentInstance;
    card.changed.subscribe((change) => changes.push(change));
    card.classChanged.subscribe((slug) => said.push(`class ${slug}`));
    card.openChange.subscribe((open) => said.push(`open ${open}`));
    card.copied.subscribe(() => said.push('copy'));
    card.filled.subscribe(() => said.push('fill'));
    card.removed.subscribe(() => said.push('remove'));
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  it('shows the name, class, level and role, and "No name" without one', () => {
    expect(page.querySelector('.hero__name')!.textContent).toContain('Ash');
    expect(page.querySelector('.hero__sub')!.textContent!.trim()).toBe('Fighter 5, tank');
    expect(selects()[1].value).toBe('tank');
    expect([...selects()[1].options].map((o) => o.text)).toEqual(['Tank', 'Steady damage']);
    fixture.componentRef.setInput('hero', { ...hero, name: '' });
    fixture.detectChanges();
    expect(page.querySelector('.hero__name')!.textContent).toContain('No name');
  });

  it('says what was typed and chosen', () => {
    type(inputs()[0], 'Bo');
    type(inputs()[1], '7');
    type(selects()[0], 'monk', 'change');
    type(selects()[1], 'sustained-dps', 'change');
    expect(changes).toEqual([{ name: 'Bo' }, { level: 7 }, { role: 'sustained-dps' }]);
    expect(said).toEqual(['class monk']);
  });

  it.each([
    ['99', 20],
    ['0', 1],
    ['', 5],
  ])('puts the level "%s" into range when the field is left', (typed, level) => {
    const field = inputs()[1];
    type(field, typed);
    expect(changes).toEqual([]);
    field.dispatchEvent(new Event('change'));
    expect(field.value).toBe(String(level));
    expect(changes).toEqual([{ level }]);
  });

  it('passes on opening, copying, filling and removing', () => {
    page.querySelector('details')!.dispatchEvent(new Event('toggle'));
    button('Copy').click();
    button('Fill the party').click();
    button('Remove').click();
    expect(said).toEqual(['open false', 'copy', 'fill', 'remove']);
  });

  it('offers no copy when the party is full', () => {
    fixture.componentRef.setInput('full', true);
    fixture.detectChanges();
    expect([button('Copy').disabled, button('Fill the party').disabled]).toEqual([true, true]);
    expect(button('Remove').disabled).toBe(false);
  });
});
