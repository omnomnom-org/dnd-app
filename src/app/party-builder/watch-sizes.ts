import { DestroyRef, afterRenderEffect, inject } from '@angular/core';

/** How much larger than usual the page's text is. */
export const textZoom = () =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

/**
 * Calls `measure` when the size of one of the elements changes. `targets` is read again whenever
 * what it reads changes. Call it where the component is made.
 */
export function watchSizes(targets: () => Iterable<Element>, measure: () => void): void {
  // Not there where nothing is laid out; the picture then keeps the sizes it assumes.
  if (typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(measure);
  inject(DestroyRef).onDestroy(() => observer.disconnect());
  afterRenderEffect(() => {
    const elements = targets();
    observer.disconnect();
    for (const element of elements) observer.observe(element);
  });
}
