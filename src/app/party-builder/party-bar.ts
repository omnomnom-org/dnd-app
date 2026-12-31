import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../shared/icon/icon';

/** The bar at the foot of the page: the last change, its undo and the one "Play". */
@Component({
  selector: 'app-party-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink],
  templateUrl: './party-bar.html',
  styleUrl: './party-bar.scss',
})
export class PartyBar {
  readonly text = input.required<string>();
  /** Where the result that the text speaks of can be read. */
  readonly results = input<string | null>(null);
  readonly canUndo = input(false);
  readonly label = input('Play');
  readonly playing = input(false);
  /** "Cancel" takes the place of "Play": the fight is running where it cannot be seen. */
  readonly stoppable = input(false);
  readonly undone = output();
  readonly playAsked = output();
  readonly cancelled = output();

  /**
   * Writes how high the bar is to `--bar` on the root for as long as it is there: with large
   * text it is higher than any fixed room for it, and the page scrolls by this.
   */
  constructor() {
    // Not there where nothing is laid out; the styles then keep the room they name.
    if (typeof ResizeObserver === 'undefined') return;
    const bar = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--bar', `${bar.offsetHeight}px`),
    );
    observer.observe(bar, { box: 'border-box' });
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      root.style.removeProperty('--bar');
    });
  }
}
