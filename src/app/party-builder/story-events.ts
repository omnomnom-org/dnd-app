import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CourseView, EventLine } from './course-words';
import { Fold } from './fold';

/** Lines of one round: what, in how many fights, and a bar of that share. */
@Component({
  selector: 'app-story-lines',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul>
      @for (line of lines(); track line.said) {
        <li>
          <span>{{ line.said }}</span>
          &ngsp;
          <span class="count">{{ line.count }}</span>
          <span class="track" aria-hidden="true">
            <span class="mark" [style.width.%]="line.width * 100"></span>
          </span>
        </li>
      }
    </ul>
  `,
  styleUrl: './story-lines.scss',
})
export class StoryLines {
  readonly lines = input.required<readonly EventLine[]>();
}

/** What happened most often, round by round. */
@Component({
  selector: 'app-story-events',
  imports: [Fold, StoryLines],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h4>What happened most often</h4>
    <p class="hint">{{ view().intro }}</p>
    @for (round of view().rounds; track $index) {
      <details class="round" [open]="round.open" [appFold]="of()" [foldKey]="round.title">
        <summary>{{ round.title }}</summary>
        @if (round.first.length) {
          <app-story-lines [lines]="round.first" />
        } @else {
          <p>No one thing happened in at least one fight in four.</p>
        }
        @if (round.more.length) {
          <details [appFold]="of()" [foldKey]="'more ' + round.title">
            <summary>
              {{ round.more.length }} more that happened in at least one fight in four
            </summary>
            <app-story-lines [lines]="round.more" />
          </details>
        }
      </details>
    }
    @if (view().after) {
      <p>{{ view().after }}</p>
    }
  `,
  styleUrl: './story-events.scss',
})
export class StoryEvents {
  readonly view = input.required<CourseView>();
  /** The result told of: its rounds stay as somebody left them. */
  readonly of = input.required<object>();
}
