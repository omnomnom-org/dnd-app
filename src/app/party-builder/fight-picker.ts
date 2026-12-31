import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import {
  CHALLENGE_RATINGS,
  DIFFICULTIES,
  FightSettings,
  MAX_MONSTERS,
  MODES,
  MonsterInfo,
  MonsterPick,
  PERCENTS,
  SHAPES,
  Shape,
  clampWhole,
  crText,
  wholeIn,
} from '../core/party/party.model';
import { PartyService, listProblem } from '../core/party/party.service';
import { LoadError } from '../shared/browse/load-error';
import { SearchBox } from '../shared/browse/search-box';
import { Icon } from '../shared/icon/icon';
import { Skeleton } from '../shared/skeleton/skeleton';
import { focusAfterRender } from './focus-after-render';

export const SEARCH_DELAY_MS = 300;

@Component({
  selector: 'app-fight-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, LoadError, SearchBox, Skeleton],
  templateUrl: './fight-picker.html',
  styleUrl: './fight-picker.scss',
})
export class FightPicker {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly settings = model.required<FightSettings>();
  readonly errors = input<readonly string[]>([]);

  protected readonly modes = MODES;
  protected readonly ratings = CHALLENGE_RATINGS;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly percents = PERCENTS;
  protected readonly shapes = SHAPES;
  protected readonly maxMonsters = MAX_MONSTERS;
  protected readonly crText = crText;

  protected readonly query = signal('');
  private readonly delayed = toSignal(
    toObservable(this.query).pipe(debounceTime(SEARCH_DELAY_MS)),
    { initialValue: '' },
  );
  protected readonly search = inject(PartyService).monsters(this.delayed);
  protected readonly failure = computed(() => listProblem(this.search.error()));
  protected readonly searching = computed(() => this.query().trim().length >= 2);
  protected readonly found = computed(() =>
    this.search.hasValue() ? (this.search.value().items ?? []) : [],
  );
  protected readonly more = computed(
    () => this.search.hasValue() && !!this.search.value().nextCursor,
  );
  // True from the first letter until the answer is there, the pause included.
  protected readonly waiting = computed(
    () => this.search.isLoading() || this.delayed() !== this.query(),
  );
  protected readonly total = computed(() =>
    this.settings().picks.reduce((sum, pick) => sum + pick.count, 0),
  );
  /** The kind of group of the way that is open. */
  protected readonly group = computed(() => {
    const { mode, shape, crShape } = this.settings();
    return mode === 'cr' ? crShape : shape;
  });

  protected set(change: Partial<FightSettings>): void {
    this.settings.update((settings) => ({ ...settings, ...change }));
  }

  protected setGroup(shape: Shape): void {
    this.set(this.settings().mode === 'cr' ? { crShape: shape } : { shape });
  }

  protected add(monster: MonsterInfo): void {
    if (!monster.hasAttack || this.total() >= MAX_MONSTERS) return;
    const picks = this.settings().picks;
    this.set({
      picks: picks.some((pick) => pick.slug === monster.slug)
        ? picks.map((pick) =>
            pick.slug === monster.slug ? { ...pick, count: pick.count + 1 } : pick,
          )
        : [...picks, { slug: monster.slug, name: monster.name, cr: monster.cr, count: 1 }],
    });
  }

  protected remove(slug: string): void {
    const index = this.settings().picks.findIndex((pick) => pick.slug === slug);
    const picks = this.settings().picks.filter((pick) => pick.slug !== slug);
    this.set({ picks });
    const next = picks[Math.min(index, picks.length - 1)];
    this.focus(next ? `[data-pick="${next.slug}"] input` : 'input[type="search"]');
  }

  protected reload(): void {
    this.search.reload();
    this.focus('input[type="search"]');
  }

  private focus(selector: string): void {
    focusAfterRender(this.host, selector, this.injector);
  }

  protected typeCount(pick: MonsterPick, raw: string): void {
    const count = wholeIn(raw, 1, this.room(pick));
    if (count !== null) this.setCount(pick.slug, count);
  }

  protected leaveCount(pick: MonsterPick, field: HTMLInputElement): void {
    const count = clampWhole(field.value, 1, this.room(pick), pick.count);
    field.value = String(count);
    this.setCount(pick.slug, count);
  }

  private room(pick: MonsterPick): number {
    return Math.max(1, MAX_MONSTERS - this.total() + pick.count);
  }

  private setCount(slug: string, count: number): void {
    this.set({
      picks: this.settings().picks.map((pick) => (pick.slug === slug ? { ...pick, count } : pick)),
    });
  }
}
