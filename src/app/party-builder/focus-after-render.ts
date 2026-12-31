import { ElementRef, Injector, afterNextRender } from '@angular/core';

/**
 * Moves the focus once the page shows what a change brought. With `middle` the element
 * is also scrolled to the middle of what scrolls it.
 */
export function focusAfterRender(
  host: ElementRef<HTMLElement>,
  selector: string | readonly string[],
  injector: Injector,
  middle = false,
): void {
  const first = () => {
    for (const one of [selector].flat()) {
      const found = host.nativeElement.querySelector<HTMLElement>(one);
      if (found) return found;
    }
    return null;
  };
  const move = () => {
    const found = first();
    found?.focus();
    if (middle) found?.scrollIntoView?.({ block: 'center' });
  };
  afterNextRender(move, { injector });
}
