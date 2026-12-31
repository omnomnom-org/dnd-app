import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from '../shared/icon/icon';
import { PartyEditing } from './party-editing';
import { PartyPlay } from './party-play';
import { placeTexts, playedShare } from './place-texts';
import { SimDesk } from './sim-desk';
import { SIM_PAGES, simLink } from './sim-pages';

/**
 * The three places of the Encounter Simulator, as links to its sub-pages, each with a line
 * on how it stands.
 */
@Component({
  selector: 'app-sim-places',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Encounter Simulator">
      <ul>
        @for (page of pages; track page.id) {
          <li>
            <a [routerLink]="page.link" routerLinkActive ariaCurrentWhenActive="page">
              <app-icon [name]="page.icon" [size]="24" />
              <span class="words">
                <b>
                  <span class="long">{{ page.name }}</span>
                  <span class="short" aria-hidden="true">{{ page.short }}</span>
                </b>
                @let line = texts()[page.id];
                <span class="live" [class]="line.mark">{{ line.full }}</span>
                <span class="live-short" [class]="line.mark" aria-hidden="true">
                  {{ line.short }}
                </span>
              </span>
              @if (page.id === 'results' && share() !== null) {
                <span class="played" aria-hidden="true" [style.--played]="share()"></span>
              }
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styleUrl: './sim-places.scss',
})
export class SimPlaces {
  private readonly editing = inject(PartyEditing);
  private readonly plays = inject(PartyPlay);
  private readonly desk = inject(SimDesk);

  protected readonly pages = SIM_PAGES.map((page) => ({ ...page, link: simLink(page.id) }));
  protected readonly texts = computed(() =>
    placeTexts({
      heroes: this.editing.heroes(),
      fight: this.editing.fight(),
      toSettle: this.plays.toSettle(),
      play: this.plays.shown(),
      unseen: this.plays.unseen() && this.desk.page() !== 'results',
      old: !!this.plays.old(),
    }),
  );
  protected readonly share = computed(() => playedShare(this.plays.shown()));
}
