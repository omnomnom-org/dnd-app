import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Room, TURNS_DRAWN, drawFlows } from './flow-layout';
import { Band, Cast, Show } from './flow-words';

/** What a card's words take before they are measured, and where nothing is laid out. */
const CONTENT = 52;
let graphs = 0;

const same = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

/**
 * The picture of who did what to whom: the heroes on the left, the monsters on the right, and
 * bands between them as wide as their sums. The bands say nothing to who does not see them: the
 * words and the table beside it say all of it.
 */
@Component({
  selector: 'app-story-graph',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './story-graph.html',
  styleUrl: './story-graph.scss',
})
export class StoryGraph {
  readonly cast = input.required<Cast>();
  readonly bands = input.required<readonly Band[]>();
  readonly show = input.required<Show>();
  /** The card that was chosen. */
  readonly selected = input.required<string | null>();
  /** Whether something happened that no band shows. */
  readonly leftOut = input.required<boolean>();
  readonly chose = output<string>();

  protected readonly stripes = `flow-stripes-${++graphs}`;
  private readonly graph = viewChild.required<ElementRef<HTMLElement>>('graph');
  protected readonly room = signal<Room>(
    { width: 600, zoom: 1 },
    { equal: (a, b) => a.width === b.width && a.zoom === b.zoom },
  );
  /** How high the words of each card are. */
  private readonly heights = signal<readonly number[]>([], { equal: same });

  protected readonly drawing = computed(() => {
    const cards = this.cast().cards.map(({ id, hero }, i) => ({
      id,
      hero,
      content: this.heights()[i] ?? CONTENT,
    }));
    return drawFlows(cards, this.bands(), this.room(), this.show(), this.selected());
  });

  protected readonly turns = computed(() =>
    this.bands().some((band) => band.kind === 'turns' && band.value >= TURNS_DRAWN),
  );

  constructor() {
    // Not there where nothing is laid out; the picture then keeps the sizes it assumes.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => this.measure());
    inject(DestroyRef).onDestroy(() => observer.disconnect());
    afterRenderEffect(() => {
      // Other cards, other words to measure.
      this.cast();
      const graph = this.graph().nativeElement;
      observer.disconnect();
      for (const element of [graph, ...graph.querySelectorAll('.card__inner')]) {
        observer.observe(element);
      }
    });
  }

  private measure(): void {
    const graph = this.graph().nativeElement;
    // Nothing to measure while it is not shown.
    if (!graph.clientWidth) return;
    const zoom = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    this.room.set({ width: graph.clientWidth, zoom });
    const words = [...graph.querySelectorAll<HTMLElement>('.card__inner')];
    // The card's own padding and border come on top of its words.
    this.heights.set(words.map((inner) => inner.offsetHeight + 10 * zoom));
  }
}
