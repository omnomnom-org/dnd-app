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
import { SectionId, SpellList, countText, sectionsOf } from '../core/party/party-spells';
import { SpellListKey, SpellPicks } from '../core/party/party.model';
import { SearchBox } from '../shared/browse/search-box';

/** Rows of spells above which a search box helps. */
const LONG_LIST = 30;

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
  private readonly open = signal<ReadonlySet<SectionId>>(new Set());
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

  protected isOpen(id: SectionId): boolean {
    return this.open().has(id);
  }

  protected toggle(id: SectionId): void {
    this.open.update((open) => {
      const next = new Set(open);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
}
