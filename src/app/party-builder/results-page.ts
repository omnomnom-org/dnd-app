import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FightResult } from './fight-result';
import { betweenFights, changesNote, readyText } from './old-result';
import { PartyEditing } from './party-editing';
import { PartyPlay } from './party-play';
import { SimDesk } from './sim-desk';

/** The third sub-page of the Encounter Simulator: how the fight went. */
@Component({
  selector: 'app-results-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FightResult],
  template: `
    <h2 class="party-title page-title" tabindex="-1">Results</h2>
    <app-fight-result
      [state]="plays.shown()"
      [standing]="plays.standing()"
      [old]="old()"
      [before]="plays.before()"
      [previous]="plays.previous()"
      [between]="between()"
      [ready]="ready()"
      [party]="editing.heroes()"
      (cancelled)="desk.cancel()"
      (retry)="retry()"
      (changeHero)="changeHero($event)"
    />
  `,
  styleUrl: './results-page.scss',
})
export class ResultsPage {
  protected readonly plays = inject(PartyPlay);
  protected readonly desk = inject(SimDesk);
  protected readonly editing = inject(PartyEditing);

  /** What was changed since the result, where the bar too calls it old. */
  protected readonly old = computed(() => {
    const standing = this.plays.standing();
    if (!standing || !this.plays.old()) return '';
    const { heroes, fight, changes, rereads } = this.editing;
    const now = { heroes: heroes(), fight: fight(), changes: changes(), rereads: rereads() };
    return changesNote(standing.asked, now);
  });

  protected readonly between = computed(() => {
    const before = this.plays.previous();
    const standing = this.plays.standing();
    return before && standing
      ? betweenFights(before.asked, standing.asked, this.editing.heroes())
      : null;
  });

  protected readonly ready = computed(() => {
    const heroes = this.editing.heroes();
    return heroes.length ? readyText(heroes, this.editing.fight()) : '';
  });

  protected retry(): void {
    // "Try again" goes away with the failure it stood under.
    if (this.plays.retry()) this.desk.focus('.result-title');
  }

  /** To the character's card, open. */
  protected changeHero(id: number): void {
    this.desk.open('party', () => {
      this.editing.openId.set(id);
      this.desk.focus(`[data-hero="${id}"] .card__toggle`);
    });
  }
}
