import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FightSettings } from '../core/party/party.model';
import { FightPicker } from './fight-picker';
import { PartyEditing } from './party-editing';
import { PartyPlay } from './party-play';
import { SimDesk } from './sim-desk';

/** The second sub-page of the Encounter Simulator: what the party meets. */
@Component({
  selector: 'app-encounter-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FightPicker],
  template: `
    <h2 class="party-title page-title" id="fight-title" tabindex="-1">Encounter Builder</h2>
    <section class="panel fight" aria-labelledby="fight-title">
      <app-fight-picker
        [settings]="editing.fight()"
        (settingsChange)="change($event)"
        [errors]="plays.fightErrors()"
      />
    </section>
  `,
  styleUrl: './encounter-page.scss',
})
export class EncounterPage {
  private readonly desk = inject(SimDesk);
  protected readonly editing = inject(PartyEditing);
  protected readonly plays = inject(PartyPlay);

  protected change(fight: FightSettings): void {
    this.desk.change('The encounter is changed.', { fight });
  }
}
