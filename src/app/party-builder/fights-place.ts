// Holds the place of "Fights to look at" until it comes near the view, and loads it then.
// Written by hand: `@defer` would put its own machinery into what every page loads first.

import {
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  DestroyRef,
  ElementRef,
  ViewContainerRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Retelling } from '../core/party/party-retell';
import type { PartyResult } from '../core/party/party-result';
import { aroundPrint } from './fold';
import type { StoryFights } from './story-fights';
import type { Card } from './story-say';

/** What the panel is given; `height` is about what it will take. */
export interface FightsView {
  retelling: Retelling;
  ladder: readonly number[];
  runs: number;
  cards: readonly Card[];
  height: number;
}

@Component({
  selector: 'app-fights-place',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!shown()) {
      <p class="hint on-paper">
        These fights were not fetched before printing. Print again to have them.
      </p>
      @if (failed()) {
        <p role="status" class="hint">The fights could not be fetched just now.</p>
        <button type="button" class="btn" (click)="again()">Try again</button>
      }
    }
    <ng-template #panel />
  `,
  styleUrl: './fights-place.scss',
  host: {
    tabindex: '-1',
    '[style.min-height.px]': 'shown() ? null : view().height',
  },
})
export class FightsPlace {
  private readonly place = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyed = inject(DestroyRef);
  private readonly panel = viewChild.required('panel', { read: ViewContainerRef });

  readonly view = input.required<FightsView>();
  /** The simulator does not tell the fights of this result. */
  readonly gone = output<PartyResult>();

  protected readonly shown = signal<ComponentRef<StoryFights> | null>(null);
  protected readonly failed = signal(false);
  private asked = false;

  constructor() {
    aroundPrint(() => void this.load());
    afterNextRender(() => {
      // Where nothing can say what is in view, the panel is loaded at once.
      if (!('IntersectionObserver' in window)) {
        void this.load();
        return;
      }
      const seen = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          seen.disconnect();
          void this.load();
        },
        { rootMargin: '200px' },
      );
      seen.observe(this.place);
      this.destroyed.onDestroy(() => seen.disconnect());
    });
    effect(() => {
      const [shown, view] = [this.shown(), this.view()];
      if (shown) fill(shown, view);
    });
  }

  protected async load(): Promise<void> {
    if (this.asked) return;
    this.asked = true;
    this.failed.set(false);
    try {
      const { StoryFights } = await import('./story-fights');
      if (this.destroyed.destroyed) return;
      const shown = this.panel().createComponent(StoryFights);
      fill(shown, this.view());
      shown.instance.gone.subscribe((result) => this.gone.emit(result));
      this.shown.set(shown);
    } catch {
      // The part of the site that shows them did not arrive.
      this.asked = false;
      this.failed.set(true);
    }
  }

  protected again(): void {
    this.place.focus();
    void this.load();
  }
}

function fill(shown: ComponentRef<StoryFights>, view: FightsView): void {
  for (const name of ['retelling', 'ladder', 'runs', 'cards', 'height'] as const) {
    shown.setInput(name, view[name]);
  }
}
