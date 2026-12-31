import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FIGHT, Hero, MonsterPick } from '../core/party/party.model';
import { EncounterSummary } from './encounter-summary';

describe('EncounterSummary', () => {
  let fixture: ComponentFixture<EncounterSummary>;
  let page: HTMLElement;
  let cleared: number;

  const settings = () => fixture.componentInstance.settings();
  const text = () => page.textContent!.replace(/\s+/g, ' ');
  const picked = (slug: string, name: string, count = 1): MonsterPick => ({
    slug,
    name,
    cr: 1,
    count,
  });
  const hero = (id: number, level: number): Hero => ({
    id,
    name: `Hero ${id}`,
    classSlug: 'fighter',
    role: 'tank',
    level,
  });
  const set = (name: string, value: unknown) => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };
  const pick = (...picks: MonsterPick[]) =>
    set('settings', { ...DEFAULT_FIGHT, mode: 'monsters', picks });
  const count = (name: string) =>
    page.querySelector<HTMLInputElement>(`input[aria-label="How many: ${name}"]`)!;
  const type = (name: string, value: string, event: 'input' | 'change') => {
    count(name).value = value;
    count(name).dispatchEvent(new Event(event));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EncounterSummary],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(EncounterSummary);
    fixture.componentRef.setInput('settings', DEFAULT_FIGHT);
    fixture.componentRef.setInput('heroes', [hero(1, 5)]);
    cleared = 0;
    fixture.componentInstance.cleared.subscribe(() => cleared++);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  it('says the choice in words, for this party', () => {
    expect(text()).toContain('Moderate, mixed group, for 1 character at level 5.');
    expect(text()).toContain('The simulator chooses the monsters when you play.');
    set('heroes', [hero(1, 7), hero(2, 3)]);
    set('settings', { ...DEFAULT_FIGHT, difficulty: 'high', percent: -25, shape: 'swarm' });
    expect(text()).toContain('High −25%, a swarm, for 2 characters at levels 3 to 7.');
    set('settings', { ...DEFAULT_FIGHT, percent: 50, shape: 'single' });
    expect(text()).toContain('Moderate +50%, one big monster,');
    set('settings', { ...DEFAULT_FIGHT, mode: 'cr', cr: 0.25, crShape: 'pack' });
    expect(text()).toContain('CR 1/4, a few alike,');
  });

  it('says that there is no party, and where to make one', () => {
    set('heroes', []);
    expect(text()).toContain('No party yet.');
    expect(text()).toContain('An encounter by difficulty is as big as the party can bear.');
    expect(text()).toContain('Moderate, mixed group.');
    expect(page.querySelector('a.go')!.getAttribute('href')).toBe('/encounter-simulator/party');

    set('settings', { ...DEFAULT_FIGHT, mode: 'cr' });
    expect(text()).toContain('No party yet.');
    expect(text()).not.toContain('as big as the party can bear');
    set('heroes', [hero(1, 5)]);
    expect(text()).not.toContain('No party yet.');
  });

  it('takes the same levels in another order for the same party', () => {
    const asked = { heroes: [hero(1, 3), hero(2, 7)], fight: DEFAULT_FIGHT };
    set('last', { asked, enemies: [{ count: 2, name: 'Ogre', cr: 2 }] });
    set('heroes', [hero(1, 7), hero(2, 3)]);
    expect(text()).toContain('Last time it was2 × Ogre (CR 2)');
    set('heroes', [hero(1, 7), hero(2, 7)]);
    expect(text()).not.toContain('Last time');
  });

  it('says so while nothing is picked', () => {
    pick();
    expect(text()).toContain('No monsters picked yet. Find one by name and add it.');
    expect(page.querySelector('.picks')).toBeNull();
    expect(page.querySelector('.sum')).toBeNull();
  });

  it('takes a count as it is typed, and keeps all of them to 30', () => {
    pick(picked('wolf', 'Wolf', 2), picked('ogre', 'Ogre', 3));
    expect(text()).toContain('5 monsters of at most 30');

    type('Wolf', '12', 'input');
    expect(settings().picks[0].count).toBe(12);
    // Not yet a number: the count stays as it was while the field is typed in.
    type('Wolf', '', 'input');
    expect(settings().picks[0].count).toBe(12);
    type('Wolf', '', 'change');
    expect(count('Wolf').value).toBe('12');

    type('Wolf', '99', 'change');
    expect(settings().picks[0].count).toBe(27);
    expect(count('Wolf').value).toBe('27');
    expect(text()).toContain('30 monsters of at most 30');
    pick(picked('wolf', 'Wolf'));
    expect(text()).toContain('1 monster of at most 30');
  });

  it('keeps the focus in the list when a picked monster is removed', async () => {
    pick(picked('wolf', 'Wolf'), picked('ogre', 'Ogre'), picked('troll', 'Troll'));
    const remove = async (name: string) => {
      page.querySelector(`[aria-label="Remove ${name}"]`)!.closest('button')!.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    await remove('Ogre');
    expect(document.activeElement!.getAttribute('aria-label')).toBe('How many: Troll');
    await remove('Troll');
    expect(document.activeElement!.getAttribute('aria-label')).toBe('How many: Wolf');
    expect(cleared).toBe(0);
    await remove('Wolf');
    expect(settings().picks).toEqual([]);
    // Nothing is left to focus here, so the page is told.
    expect(cleared).toBe(1);
  });
});
