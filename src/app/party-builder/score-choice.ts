import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FieldError } from '../core/party/party-errors';
import {
  abilityAt,
  choiceOf,
  modifierText,
  numbersOf,
  orderChange,
  orderKept,
  orderOf,
  sheetFault,
  swapped,
} from '../core/party/party-scores';
import { wornScores } from '../core/party/party-items';
import {
  ABILITIES,
  Hero,
  MAX_SHEET_SCORE,
  MIN_SHEET_SCORE,
  SCORE_WAYS,
  ScoreChoice as Choice,
  ScoreWay,
} from '../core/party/party.model';
import { injectKnow } from './hero-parts';
import { RolledScores } from './rolled-scores';

/** The ability scores of one character, in the editor. */
@Component({
  selector: 'app-score-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RolledScores],
  templateUrl: './score-choice.html',
  styleUrl: './score-choice.scss',
})
export class ScoreChoice {
  readonly hero = input.required<Hero>();
  /** Why the last fight was not played, where it is about this character. */
  readonly reported = input<readonly FieldError[]>([]);
  readonly changed = output<Partial<Hero>>();

  protected readonly ways = SCORE_WAYS;
  protected readonly minScore = MIN_SHEET_SCORE;
  protected readonly maxScore = MAX_SHEET_SCORE;

  /** The field being typed in, which is not judged before it is left. */
  protected readonly typing = signal<number | null>(null);
  /** For screen readers: what a choice did to the other ability. */
  protected readonly swap = signal('');
  /** Presses of "Arrange as the role would": each puts its words in anew, to be read out again. */
  protected readonly presses = signal(0);

  protected readonly way = computed(() => choiceOf(this.hero()).way);
  private readonly know = injectKnow();
  /** Whether somebody picked an item that changes a score. */
  protected readonly worn = computed(() => {
    const list = this.know.items.listOf(this.hero());
    return !!list && wornScores(list, this.hero().items ?? []);
  });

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
  /** The six choices of an arrangement; null while there are not six numbers. */
  protected readonly arranged = computed(() => {
    const numbers = numbersOf(this.hero())?.map((value, place) => ({ value, place }));
    if (!numbers) return null;
    const order = orderOf(this.hero());
    return ABILITIES.map((ability, i) => {
      const reported = this.reported().find((error) => abilityAt(error.field) === ability.name);
      const fault = reported ? `${ability.name}: ${reported.message}` : '';
      return { ...ability, place: order[i], numbers, fault };
    });
  });

  /** The faulty fields of the way shown. */
  protected readonly faults = computed(() => {
    const fields = this.way() === 'sheet' ? this.sheet() : (this.arranged() ?? []);
    return fields.filter((field) => field.fault);
  });

  // What is reported about no one ability; the dice and typed numbers say their own.
  protected readonly unplaced = computed(() =>
    this.reported()
      .filter((error) => abilityAt(error.field) === null)
      .filter((error) => this.way() !== 'rolled' || !error.field.endsWith('.baseScores'))
      .map((error) => error.message),
  );

  protected readonly kept = computed(() => orderKept(this.hero()));

  protected choose(way: ScoreWay): void {
    this.swap.set('');
    this.change({ way });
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
    const before = orderOf(this.hero());
    const order = swapped(before, ability, place);
    const other = before.indexOf(place);
    const numbers = numbersOf(this.hero())!;
    this.swap.set(
      other === ability ? '' : `${ABILITIES[other].name} now has ${numbers[before[ability]]}.`,
    );
    this.change(orderChange(this.hero(), order));
  }

  protected asTheRole(): void {
    this.swap.set('Arranged as the role would.');
    this.presses.update((presses) => presses + 1);
    this.change(orderChange(this.hero()));
  }

  protected roll(change: Partial<Choice>): void {
    this.swap.set('');
    this.change(change);
  }

  private change(change: Partial<Choice>): void {
    this.changed.emit({ scores: { ...choiceOf(this.hero()), ...change } });
  }
}
