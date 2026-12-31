import { Injector, afterNextRender } from '@angular/core';

// Room for the outline of what has the focus.
const GAP = 8;

/**
 * Scrolls what was pressed clear of the bar once the page shows what the press brought: the
 * bar may have grown over it, or something new above it may have pushed it down. Measured
 * from the bar itself, which with very large text is higher than the page's scroll padding.
 */
export function keepAboveBar(pressed: EventTarget | null, injector: Injector): void {
  afterNextRender(
    () => {
      const bar = document.querySelector('app-party-bar');
      if (!bar) return;
      const under =
        (pressed as Element).getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
      if (under > 0) window.scrollBy(0, under + GAP);
    },
    { injector },
  );
}
