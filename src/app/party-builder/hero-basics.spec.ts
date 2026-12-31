import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Hero } from '../core/party/party.model';
import { HeroBasics } from './hero-basics';

describe('name, class, level and role in the editor', () => {
  let fixture: ComponentFixture<HeroBasics>;
  let page: HTMLElement;
  let changes: Partial<Hero>[];
  let classes: string[];

  const hero: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
  const find = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector)!;
  const name = () => find<HTMLInputElement>('#hero-name');
  const level = () => find<HTMLSelectElement>('.hero-level');
  const type = (field: HTMLInputElement | HTMLSelectElement, value: string, event = 'input') => {
    field.value = value;
    field.dispatchEvent(new Event(event));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HeroBasics] }).compileComponents();
    fixture = TestBed.createComponent(HeroBasics);
    fixture.componentRef.setInput('hero', hero);
    changes = [];
    classes = [];
    fixture.componentInstance.changed.subscribe((change) => changes.push(change));
    fixture.componentInstance.classChanged.subscribe((slug) => classes.push(slug));
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  it('shows who the character is, with the roles of the class', () => {
    expect(name().value).toBe('Ash');
    expect(find<HTMLSelectElement>('.hero-class').value).toBe('fighter');
    expect(level().value).toBe('5');
    expect(find<HTMLInputElement>('input[name="hero-role"]:checked').value).toBe('tank');
    expect([...page.querySelectorAll('.role')].map((r) => r.textContent!.trim())).toEqual([
      'Tank',
      'Steady damage',
    ]);
  });

  it('offers the levels 1 to 20 and no other', () => {
    expect([...level().options].map((o) => o.value)).toEqual(
      Array.from({ length: 20 }, (_, i) => String(i + 1)),
    );
  });

  it('says what was typed and chosen', () => {
    type(name(), 'Bo');
    type(level(), '7', 'change');
    type(find<HTMLSelectElement>('.hero-class'), 'monk', 'change');
    find<HTMLInputElement>('input[value="sustained-dps"]').click();
    expect(changes).toEqual([{ name: 'Bo' }, { level: 7 }, { role: 'sustained-dps' }]);
    expect(classes).toEqual(['monk']);
  });

  it('says at the field that the name is missing', () => {
    expect(name().getAttribute('aria-invalid')).not.toBe('true');
    expect(name().getAttribute('aria-describedby')).toBeNull();
    fixture.componentRef.setInput('hero', { ...hero, name: ' ' });
    fixture.detectChanges();
    expect(name().getAttribute('aria-invalid')).toBe('true');
    const told = page.querySelector(`#${name().getAttribute('aria-describedby')}`)!;
    expect(told.textContent).toContain('Every character needs a name.');
  });

  it('says at each field what the simulator said of it, and the rest above', () => {
    fixture.componentRef.setInput('reported', [
      { field: 'party[0].level', message: 'Bad level.' },
      { field: 'party[0].role', message: 'Bad role.' },
      { field: 'party[0].type', message: 'Bad class.' },
      { field: 'party[0].name', message: 'Bad name.' },
      { field: 'party[0].genome.weaponName', message: 'No weapon here.' },
    ]);
    fixture.detectChanges();
    const told = (field: Element) =>
      page.querySelector(`#${field.getAttribute('aria-describedby')}`)!.textContent!.trim();
    for (const [field, message] of [
      [name(), 'Bad name.'],
      [level(), 'Bad level.'],
      [find('.hero-class'), 'Bad class.'],
      [find('#hero-role-tank'), 'Bad role.'],
    ] as const) {
      expect(told(field), message).toBe(message);
      expect(field.getAttribute('aria-invalid'), message).toBe('true');
    }
    expect(find('#hero-faults').textContent!.trim()).toBe('No weapon here.');

    fixture.componentRef.setInput('reported', []);
    fixture.detectChanges();
    expect(level().getAttribute('aria-invalid')).not.toBe('true');
    expect(level().getAttribute('aria-describedby')).toBeNull();
    expect(page.querySelector('.fault')).toBeNull();
  });
});
