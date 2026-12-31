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
import { MonsterListRow } from '../core/game-data/game-data.service';
import {
  CHALLENGE_RATINGS,
  DIFFICULTIES,
  Fight,
  FightSettings,
  MAX_MONSTERS,
  MODES,
  MonsterInfo,
  PERCENTS,
  SHAPES,
  Shape,
  crText,
} from '../core/party/party.model';
import { PartyService, listProblem } from '../core/party/party.service';
import { LoadError } from '../shared/browse/load-error';
import { SearchBox } from '../shared/browse/search-box';
import { Icon } from '../shared/icon/icon';
import { Skeleton } from '../shared/skeleton/skeleton';
import { focusAfterRender } from './focus-after-render';
import { keepAboveBar } from './keep-above-bar';
import { MonsterLine } from './monster-line';

export const SEARCH_DELAY_MS = 300;

// What each way of choosing the fight is, in one line under its name.
const WAY_LINES: Record<Fight['kind'], string> = {
  difficulty: 'A size from the book, for your party.',
  cr: 'As big as one monster of that rating.',
  monsters: `Name each one, up to ${MAX_MONSTERS}.`,
};

@Component({
  selector: 'app-fight-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, LoadError, MonsterLine, SearchBox, Skeleton],
  templateUrl: './fight-picker.html',
  styleUrl: './fight-picker.scss',
})
export class FightPicker {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly settings = model.required<FightSettings>();
  readonly errors = input<readonly string[]>([]);
  /** The monsters of the site's list by their slug; empty until it is there. */
  readonly monsters = input<ReadonlyMap<string, MonsterListRow>>(new Map());
  readonly details = model('');

  protected readonly ways = MODES.map((mode) => ({ ...mode, line: WAY_LINES[mode.value] }));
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

  protected add(monster: MonsterInfo, pressed: EventTarget | null): void {
    if (!monster.hasAttack || this.total() >= MAX_MONSTERS) return;
    const picks = this.settings().picks;
    this.set({
      picks: picks.some((pick) => pick.slug === monster.slug)
        ? picks.map((pick) =>
            pick.slug === monster.slug ? { ...pick, count: pick.count + 1 } : pick,
          )
        : [...picks, { slug: monster.slug, name: monster.name, cr: monster.cr, count: 1 }],
    });
    // The first pick can make the bar higher, over the button.
    keepAboveBar(pressed, this.injector);
  }

  protected reload(): void {
    this.search.reload();
    focusAfterRender(this.host, 'input[type="search"]', this.injector);
  }
}
