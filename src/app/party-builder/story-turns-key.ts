import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TURNS } from './story-words';

/** What stands above the turn bars: how to read them. */
@Component({
  selector: 'app-story-turns-key',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p>
      <span class="chip">Average of {{ runs() }} fights</span>
    </p>
    <ul class="key">
      @for (kind of kinds; track kind.mark) {
        <li>
          <span class="mark" [class]="'mark--' + kind.mark" aria-hidden="true"></span>
          {{ kind.name }}
        </li>
      }
    </ul>
    <p class="hint">
      Each bar is all the turns that came to a character in a fight, also those they could not use.
      A turn in which they attacked and helped counts as attacked. Something else: they moved with
      nobody in reach, dashed, fled, tried to get free, or healed only themselves. Lost the turn:
      held by a condition or a command, or the turn after Haste ends. They struck back when, on
      their turn, they hurt a monster that had hurt them since their last turn. The numbers are
      rounded, so the parts can differ a little from the whole.
    </p>
  `,
  styleUrl: './story-turns-key.scss',
})
export class StoryTurnsKey {
  readonly runs = input.required<number>();

  protected readonly kinds = TURNS;
}
