import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../shared/icon/icon';

/** The bar at the foot of the page: the last change, its undo and the one "Play". */
@Component({
  selector: 'app-party-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink],
  templateUrl: './party-bar.html',
  styleUrl: './party-bar.scss',
})
export class PartyBar {
  readonly text = input.required<string>();
  /** Where the result that the text speaks of can be read. */
  readonly results = input<string | null>(null);
  readonly canUndo = input(false);
  readonly label = input('Play');
  readonly playing = input(false);
  /** "Cancel" takes the place of "Play": the fight is running where it cannot be seen. */
  readonly stoppable = input(false);
  readonly undone = output();
  readonly playAsked = output();
  readonly cancelled = output();
}
