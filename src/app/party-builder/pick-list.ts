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
import { hasWords } from '../core/party/party-spells';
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
  /** How far the simulator plays it, in a few words, when it is not played in full. */
  mark?: string;
  /** Searched beside the name, where the list searches texts. */
  text?: string;
  /** The forms it comes in: taking it opens them, and one of those is taken. */
  kinds?: PickOption[];
}

export interface PickGroup {
  title: string;
  options: PickOption[];
  /**
   * The group is shut until its button is taken, and not rendered before. What
   * the button says of its entries: "do nothing in a fight".
   */
  fold?: string;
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
  /** What one of them is called where the number found is said, when that differs. */
  readonly countedAs = input('');
  readonly groups = input.required<PickGroup[]>();
  /** What taking none of them is called, when that is a choice. */
  readonly none = input('');
  /** The value taken now, empty for none; `null` where each tap adds one more. */
  readonly chosen = input<string | null>('');
  /** The search looks in the texts of the options too. */
  readonly inText = input(false);
  readonly picked = output<string>();

  protected readonly query = signal('');
  protected readonly all = signal(false);
  /** The titles of the folded groups that are open. */
  private readonly unfolded = signal<ReadonlySet<string>>(new Set());
  /** The option whose kinds are open. */
  protected readonly expanded = signal('');

  protected readonly find = computed(() => {
    const noun = this.noun();
    return this.inText()
      ? {
          label: `Search the ${noun}s by name or text`,
          placeholder: 'Search by name or text…',
          nothing: `No ${noun} with those words.`,
        }
      : {
          label: `Find a ${noun} by name`,
          placeholder: 'Search by name…',
          nothing: `No ${noun} of that name.`,
        };
  });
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
    return this.groups().map((group) => ({
      ...group,
      options: group.options.filter((option) => this.matches(option, query)),
    }));
  });

  private readonly inSight = (option: PickOption) =>
    !option.behind || option.value === this.pinned() || !!this.query().trim();

  private readonly inOrder = computed(() => this.only((option) => this.inSight(option)));
  /** A search opens what is folded: it shows all it finds. */
  protected readonly shown = computed(() =>
    this.inOrder().filter((group) => !group.fold || this.query().trim()),
  );
  protected readonly folded = computed(() => {
    if (this.query().trim()) return [];
    return this.inOrder()
      .filter((group) => group.fold)
      .map((group) => ({ ...group, open: this.unfolded().has(group.title) }));
  });
  protected readonly rest = computed(() => this.only((option) => !this.inSight(option)));
  protected readonly behind = computed(() =>
    this.rest().reduce((n, group) => n + group.options.length, 0),
  );

  private readonly searched = toSignal(
    toObservable(this.query).pipe(debounceTime(FOUND_DELAY_MS)),
    { initialValue: '' },
  );

  /** How many the search found, once it stands. */
  protected readonly found = computed(() => {
    const query = this.searched().trim();
    if (!query || query !== this.query().trim()) return '';
    const count = this.matched().reduce((n, group) => n + group.options.length, 0);
    if (!count) return this.find().nothing;
    const noun = this.countedAs() || this.noun();
    return `${count} ${noun}${count === 1 ? '' : 's'} found.`;
  });

  protected take({ value, barred, kinds }: PickOption): void {
    if (kinds) this.expanded.update((open) => (open === value ? '' : value));
    else if (!barred) this.picked.emit(value);
  }

  protected unfold(title: string): void {
    this.unfolded.update((open) => {
      const next = new Set(open);
      if (!next.delete(title)) next.add(title);
      return next;
    });
  }

  private matches(option: PickOption, query: string): boolean {
    const text = this.inText() ? `${option.name} ${option.text ?? ''}` : option.name;
    return hasWords(text, query);
  }

  private only(keep: (option: PickOption) => boolean): PickGroup[] {
    return this.matched()
      .map((group) => ({ ...group, options: group.options.filter((o) => keep(o)) }))
      .filter((group) => group.options.length > 0);
  }
}
