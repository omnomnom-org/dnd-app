// Where a sub-page starts when one moves to it from another one.

import { ViewportScroller } from '@angular/common';

/**
 * Had the visitor scrolled past the three places, the new sub-page starts right below
 * them; else the page stays where it was.
 */
export function keepBelowPlaces(host: HTMLElement, viewport: ViewportScroller, was: number): void {
  const places = host.querySelector('app-sim-places')!;
  const { position, top } = getComputedStyle(places);
  // Places that stick keep their strip of the window; others have left it.
  const covered =
    position === 'sticky' ? (parseFloat(top) || 0) + places.getBoundingClientRect().height : 0;
  const start = host.querySelector('.sub')!.getBoundingClientRect().top;
  const now = viewport.getScrollPosition()[1];
  const to = Math.max(0, Math.min(was, start + now - covered));
  if (to !== now) viewport.scrollToPosition([0, to], { behavior: 'instant' });
}
