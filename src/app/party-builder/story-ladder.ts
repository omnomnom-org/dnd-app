import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { endings, endingsSaid } from './story-words';

/** One for each ending, best first. */
const MARKS = ['won', 'down', 'killed', 'undecided', 'lost', 'wiped'];

/** How the fights ended: a bar, and a row for each ending that says it all in words. */
@Component({
  selector: 'app-story-ladder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 id="results-ended" tabindex="-1">How the {{ runs() }} fights ended</h3>
    <p>
      <span class="chip">Counted over all {{ runs() }} fights</span>
    </p>
    <p>{{ said() }}</p>
    <div class="stack" aria-hidden="true">
      @for (row of rows(); track row.text) {
        @if (row.fights) {
          <span class="mark" [class]="row.mark" [style.flex-grow]="row.fights"></span>
        }
      }
    </div>
    <ul class="ladder">
      @for (row of rows(); track row.text) {
        <li [class.ladder__none]="!row.fights">
          <span class="mark ladder__key" [class]="row.mark" aria-hidden="true"></span>
          <span class="ladder__name">
            <span>{{ row.text }}</span>
            @for (tag of row.tags; track tag) {
              &ngsp;<span class="ladder__tag">{{ tag }}</span>
            }
          </span>
          &ngsp;<span class="ladder__count"
            >{{ row.fights }} of {{ runs() }}{{ row.fights ? ' · ' + row.share + '%' : '' }}</span
          >
        </li>
      }
    </ul>
    <p class="hint">
      Every fight stands in exactly one row, so the rows add up to {{ runs() }}. A character who is
      neither standing nor killed is down at 0 Hit Points. When nobody in the party stands, the
      fight is lost, even if nobody was killed.
    </p>
  `,
  styleUrl: './story-ladder.scss',
})
export class StoryLadder {
  /** Fights by how they ended, best first. */
  readonly ladder = input.required<readonly number[]>();
  readonly runs = input.required<number>();

  protected readonly said = computed(() => endingsSaid(this.ladder(), this.runs()));
  protected readonly rows = computed(() =>
    endings(this.ladder(), this.runs()).map((row, i) => ({ ...row, mark: `mark--${MARKS[i]}` })),
  );
}
