import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  arrayOrder,
  choiceOf,
  modifierText,
  roleOrder,
  scoresLine,
  sheetFault,
  swapped,
} from '../core/party/party-scores';
import {
  ABILITIES,
  Hero,
  MAX_SHEET_SCORE,
  MIN_SHEET_SCORE,
  SCORE_WAYS,
  STANDARD_ARRAY,
  ScoreChoice as Choice,
  ScoreWay,
} from '../core/party/party.model';
import { focusAfterRender } from './focus-after-render';

/** The ability scores of one character, in its card. */
@Component({
  selector: 'app-score-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-choice.html',
  styleUrl: './score-choice.scss',
})
export class ScoreChoice {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hero = input.required<Hero>();
  readonly changed = output<Partial<Hero>>();

  protected readonly ways = SCORE_WAYS;
  protected readonly minScore = MIN_SHEET_SCORE;
  protected readonly maxScore = MAX_SHEET_SCORE;

  protected readonly open = signal(false);
  /** The field being typed in, which is not judged before it is left. */
  protected readonly typing = signal<number | null>(null);
  /** For screen readers: what a choice did to the other ability. */
  protected readonly swap = signal('');

  protected readonly way = computed(() => choiceOf(this.hero()).way);
  protected readonly line = computed(() => scoresLine(this.hero()));

  protected readonly sheet = computed(() =>
    choiceOf(this.hero()).sheet.map((raw, i) => ({
      ...ABILITIES[i],
      raw,
      modifier: modifierText(raw),
      // An empty field is said when the fight is asked for.
      fault: raw.trim() === '' || this.typing() === i ? '' : sheetFault(raw, i),
    })),
  );
  protected readonly faults = computed(() =>
    this.way() === 'sheet'
      ? this.sheet()
          .map((field) => field.fault)
          .filter(Boolean)
      : [],
  );

  protected readonly arranged = computed(() => {
    const numbers = STANDARD_ARRAY.map((value, place) => ({ value, place }));
    const order = arrayOrder(this.hero());
    return ABILITIES.map((ability, i) => ({ ...ability, place: order[i], numbers }));
  });

  /** Set when another class or role would arrange otherwise than the order made by hand. */
  protected readonly kept = linkedSignal<Hero, boolean>({
    source: () => this.hero(),
    computation: (hero, previous) => {
      const { way, order } = choiceOf(hero);
      if (!previous || way !== 'array' || !order) return false;
      const before = previous.source;
      if (before.classSlug !== hero.classSlug || before.role !== hero.role) {
        return roleOrder(hero).some((place, i) => place !== order[i]);
      }
      return previous.value && choiceOf(before).order === order;
    },
  });

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected choose(way: ScoreWay): void {
    this.swap.set('');
    this.change({ way });
  }

  /** The button that was tapped goes away. */
  protected byRole(): void {
    this.choose('role');
    focusAfterRender(this.host, '.scores__toggle', this.injector);
  }

  protected type(ability: number, raw: string): void {
    this.typing.set(ability);
    const sheet = choiceOf(this.hero()).sheet.map((old, i) => (i === ability ? raw : old));
    this.change({ sheet });
  }

  protected left(): void {
    this.typing.set(null);
  }

  protected arrange(ability: number, place: number): void {
    const before = arrayOrder(this.hero());
    const order = swapped(before, ability, place);
    const other = before.indexOf(place);
    this.swap.set(
      other === ability
        ? ''
        : `${ABILITIES[other].name} now has ${STANDARD_ARRAY[before[ability]]}.`,
    );
    this.change({ order });
  }

  protected asTheRole(): void {
    this.swap.set('Arranged as the role would.');
    this.change({ order: undefined });
  }

  private change(change: Partial<Choice>): void {
    this.changed.emit({ scores: { ...choiceOf(this.hero()), ...change } });
  }
}
