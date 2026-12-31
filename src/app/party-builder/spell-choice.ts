import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  Unfit,
  castsSpells,
  changePick,
  effectivePicks,
  overLimits,
  unfitting,
  withoutPick,
} from '../core/party/party-spells';
import { Hero } from '../core/party/party.model';
import { SpellLists } from '../core/party/spell-lists';
import { LoadError } from '../shared/browse/load-error';
import { Skeleton } from '../shared/skeleton/skeleton';
import { focusAfterRender } from './focus-after-render';
import { SpellPicker, Tick } from './spell-picker';

/** How long a level has to stand before its list is asked for: "1" may become "12". */
export const LEVEL_DELAY_MS = 800;

/** The spells of one character, in its card. */
@Component({
  selector: 'app-spell-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadError, Skeleton, SpellPicker],
  templateUrl: './spell-choice.html',
  styleUrl: './spell-choice.scss',
})
export class SpellChoice {
  private readonly lists = inject(SpellLists);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hero = input.required<Hero>();
  readonly changed = output<Partial<Hero>>();

  private readonly classSlug = computed(() => this.hero().classSlug);
  private readonly level = computed(() => this.hero().level);
  private readonly settled = signal<number | null>(null);

  protected readonly casts = computed(() => castsSpells(this.classSlug()));
  /** Closed again by another class. */
  protected readonly open = linkedSignal({ source: this.classSlug, computation: () => false });

  /** Set once another class has taken picks away, and until new ones are made. */
  protected readonly forgot = linkedSignal<Hero, boolean>({
    source: () => this.hero(),
    computation: (hero, previous) => {
      if (!previous || hero.spells) return false;
      const { classSlug, spells } = previous.source;
      return previous.value || (classSlug !== hero.classSlug && !!spells);
    },
  });

  // Nothing is asked before somebody opens the choice or has picked.
  protected readonly wanted = computed(() => this.casts() && (this.open() || !!this.hero().spells));
  private readonly listLevel = computed(() => this.settled() ?? this.level());
  protected readonly state = computed(() => this.lists.state(this.classSlug(), this.listLevel()));
  protected readonly list = computed(() => this.lists.list(this.classSlug(), this.listLevel()));
  protected readonly failure = computed(() => {
    const state = this.state();
    return state?.status === 'failed' ? state.message : '';
  });

  protected readonly picks = computed(() => {
    const list = this.list();
    return list ? effectivePicks(list, this.hero().spells) : null;
  });

  protected readonly unfit = computed(() => {
    const list = this.list();
    const picks = this.hero().spells;
    return list && picks ? unfitting(list, picks, this.lists.spell) : [];
  });

  // While the choice is open, the counts say it.
  protected readonly over = computed(() => {
    const list = this.list();
    const picks = this.picks();
    return list && picks && this.hero().spells && !this.open() ? overLimits(list, picks) : [];
  });

  /** For screen readers: the wait for the list, and its arrival. */
  protected readonly news = computed(() => {
    if (!this.wanted() || this.state()?.status === 'failed') return '';
    const list = this.list();
    if (!list) return 'Looking for spells.';
    return this.open() ? `${list.spells.length} spells to choose from.` : '';
  });

  constructor() {
    effect((onCleanup) => {
      const level = this.level();
      if (untracked(this.settled) === null) {
        this.settled.set(level);
        return;
      }
      const timer = setTimeout(() => this.settled.set(level), LEVEL_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      if (this.wanted()) this.lists.want(this.classSlug(), this.listLevel());
    });
  }

  protected toggle(): void {
    // Whoever taps the button is done with the level.
    this.settled.set(this.level());
    this.open.update((open) => !open);
  }

  protected tick({ key, slug, on }: Tick): void {
    const picks = changePick(this.list()!, this.hero().spells, key, slug, on);
    this.changed.emit({ spells: picks });
  }

  protected remove({ key, slug }: Unfit): void {
    this.changed.emit({ spells: withoutPick(this.hero().spells!, key, slug) });
    this.focusToggle();
  }

  protected standard(): void {
    this.changed.emit({ spells: undefined });
    this.focusToggle();
  }

  protected retry(): void {
    this.lists.retry(this.classSlug(), this.listLevel());
    this.focusToggle();
  }

  // The button that was tapped goes away.
  private focusToggle(): void {
    focusAfterRender(this.host, '.spells__toggle', this.injector);
  }
}
