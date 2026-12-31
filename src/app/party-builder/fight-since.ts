import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PartyResult, chanceOf } from '../core/party/party-result';
import { Between } from './old-result';
import { simLink } from './sim-pages';

/** "22 points better"; the points are those between the two percentages that are shown. */
function verdict(points: number, alike: boolean): string {
  if (!points) return alike ? 'The same' : 'About the same';
  const size = Math.abs(points);
  return `${size} ${size === 1 ? 'point' : 'points'} ${points > 0 ? 'better' : 'worse'}`;
}

/** How the result compares with the one before it, and the ways to change something. */
@Component({
  selector: 'app-fight-since',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './fight-since.html',
  styleUrl: './fight-since.scss',
})
export class FightSince {
  readonly now = input.required<PartyResult>();
  /** `null` after the first fight. */
  readonly before = input<PartyResult | null>(null);
  readonly between = input<Between | null>(null);

  protected readonly partyLink = simLink('party');
  protected readonly encounterLink = simLink('encounter');

  protected readonly compared = computed(() => {
    const before = this.before();
    if (!before) return null;
    const then = chanceOf(before.wins, before.runs);
    const now = chanceOf(this.now().wins, this.now().runs);
    const points = now.point - then.point;
    return {
      verdict: verdict(points, then.headline === now.headline),
      was: then.headline,
      is: now.headline,
      // Where nothing differs there is nothing to put down to chance.
      chance: points !== 0 && then.lo <= now.hi && now.lo <= then.hi,
    };
  });
}
