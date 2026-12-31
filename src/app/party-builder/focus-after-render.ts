import { ElementRef, Injector, afterNextRender } from '@angular/core';

/** Moves the focus once the page shows what a change brought. */
export function focusAfterRender(
  host: ElementRef<HTMLElement>,
  selector: string,
  injector: Injector,
): void {
  afterNextRender(() => host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
    injector,
  });
}
