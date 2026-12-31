import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import { SectionId, SpellList, countText, sectionsOf } from '../core/party/party-spells';
import { SpellListKey, SpellPicks } from '../core/party/party.model';
import { SearchBox } from '../shared/browse/search-box';

/** Rows of spells above which a search box helps. */
const LONG_LIST = 30;
/** How long a search has to stand before the number found is said. */
export const FOUND_DELAY_MS = 600;

export interface Tick {
  key: SpellListKey;
  slug: string;
  on: boolean;
}

@Component({
  selector: 'app-spell-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, SearchBox],
  templateUrl: './spell-picker.html',
  styleUrl: './spell-picker.scss',
})
export class SpellPicker {
  readonly list = input.required<SpellList>();
  /** What is played at this level: see `effectivePicks`. */
  readonly picks = input.required<SpellPicks>();
  readonly ticked = output<Tick>();

  protected readonly countText = countText;
  protected readonly query = signal('');
  /** The open sections, each with what was in sight when it was opened. */
  private readonly open = signal<ReadonlyMap<SectionId, ReadonlySet<string>>>(new Map());
  private readonly pinned = linkedSignal<SpellPicks, ReadonlySet<string>>({
    source: () => this.picks(),
    computation: (picks, previous) =>
      new Set([...(previous?.value ?? []), ...Object.values(picks).flat()]),
  });

  protected readonly long = computed(() => this.list().spells.length > LONG_LIST);

  protected readonly sections = computed(() =>
    sectionsOf(this.list(), this.picks(), {
      open: this.open(),
      pinned: this.pinned(),
      query: this.query(),
    }),
  );

  private readonly searched = toSignal(
    toObservable(this.query).pipe(debounceTime(FOUND_DELAY_MS)),
    { initialValue: '' },
  );

  /** For screen readers: how many the search found, once it stands. */
  protected readonly found = computed(() => {
    const query = this.searched().trim();
    if (!query || query !== this.query().trim()) return '';
    const rows = this.sections().flatMap((section) => section.groups.flatMap((g) => g.rows));
    const count = new Set(rows.map((row) => row.slug)).size;
    if (!count) return 'No spell of that name.';
    return `${count} ${count === 1 ? 'spell' : 'spells'} found.`;
  });

  protected isOpen(id: SectionId): boolean {
    return this.open().has(id);
  }

  protected toggle(id: SectionId): void {
    this.open.update((open) => {
      const next = new Map(open);
      if (!next.delete(id)) next.set(id, this.pinned());
      return next;
    });
  }
}
