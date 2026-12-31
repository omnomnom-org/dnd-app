import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FIGHT } from '../core/party/party.model';
import { FightPicker, SEARCH_DELAY_MS } from './fight-picker';

describe('FightPicker', () => {
  let fixture: ComponentFixture<FightPicker>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const settings = () => fixture.componentInstance.settings();
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  };
  const search = async (query: string) => {
    const box = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    box.value = query;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS);
    fixture.detectChanges();
  };
  const list = async (items: object[], nextCursor: string | null = null) => {
    const request = http.expectOne((r) => r.url === '/api/party/monsters');
    expect(request.request.params.get('limit')).toBe('20');
    request.flush({ items, nextCursor });
    await settle();
  };
  const monsters = [
    { slug: 'wolf', name: 'Wolf', cr: 0.25, hasAttack: true },
    { slug: 'shrieker-fungus', name: 'Shrieker Fungus', cr: 0, hasAttack: false },
  ];

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [FightPicker],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(FightPicker);
    fixture.componentRef.setInput('settings', { ...DEFAULT_FIGHT, mode: 'monsters' });
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    vi.useRealTimers();
  });

  it('searches only from the second letter on', async () => {
    await search('w');
    http.expectNone(() => true);
    await search('wo');
    await list(monsters);
    expect(page.textContent).toContain('Wolf');
  });

  it('adds a monster, counts it up and keeps to 30', async () => {
    await search('wo');
    await list(monsters, 'more');
    const [wolf, shrieker] = page.querySelectorAll<HTMLButtonElement>('.rows .btn');
    expect(shrieker.disabled).toBe(true);
    expect(page.textContent).toContain('No attack the simulator can play.');
    expect(page.textContent).toContain('More monsters match.');

    wolf.click();
    wolf.click();
    fixture.detectChanges();
    expect(settings().picks).toEqual([{ slug: 'wolf', name: 'Wolf', cr: 0.25, count: 2 }]);

    const count = page.querySelector<HTMLInputElement>('input[aria-label="How many: Wolf"]')!;
    count.value = '99';
    count.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(settings().picks[0].count).toBe(30);
    expect(page.textContent).toContain('In this fight: 30 of 30');
    expect(wolf.disabled).toBe(true);

    page.querySelector<HTMLButtonElement>('.btn--icon')!.click();
    expect(settings().picks).toEqual([]);
  });

  it('says so when the list does not load, and offers to try again', async () => {
    await search('wo');
    http
      .expectOne((r) => r.url === '/api/party/monsters')
      .flush({}, { status: 502, statusText: 'No' });
    await settle();
    expect(page.textContent).toContain('The monster list did not load');

    page.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await settle();
    await list(monsters);
    expect(page.textContent).toContain('Wolf');
    expect(document.activeElement).toBe(page.querySelector('input[type="search"]'));
  });

  it('keeps the focus in the list when a picked monster is removed', async () => {
    const pick = (slug: string, name: string) => ({ slug, name, cr: 1, count: 1 });
    fixture.componentRef.setInput('settings', {
      ...DEFAULT_FIGHT,
      mode: 'monsters',
      picks: [pick('wolf', 'Wolf'), pick('ogre', 'Ogre'), pick('troll', 'Troll')],
    });
    fixture.detectChanges();
    const remove = async (name: string) => {
      page.querySelector(`[aria-label="Remove ${name}"]`)!.closest('button')!.click();
      await settle();
    };

    await remove('Ogre');
    expect(document.activeElement!.getAttribute('aria-label')).toBe('How many: Troll');
    await remove('Troll');
    expect(document.activeElement!.getAttribute('aria-label')).toBe('How many: Wolf');
    await remove('Wolf');
    expect(document.activeElement).toBe(page.querySelector('input[type="search"]'));
  });

  it('writes the difficulty, percentage and kind of group into the settings', () => {
    fixture.componentRef.setInput('settings', DEFAULT_FIGHT);
    fixture.detectChanges();
    page.querySelector<HTMLInputElement>('input[name="difficulty"][value="high"]')!.click();
    page.querySelector<HTMLInputElement>('input[name="shape"][value="swarm"]')!.click();
    expect(page.textContent).toContain('Harder or easier than that');
    const percent = page.querySelector('select')!;
    expect(percent.selectedOptions[0].text).toBe('As the book says');
    percent.value = '-25';
    percent.dispatchEvent(new Event('change'));
    expect(settings()).toMatchObject({ difficulty: 'high', shape: 'swarm', percent: -25 });
  });
});
