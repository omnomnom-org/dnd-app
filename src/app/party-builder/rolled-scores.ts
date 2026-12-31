import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { highestThree, rollScores } from '../core/party/dice';
import { choiceOf, ownFault, ownOf } from '../core/party/party-scores';
import {
  Hero,
  MAX_ROLLED_SCORE,
  MIN_ROLLED_SCORE,
  ScoreChoice as Choice,
} from '../core/party/party.model';

/** Where the six rolled numbers of one character come from: dice here, or typed in. */
@Component({
  selector: 'app-rolled-scores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rolled-scores.html',
  styleUrl: './rolled-scores.scss',
})
export class RolledScores {
  readonly hero = input.required<Hero>();
  readonly changed = output<Partial<Choice>>();

  protected readonly minScore = MIN_ROLLED_SCORE;
  protected readonly maxScore = MAX_ROLLED_SCORE;

  /** The field being typed in, which is not judged before it is left. */
  protected readonly typing = signal<number | null>(null);
  /** For screen readers: what came up. */
  protected readonly said = signal('');

  protected readonly typed = computed(() => !!choiceOf(this.hero()).typed);
  protected readonly rolled = computed(() => !!choiceOf(this.hero()).dice);
  protected readonly throws = computed(() => choiceOf(this.hero()).dice?.map(highestThree) ?? []);

  protected readonly own = computed(() =>
    ownOf(this.hero()).map((raw, i) => ({
      raw,
      number: i + 1,
      // An empty field is said when the fight is asked for.
      fault: raw.trim() === '' || this.typing() === i ? '' : ownFault(raw, i),
    })),
  );
  protected readonly faults = computed(() =>
    this.own()
      .map((field) => field.fault)
      .filter(Boolean),
  );

  /** New numbers start arranged as the role would. */
  protected roll(): void {
    const dice = rollScores();
    this.said.set(`Rolled ${dice.map((four) => highestThree(four).total).join(', ')}.`);
    this.changed.emit({ dice, typed: false, rolledOrder: undefined });
  }

  protected toggleOwn(): void {
    this.said.set('');
    this.changed.emit({ typed: !this.typed() });
  }

  protected type(place: number, raw: string): void {
    this.typing.set(place);
    this.changed.emit({ own: ownOf(this.hero()).map((old, i) => (i === place ? raw : old)) });
  }

  protected left(): void {
    this.typing.set(null);
  }
}
