import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Budget } from '../core/party/party-result';

const count = (value: number) => value.toLocaleString('en-US');

/** Where the monsters' XP stands against the party's three budgets, in words. */
function sizeWord(xp: number, { low, moderate, high }: Budget): string {
  if (xp <= low / 2) return 'far below Low';
  if (xp <= low) return 'within Low';
  if (xp <= moderate) return 'within Moderate';
  return xp <= high ? 'within High' : 'above High';
}

/** The monsters' XP on a bar with the party's Low, Moderate and High; all of it is in words too. */
@Component({
  selector: 'app-xp-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (xp() !== null) {
      <p class="total">
        <strong>{{ total() }}</strong>{{ word() }}.
      </p>
    }
    @if (bar(); as b) {
      <div class="meterbox" aria-hidden="true">
        <div class="meter">
          @for (width of b.widths; track $index) {
            <span [style.width.%]="width"></span>
          }
        </div>
        <span class="mark" [style.left.%]="b.mark"></span>
      </div>
    }
    @if (keys().length) {
      <p class="keys">
        <span>For this party: Low up to {{ keys()[0] }}</span
        >&ngsp;<span>Moderate up to {{ keys()[1] }}</span
        >&ngsp;<span>High up to {{ keys()[2] }}</span>
      </p>
    }
  `,
  styleUrl: './xp-bar.scss',
})
export class XpBar {
  readonly xp = input<number | null>(null);
  /** `null` where the answer names none. */
  readonly budget = input<Budget | null>(null);

  protected readonly total = computed(() => `${count(this.xp() ?? 0)} XP`);

  protected readonly word = computed(() => {
    const xp = this.xp();
    const budget = this.budget();
    return xp !== null && budget ? `, ${sizeWord(xp, budget)}` : '';
  });

  protected readonly keys = computed(() => {
    const budget = this.budget();
    return budget ? [budget.low, budget.moderate, budget.high].map((value) => count(value)) : [];
  });

  /** The three stretches and the mark, in percent of the whole bar. */
  protected readonly bar = computed(() => {
    const xp = this.xp();
    const budget = this.budget();
    if (xp === null || !budget || budget.high <= 0) return null;
    const { low, moderate, high } = budget;
    // Room beyond High, and the mark never at the very end.
    const whole = Math.max(high * 1.2, xp * 1.05);
    const share = (value: number) => (value / whole) * 100;
    return {
      widths: [share(low), share(moderate - low), share(high - moderate)],
      mark: share(xp),
    };
  });
}
