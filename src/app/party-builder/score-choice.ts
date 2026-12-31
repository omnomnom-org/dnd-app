import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FieldError } from '../core/party/party-errors';
import {
  abilityAt,
  arrayOrder,
  choiceOf,
  handOrder,
  modifierText,
  orderKept,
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
  /** Why the last fight was not played, where it is about this character. */
  readonly reported = input<readonly FieldError[]>([]);
  readonly changed = output<Partial<Hero>>();

  protected readonly ways = SCORE_WAYS;
  protected readonly minScore = MIN_SHEET_SCORE;
  protected readonly maxScore = MAX_SHEET_SCORE;

  protected readonly open = signal(false);
  /** The field being typed in, which is not judged before it is left. */
  protected readonly typing = signal<number | null>(null);
  /** For screen readers: what a choice did to the other ability. */
  protected readonly swap = signal('');
  /** Presses of "Arrange as the role would": each puts its words in anew, to be read out again. */
  protected readonly presses = signal(0);

  protected readonly way = computed(() => choiceOf(this.hero()).way);
  protected readonly line = computed(() => scoresLine(this.hero()));

  protected readonly sheet = computed(() =>
    choiceOf(this.hero()).sheet.map((raw, i) => {
      const ability = ABILITIES[i];
      const reported = this.reported().find((error) => abilityAt(error.field) === ability.name);
      // An empty field is said when the fight is asked for.
      const unjudged = raw.trim() === '' || this.typing() === i;
      let fault = unjudged ? '' : sheetFault(raw, i);
      if (reported) fault = sheetFault(raw, i) || `${ability.name}: ${reported.message}`;
      return { ...ability, raw, modifier: modifierText(raw), fault };
    }),
  );
  protected readonly faults = computed(() =>
    this.way() === 'sheet' ? this.sheet().filter((field) => field.fault) : [],
  );

  protected readonly arranged = computed(() => {
    const numbers = STANDARD_ARRAY.map((value, place) => ({ value, place }));
    const order = arrayOrder(this.hero());
    return ABILITIES.map((ability, i) => ({ ...ability, place: order[i], numbers }));
  });

  protected readonly kept = computed(() => orderKept(this.hero()));

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected choose(way: ScoreWay): void {
    this.swap.set('');
    this.change({ way });
  }

  /** Forgets the order set by hand. The button that was tapped goes away. */
  protected byRole(): void {
    this.swap.set('');
    this.change({ way: 'role', order: undefined });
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
    this.change({ order: handOrder(this.hero(), order) });
  }

  protected asTheRole(): void {
    this.swap.set('Arranged as the role would.');
    this.presses.update((presses) => presses + 1);
    this.change({ order: undefined });
  }

  private change(change: Partial<Choice>): void {
    this.changed.emit({ scores: { ...choiceOf(this.hero()), ...change } });
  }
}
