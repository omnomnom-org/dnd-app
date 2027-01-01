import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CompareView, Line } from './compare-words';

/** Sentences, each with its two bars: the better fights, then the worse. */
@Component({
  selector: 'app-story-pairs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (lines().length) {
      <ul class="lines">
        @for (line of lines(); track line.said) {
          <li>
            <p>{{ line.said }}</p>
            @for (bar of line.bars; track $index) {
              <p class="pair">
                <span class="pair__group">{{ bar.group }}</span>
                &ngsp;
                <span class="pair__track" aria-hidden="true">
                  <span
                    class="mark"
                    [class.mark--better]="$index === 0"
                    [class.mark--worse]="$index === 1"
                    [style.width.%]="bar.width * 100"
                  ></span>
                </span>
                &ngsp;
                <span class="pair__count"
                  ><strong>{{ bar.share }}</strong> · {{ bar.count }}</span
                >
              </p>
            }
          </li>
        }
      </ul>
    } @else {
      <p class="hint">Nothing stood out on this side.</p>
    }
  `,
  styleUrl: './story-pairs.scss',
})
export class StoryPairs {
  readonly lines = input.required<readonly Line[]>();
}

/** The better fights set against the worse: who acted first, and how each one opened. */
@Component({
  selector: 'app-story-compare',
  imports: [StoryPairs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 id="results-compared" tabindex="-1">Better and worse fights compared</h3>
    @if (view().lead) {
      <p>{{ view().lead }}</p>
    }
    @if (view().lists; as lists) {
      <h4>Who acted first</h4>
      <div class="columns">
        @for (side of lists.first; track side.title) {
          <div>
            <h5>{{ side.title }}</h5>
            <app-story-pairs [lines]="side.lines" />
          </div>
        } @empty {
          <p class="hint">Nothing stood out here.</p>
        }
      </div>

      <h4>How they opened</h4>
      <p>
        Everybody chooses how to open when their turn comes, after what the others have done. So
        this shows what was done, not why a fight went the way it did or what would have done
        better.
      </p>
      <div class="columns">
        @for (creature of lists.openings; track $index) {
          <div>
            <h5>{{ creature.title }}</h5>
            <app-story-pairs [lines]="creature.lines" />
          </div>
        } @empty {
          <p class="hint">Nothing stood out here.</p>
        }
      </div>

      <p class="hint">
        These things went together with the better or the worse fights. Counting cannot say that
        they caused them. An opening is the first thing somebody aimed at the other side in the
        first turn they could act in. Shown are only differences of 15 points or more that chance
        alone would seldom give, and only the largest of them. A share counts only the fights in
        which the thing could happen at all, which is why the numbers after “of” differ.
      </p>
    } @else {
      <p>{{ view().nothing }}</p>
    }
  `,
  styleUrl: './story-compare.scss',
})
export class StoryCompare {
  readonly view = input.required<CompareView>();
}
