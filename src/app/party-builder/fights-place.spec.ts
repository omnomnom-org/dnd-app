import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { FightsPlace, FightsView } from './fights-place';

// The part of the site that shows the fights does not arrive.
const arrival = vi.hoisted(() => ({ tries: 0 }));
vi.mock('./story-fights', () => {
  arrival.tries += 1;
  throw new Error('gone');
});

describe('the place of "Fights to look at", where its code does not arrive', () => {
  it('says so, and tries again when told to', async () => {
    const fixture = TestBed.createComponent(FightsPlace);
    fixture.componentRef.setInput('view', { height: 500 } as FightsView);
    const page: HTMLElement = fixture.nativeElement;
    const said = () => page.querySelector('[role="status"]')?.textContent;
    const failed = () =>
      vi.waitFor(() => {
        fixture.detectChanges();
        expect(said()).toBe('The fights could not be fetched just now.');
      });

    await failed();
    expect(page.style.minHeight).toBe('500px');
    const before = arrival.tries;

    page.querySelector('button')!.click();
    fixture.detectChanges();
    expect(said()).toBeUndefined();
    expect(document.activeElement).toBe(page);
    await failed();
    expect(arrival.tries).toBeGreaterThan(before);
  });
});
