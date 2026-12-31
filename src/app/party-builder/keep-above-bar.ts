import { Injector, afterNextRender } from '@angular/core';

// Room for the outline of what has the focus.
const GAP = 8;

/**
 * Scrolls what was pressed clear of the bar once the page shows what the press brought: the
 * bar may have grown over it, or something new above it may have pushed it down. Measured
 * from the bar itself, which with very large text is higher than the page's scroll padding.
 */
export function keepAboveBar(pressed: EventTarget | null, injector: Injector): void {
  afterNextRender(() => clearBar(pressed as Element), { injector });
}

function clearBar(element: Element): void {
  const bar = document.querySelector('app-party-bar');
  if (!bar) return;
  const under = element.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
  if (under > 0) window.scrollBy(0, under + GAP);
}

/**
 * Call before a press changes the page above what was pressed. Once the page shows the
 * change, what was pressed stands where it stood, so that the next tap on the same spot
 * hits it again: the page scrolls, and where it cannot, room is kept above or below the
 * group of buttons for as long as that group is there. It stays clear of the bar, too.
 */
export function holdInPlace(pressed: EventTarget | null, injector: Injector): void {
  const element = pressed as HTMLElement;
  const stood = element.getBoundingClientRect().top;
  const moved = () => element.getBoundingClientRect().top - stood;
  afterNextRender(
    () => {
      const room = element.parentElement!.style;
      // Room from an earlier press gives way to what is new on the page.
      room.paddingBottom = '';
      let above = parseFloat(room.paddingTop) || 0;
      above = Math.max(0, above - Math.max(0, moved()));
      room.paddingTop = `${above}px`;
      const by = moved();
      if (by) window.scrollBy(0, by);
      // The page did not scroll that far.
      const rest = moved();
      if (rest < 0) room.paddingTop = `${above - rest}px`;
      else if (rest > 0) {
        room.paddingBottom = `${rest}px`;
        window.scrollBy(0, rest);
      }
      clearBar(element);
    },
    { injector },
  );
}
