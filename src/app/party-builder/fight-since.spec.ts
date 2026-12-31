import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { PartyResult, readAnswer } from '../core/party/party-result';
import { FightSince } from './fight-since';
import { Between } from './old-result';

const result = (wins: number, runs = 500): PartyResult =>
  readAnswer({
    runs,
    winRate: { point: wins / runs },
    members: [{ side: 'party', avgDamageDealt: 10, hero: {} }],
  })!;

describe('FightSince', () => {
  let fixture: ComponentFixture<FightSince>;
  let page: HTMLElement;

  const clean = (element: Element | null) =>
    element?.textContent!.replace(/\s+/g, ' ').trim() ?? '';
  const show = (now: PartyResult, before: PartyResult | null, between: Between | null = null) => {
    fixture.componentRef.setInput('now', now);
    fixture.componentRef.setInput('before', before);
    fixture.componentRef.setInput('between', between);
    fixture.detectChanges();
  };
  const heading = () => clean(page.querySelector('h3'));
  const sum = () => clean(page.querySelector('.since__sum'));
  const overlap = 'The two ranges overlap, so this may be chance.';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FightSince],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(FightSince);
    page = fixture.nativeElement;
  });

  it.each([
    ['better', 315, 205, '22 points better: 41% then, 63% now.'],
    ['worse', 205, 315, '22 points worse: 63% then, 41% now.'],
  ])('says how much %s it went, and nothing of chance', (_, now, before, sentence) => {
    show(result(now), result(before));
    expect(heading()).toBe('Since the fight before');
    expect(sum()).toBe(sentence);
  });

  it('puts a difference down to chance where the two ranges overlap', () => {
    show(result(255), result(250));
    expect(sum()).toBe(`1 point better: 50% then, 51% now. ${overlap}`);
  });

  // Of 500 fights, 250 won are 46 to 54 per cent and 292 won are 54 to 63.
  it.each([
    ['upwards', 292, 250],
    ['downwards', 250, 292],
  ])('takes two ranges that only touch for overlapping, %s', (_, now, before) => {
    show(result(now), result(before));
    expect(sum()).toContain(overlap);
  });

  it('says that it went the same, with nothing to put down to chance', () => {
    show(result(250), result(250));
    expect(sum()).toBe('The same: 50% then, 50% now.');
  });

  it('does not call two shares the same that it says differently', () => {
    show(result(3), result(2));
    expect(sum()).toBe('About the same: less than 1% then, 1% now.');
  });

  it('counts the points between the two percentages that it shows', () => {
    show(result(500), result(498));
    expect(sum()).toContain('more than 99% then, 100% now.');
    expect(sum()).toMatch(/^1 point better/);
  });

  it('lists what was changed in between', () => {
    show(result(315), result(205), { changes: ['Wren: Level 6.', 'Ash is added.'], otherwise: '' });
    expect([...page.querySelectorAll('.since__changes li')].map(clean)).toEqual([
      'Wren: Level 6.',
      'Ash is added.',
    ]);
  });

  it('says the one sentence where there is no list', () => {
    show(result(315), result(205), { changes: [], otherwise: 'You changed nothing in between.' });
    expect(clean(page.querySelector('.since__otherwise'))).toBe('You changed nothing in between.');
    expect(page.querySelector('.since__changes')).toBeNull();
  });

  it('asks what now after the first fight', () => {
    show(result(315), null);
    expect(heading()).toBe('What now?');
    expect(sum()).toBe('');
    expect(clean(page)).toContain(
      'Change one thing, play again, and the two results stand side by side here.',
    );
  });

  it('leads to the party and to the encounter', () => {
    show(result(315), null);
    expect([...page.querySelectorAll('a')].map((a) => [clean(a), a.getAttribute('href')])).toEqual([
      ['Change the party', '/encounter-simulator/party'],
      ['Change the encounter', '/encounter-simulator/encounter'],
    ]);
  });
});
