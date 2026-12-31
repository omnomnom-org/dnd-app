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
import { SearchBox } from '../shared/browse/search-box';
import { FOUND_DELAY_MS } from './spell-picker';

/** Rows above which a search box helps. */
const LONG_LIST = 12;

export interface PickOption {
  value: string;
  name: string;
  /** What the simulator says of it when it is not played in full. */
  note: string;
  /** Not played yet: behind the button until it is asked for. */
  behind: boolean;
  /** What it asks for, in the list's words. */
  needs?: string;
  /** Why it cannot be chosen, in words. It stays in its place and can be read. */
  barred?: string;
}

export interface PickGroup {
  title: string;
  options: PickOption[];
}

/** A list to take one thing from: what is played first, the rest behind a button. */
@Component({
  selector: 'app-pick-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, SearchBox],
  templateUrl: './pick-list.html',
  styleUrl: './pick-list.scss',
})
export class PickList {
  /** Names the list for screen readers. */
  readonly label = input.required<string>();
  /** What one of them is called: its plural takes an "s". */
  readonly noun = input.required<string>();
  readonly groups = input.required<PickGroup[]>();
  /** What taking none of them is called, when that is a choice. */
  readonly none = input('');
  /** The value taken now, empty for none; `null` where each tap adds one more. */
  readonly chosen = input<string | null>('');
  readonly picked = output<string>();

  protected readonly query = signal('');
  protected readonly all = signal(false);
  /** What was taken when the list opened: it stays in sight. */
  private readonly pinned = linkedSignal<string | null, string | null>({
    source: () => this.chosen(),
    computation: (chosen, previous) => previous?.value || chosen,
  });

  protected readonly long = computed(
    () => this.groups().reduce((n, group) => n + group.options.length, 0) > LONG_LIST,
  );

  /** A search shows all it finds. */
  private readonly matched = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.groups().map(({ title, options }) => ({
      title,
      options: options.filter((option) => option.name.toLowerCase().includes(query)),
    }));
  });

  private readonly inSight = (option: PickOption) =>
    !option.behind || option.value === this.pinned() || !!this.query().trim();

  protected readonly shown = computed(() => this.only((option) => this.inSight(option)));
  protected readonly rest = computed(() => this.only((option) => !this.inSight(option)));
  protected readonly behind = computed(() =>
    this.rest().reduce((n, group) => n + group.options.length, 0),
  );

  private readonly searched = toSignal(
    toObservable(this.query).pipe(debounceTime(FOUND_DELAY_MS)),
    { initialValue: '' },
  );

  /** For screen readers: how many the search found, once it stands. */
  protected readonly found = computed(() => {
    const query = this.searched().trim();
    if (!query || query !== this.query().trim()) return '';
    const count = this.matched().reduce((n, group) => n + group.options.length, 0);
    if (!count) return `No ${this.noun()} of that name.`;
    return `${count} ${this.noun()}${count === 1 ? '' : 's'} found.`;
  });

  protected take({ value, barred }: PickOption): void {
    if (!barred) this.picked.emit(value);
  }

  private only(keep: (option: PickOption) => boolean): PickGroup[] {
    return this.matched()
      .map(({ title, options }) => ({ title, options: options.filter((o) => keep(o)) }))
      .filter((group) => group.options.length > 0);
  }
}
