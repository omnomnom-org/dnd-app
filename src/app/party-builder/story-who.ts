import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Flows } from '../core/party/party-story';
import { COLUMNS, Show, bandsOf, cardStory, leftOut, overview, tableRows } from './flow-words';
import { Cast } from './story-say';
import { StoryGraph } from './story-graph';
import { Told } from './story-words';

const SHOWS: readonly { value: Show; text: string }[] = [
  { value: 'all', text: 'Everything' },
  { value: 'party', text: 'What the party did' },
  { value: 'monsters', text: 'What the monsters did' },
];
let parts = 0;

/** Who did what to whom: the picture, the words about the card chosen in it, and the table. */
@Component({
  selector: 'app-story-who',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryGraph],
  templateUrl: './story-who.html',
  styleUrl: './story-who.scss',
})
export class StoryWho {
  readonly cast = input.required<Cast>();
  readonly told = input.required<Told>();
  readonly flows = input.required<Flows>();

  protected readonly options = SHOWS;
  protected readonly columns = COLUMNS;
  /** The name of this part's radios. */
  protected readonly group = `story-show-${++parts}`;
  protected readonly show = signal<Show>('all');
  /** The card that was chosen; none again once there are other cards. */
  protected readonly selected = linkedSignal<Cast, string | null>({
    source: this.cast,
    computation: () => null,
  });

  protected readonly bands = computed(() => bandsOf(this.cast(), this.flows().links));
  protected readonly leftOut = computed(() => leftOut(this.cast(), this.flows().links));
  protected readonly widest = computed(() =>
    overview(this.cast(), this.flows().links, this.show()),
  );
  protected readonly story = computed(() => {
    const card = this.cast().cards.find((each) => each.id === this.selected());
    if (!card) return null;
    return { hero: card.hero, ...cardStory(this.cast(), card, this.told(), this.flows()) };
  });
  protected readonly rows = computed(() => tableRows(this.cast(), this.flows().links));

  /** A second press of the chosen card lets it go. */
  protected choose(id: string): void {
    this.selected.update((selected) => (selected === id ? null : id));
  }
}
