import { ElementRef, Injector, afterNextRender } from '@angular/core';

/** Moves the focus once the page shows what a change brought. */
export function focusAfterRender(
  host: ElementRef<HTMLElement>,
  selector: string | readonly string[],
  injector: Injector,
): void {
  const first = () => {
    for (const one of [selector].flat()) {
      const found = host.nativeElement.querySelector<HTMLElement>(one);
      if (found) return found;
    }
    return null;
  };
  afterNextRender(() => first()?.focus(), { injector });
}
