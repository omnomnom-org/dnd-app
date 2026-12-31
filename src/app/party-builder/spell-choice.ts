import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import {
  Unfit,
  changePick,
  effectivePicks,
  offeredCount,
  unfitting,
  withoutPick,
  overLimits,
} from '../core/party/party-spells';
import { Hero } from '../core/party/party.model';
import { FieldError, sameReason } from '../core/party/party-errors';
import { SpellLists } from '../core/party/spell-lists';
import { LoadError } from '../shared/browse/load-error';
import { Skeleton } from '../shared/skeleton/skeleton';
import { focusAfterRender } from './focus-after-render';
import { SpellPicker, Tick } from './spell-picker';

/** The spells of one character, in the editor. */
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
  /** Why the last fight was not played, where it is about the spells. */
  readonly reported = input<readonly FieldError[]>([]);
  readonly changed = output<Partial<Hero>>();

  private readonly classSlug = computed(() => this.hero().classSlug);
  private readonly level = computed(() => this.hero().level);

  protected readonly state = computed(() => this.lists.state(this.classSlug(), this.level()));
  protected readonly list = computed(() => this.lists.list(this.classSlug(), this.level()));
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

  /** What is wrong with the list as a whole, and what was reported about it. */
  protected readonly faults = computed(() => {
    const list = this.list();
    const over = list ? overLimits(list, this.picks()!).map((message) => `${message}.`) : [];
    // A refusal may say again what stands here or in the notices above.
    const said = [...over, ...this.unfit().map((spell) => spell.message)];
    const reported = this.reported()
      .map((error) => error.message)
      .filter((message) => !said.some((other) => sameReason(other, message)));
    return [...over, ...reported];
  });

  /** For screen readers: the wait for the list, and its arrival. */
  protected readonly news = computed(() => {
    if (this.state()?.status === 'failed') return '';
    const list = this.list();
    return list ? `${offeredCount(list)} spells to choose from.` : 'Looking for spells.';
  });

  constructor() {
    effect(() => this.lists.want(this.classSlug(), this.level()));
  }

  protected tick({ key, slug, on }: Tick): void {
    const picks = changePick(this.list()!, this.hero().spells, key, slug, on);
    this.changed.emit({ spells: picks });
  }

  protected remove({ key, slug }: Unfit): void {
    const others = this.unfit().length > 1;
    this.changed.emit({ spells: withoutPick(this.hero().spells!, key, slug) });
    // The button that was tapped goes away.
    this.focus(others ? '.spells__notices button' : '.spells');
  }

  protected retry(): void {
    this.lists.retry(this.classSlug(), this.level());
    this.focus('.spells');
  }

  private focus(selector: string): void {
    focusAfterRender(this.host, selector, this.injector);
  }
}
