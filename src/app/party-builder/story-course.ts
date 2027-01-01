import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Tile } from './story-words';

/** The usual course of a fight, a number to a tile. */
@Component({
  selector: 'app-story-course',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 id="results-course" tabindex="-1">The usual course of a fight</h3>
    <p>
      <span class="chip">Average of {{ runs() }} fights</span>
    </p>
    <dl class="tiles">
      @for (tile of tiles(); track tile.label) {
        <div class="tile">
          <dt>{{ tile.label }}</dt>
          &ngsp;
          <dd class="tile__value">{{ tile.value }}</dd>
          &ngsp;
          <dd class="tile__note">{{ tile.note }}</dd>
        </div>
      }
    </dl>
    <ng-content />
  `,
  styleUrl: './story-course.scss',
})
export class StoryCourse {
  readonly tiles = input.required<readonly Tile[]>();
  readonly runs = input.required<number>();
}
