import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../shared/icon/icon';

/** The bar at the foot of the page: the last change, its undo and the one "Play". */
@Component({
  selector: 'app-party-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './party-bar.html',
  styleUrl: './party-bar.scss',
})
export class PartyBar {
  readonly text = input.required<string>();
  readonly canUndo = input(false);
  readonly label = input('Play');
  readonly playing = input(false);
  readonly undone = output();
  readonly playAsked = output();
}
