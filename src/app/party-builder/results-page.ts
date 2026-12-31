import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FightResult } from './fight-result';
import { PartyPlay } from './party-play';
import { SimDesk } from './sim-desk';

/** The third sub-page of the Encounter Simulator: how the fight went. */
@Component({
  selector: 'app-results-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FightResult],
  template: `
    <h2 class="party-title page-title" tabindex="-1">Results</h2>
    <section class="panel" aria-label="How it went">
      <app-fight-result
        [state]="plays.shown()"
        [standing]="plays.standing()"
        [old]="plays.old()"
        [before]="plays.before()"
        (cancelled)="desk.cancel()"
        (retry)="retry()"
      />
    </section>
  `,
  styleUrl: './results-page.scss',
})
export class ResultsPage {
  protected readonly plays = inject(PartyPlay);
  protected readonly desk = inject(SimDesk);

  protected retry(): void {
    // "Try again" goes away with the failure it stood under.
    if (this.plays.retry()) this.desk.focus('.result-title');
  }
}
