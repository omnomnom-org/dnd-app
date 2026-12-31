import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StoryNode } from '../core/party/party-story';
import { fateSaid, turnBar, turnsSaid } from './story-words';

/** A character's turns as a bar, and what the story of the fight says of them. */
@Component({
  selector: 'app-story-turns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (bar().length) {
      <div class="turnbar" aria-hidden="true">
        @for (part of bar(); track part.mark) {
          <span class="mark" [class]="'mark--' + part.mark" [style.flex-grow]="part.turns"></span>
        }
      </div>
    }
    <p class="hint story-turns">{{ turns() }}</p>
    <p class="hint story-fate">{{ fate() }}</p>
  `,
  styleUrl: './story-turns.scss',
})
export class StoryTurns {
  readonly node = input.required<StoryNode>();
  readonly runs = input.required<number>();

  protected readonly bar = computed(() => turnBar(this.node()));
  protected readonly turns = computed(() => turnsSaid(this.node(), this.runs()));
  protected readonly fate = computed(() => fateSaid(this.node(), this.runs()));
}
