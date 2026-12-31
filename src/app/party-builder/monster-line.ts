import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { MonsterListRow } from '../core/game-data/game-data.service';
import { crText } from '../core/party/party.model';
import { MonsterDetails } from '../monsters/monster-details';
import { xpText } from './encounter-words';

/**
 * One monster of the Encounter Builder: its name, its numbers, "Details" and, under them,
 * what the monster list says of it. What else can be done with it is projected in.
 */
@Component({
  selector: 'app-monster-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MonsterDetails],
  templateUrl: './monster-line.html',
  styleUrl: './monster-line.scss',
})
export class MonsterLine {
  readonly name = input.required<string>();
  readonly cr = input.required<number | null>();
  /** The monster in the site's list; undefined while the list does not know it. */
  readonly monster = input<MonsterListRow>();
  /** There is more than one of it, so the XP is that of each. */
  readonly each = input(false);
  /** Tells this line from every other on the page. */
  readonly key = input.required<string>();
  /** The line whose details are open; the page has one at a time. */
  readonly open = model.required<string>();

  protected readonly expanded = computed(() => this.open() === this.key() && !!this.monster());
  protected readonly panel = computed(() => `details-${this.key().replace(':', '-')}`);
  protected readonly numbers = computed(() => {
    const cr = `CR ${crText(this.cr())}`;
    const monster = this.monster();
    if (!monster) return cr;
    return `${cr}, ${xpText(monster.xp)}${this.each() ? ' each' : ''}`;
  });

  protected toggle(): void {
    this.open.set(this.expanded() ? '' : this.key());
  }
}
