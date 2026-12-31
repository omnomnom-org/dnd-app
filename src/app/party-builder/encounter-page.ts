import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  linkedSignal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameDataService } from '../core/game-data/game-data.service';
import { FightSettings, MonsterPick } from '../core/party/party.model';
import { EncounterSummary } from './encounter-summary';
import { changedText } from './encounter-words';
import { FightPicker } from './fight-picker';
import { focusAfterRender } from './focus-after-render';
import { PartyEditing } from './party-editing';
import { PartyPlay } from './party-play';
import { SimDesk } from './sim-desk';

/** The second sub-page of the Encounter Simulator: what the party meets. */
@Component({
  selector: 'app-encounter-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EncounterSummary, FightPicker, RouterLink],
  template: `
    <h2 class="party-title page-title" id="fight-title" tabindex="-1">Encounter Builder</h2>
    <div class="two">
      <section class="panel fight" aria-labelledby="fight-title">
        <app-fight-picker
          [settings]="editing.fight()"
          (settingsChange)="change($event)"
          [errors]="plays.fightErrors()"
          [monsters]="monsters()"
          [(details)]="details"
        />
        @if (editing.fight().mode === 'monsters') {
          <p class="hint browse">
            Not sure of a name? <a routerLink="/monsters">Browse all monsters</a>. Your party,
            encounter and result stay as they are.
          </p>
        }
      </section>
      <section class="panel summary" aria-labelledby="summary-title">
        <app-encounter-summary
          [settings]="editing.fight()"
          (settingsChange)="change($event)"
          [heroes]="editing.heroes()"
          [monsters]="monsters()"
          [last]="plays.lastFight()"
          [(details)]="details"
          (cleared)="toSearch()"
        />
      </section>
    </div>
  `,
  styleUrl: './encounter-page.scss',
})
export class EncounterPage {
  private readonly desk = inject(SimDesk);
  // The site's own list, for the XP and the details.
  private readonly list = inject(GameDataService).monsters;
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly editing = inject(PartyEditing);
  protected readonly plays = inject(PartyPlay);

  /** The line whose "Details" are open; those of a pick that is gone are not open any more. */
  protected readonly details = linkedSignal<readonly MonsterPick[], string>({
    source: () => this.editing.fight().picks,
    computation: (picks, before) => {
      const open = before?.value ?? '';
      const kept = picks.some((pick) => open === `picked:${pick.slug}`);
      return kept || !open.startsWith('picked:') ? open : '';
    },
  });
  // A list that did not load has no value.
  protected readonly monsters = computed(() => {
    const rows = this.list.hasValue() ? this.list.value() : [];
    return new Map(rows.map((row) => [row.monsterSlug, row]));
  });

  constructor() {
    // A list that failed is asked for again each time somebody comes here anew.
    if (this.list.error()) this.list.reload();
  }

  protected change(fight: FightSettings): void {
    this.desk.change(changedText(this.editing.fight(), fight), { fight });
  }

  protected toSearch(): void {
    focusAfterRender(this.host, 'input[type="search"]', this.injector);
  }
}
