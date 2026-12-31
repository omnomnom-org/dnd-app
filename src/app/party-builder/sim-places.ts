import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from '../shared/icon/icon';
import { SIM_PAGES, simLink } from './sim-pages';

/** The three places of the Encounter Simulator, as links to its sub-pages. */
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
              <b>
                <span class="long">{{ page.name }}</span>
                <span class="short" aria-hidden="true">{{ page.short }}</span>
              </b>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styleUrl: './sim-places.scss',
})
export class SimPlaces {
  protected readonly pages = SIM_PAGES.map((page) => ({ ...page, link: simLink(page.id) }));
}
