import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { XpBar } from './xp-bar';

describe('XpBar', () => {
  let fixture: ComponentFixture<XpBar>;
  let page: HTMLElement;

  const budget = { low: 2000, moderate: 3000, high: 4000 };
  const keys = 'For this party: Low up to 2,000 Moderate up to 3,000 High up to 4,000';
  const clean = (element: Element | null) =>
    element?.textContent!.replace(/\s+/g, ' ').trim() ?? '';
  const show = (xp: number | null, of: typeof budget | null = budget) => {
    fixture.componentRef.setInput('xp', xp);
    fixture.componentRef.setInput('budget', of);
    fixture.detectChanges();
  };
  const total = () => clean(page.querySelector('.total'));
  const mark = () => page.querySelector<HTMLElement>('.mark')?.style.left;
  const widths = () =>
    [...page.querySelectorAll<HTMLElement>('.meter span')].map((s) => parseFloat(s.style.width));

  beforeEach(() => {
    fixture = TestBed.createComponent(XpBar);
    page = fixture.nativeElement;
  });

  it.each([
    [0, 'far below Low'],
    [1000, 'far below Low'],
    [1001, 'within Low'],
    [2000, 'within Low'],
    [2001, 'within Moderate'],
    [3000, 'within Moderate'],
    [4000, 'within High'],
    [4001, 'above High'],
  ])('says %i XP to be %s', (xp, word) => {
    show(xp);
    expect(total()).toBe(`${xp.toLocaleString('en-US')} XP, ${word}.`);
    expect(clean(page.querySelector('.keys'))).toBe(keys);
  });

  it('draws the three stretches with room beyond High, and the mark where the XP are', () => {
    show(1200);
    // The whole bar is 120% of High.
    expect(widths()).toEqual([
      expect.closeTo(41.67, 1),
      expect.closeTo(20.83, 1),
      expect.closeTo(20.83, 1),
    ]);
    expect(mark()).toBe('25%');
    expect(page.querySelector('.meterbox')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps the mark on the bar for XP far above High, and at its start for none', () => {
    show(12000);
    expect(parseFloat(mark()!)).toBeCloseTo(95.24, 1);
    show(0);
    expect(mark()).toBe('0%');
  });

  it('says the XP alone where the budget is not known', () => {
    show(1800, null);
    expect(total()).toBe('1,800 XP.');
    expect(page.querySelector('.meter')).toBeNull();
    expect(page.querySelector('.keys')).toBeNull();
  });

  it('says the budget alone where the XP are not known', () => {
    show(null);
    expect(page.querySelector('.total')).toBeNull();
    expect(page.querySelector('.meter')).toBeNull();
    expect(clean(page.querySelector('.keys'))).toBe(keys);
  });
});
