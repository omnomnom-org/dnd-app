import { ViewportScroller } from '@angular/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepBelowPlaces } from './below-places';

describe('where a sub-page starts after a move', () => {
  afterEach(() => document.body.replaceChildren());

  /** A shell whose places and sub-page stand where the browser would say. */
  const move = (places: string, was: number, scrolled: number, subTop: number) => {
    const host = document.createElement('div');
    host.innerHTML = `<app-sim-places style="${places}"></app-sim-places><div class="sub"></div>`;
    document.body.append(host);
    const rect = (top: number, height: number) => () => ({ top, height }) as DOMRect;
    host.querySelector('app-sim-places')!.getBoundingClientRect = rect(64, 70);
    host.querySelector('.sub')!.getBoundingClientRect = rect(subTop - scrolled, 500);
    const scrollToPosition = vi.fn();
    const viewport = { getScrollPosition: () => [0, scrolled], scrollToPosition };
    keepBelowPlaces(host, viewport as unknown as ViewportScroller, was);
    if (!scrollToPosition.mock.calls.length) return [0, scrolled];
    expect(scrollToPosition.mock.calls[0][1]).toEqual({ behavior: 'instant' });
    return scrollToPosition.mock.calls[0][0];
  };

  const sticky = 'position: sticky; top: 64px';

  // The sub-page starts 320 px down; places that stick cover 64 + 70 of the window.
  it.each([
    ['right below places that stick, when one had scrolled past them', sticky, 900, 186],
    ['where one was, when one had not scrolled so far', sticky, 100, 100],
    ['at its own top, when the places scroll away', 'position: static', 900, 320],
    ['at the top, when one was there', sticky, 0, 0],
  ])('is %s', (_, places, was, to) => {
    // The router has scrolled to the top by then, or not yet.
    for (const scrolled of [0, was]) {
      expect(move(places, was, scrolled, 320)).toEqual([0, to]);
      document.body.replaceChildren();
    }
  });

  it('is never above the page', () => {
    expect(move(sticky, 900, 0, 100)).toEqual([0, 0]);
  });
});
