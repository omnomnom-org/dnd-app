// One fight to look at: its road map, and folded below it the fight in words.

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ToldFight } from '../core/party/party-fights';
import { Fold } from './fold';
import { taleOf } from './fight-tale';
import { SIGNS, Sign, mapOf, namesOf } from './fight-words';
import { Card } from './story-say';

const PATHS: Record<Sign, string> = {
  attacked: 'M2 1.5L13 7L2 12.5Z',
  helped: 'M5.2 1h3.6v4.2H13v3.6H8.8V13H5.2V8.8H1V5.2h4.2z',
  other: 'M3 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  lost: 'M1.8 7a5.2 5.2 0 1 0 10.4 0a5.2 5.2 0 1 0-10.4 0M3.4 10.6l7.2-7.2',
  down: 'M1 8h12v4H1z',
  dead: 'M2.5 2.5l9 9M11.5 2.5l-9 9',
};

@Component({
  selector: 'app-fight-sign',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 14 14" aria-hidden="true" focusable="false" [class]="sign()">
      <path [attr.d]="path()" />
    </svg>
  `,
  styleUrl: './fight-sign.scss',
})
export class FightSign {
  readonly sign = input.required<Sign>();
  protected readonly path = computed(() => PATHS[this.sign()]);
}

@Component({
  selector: 'app-story-fight',
  imports: [FightSign, Fold],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './story-fight.html',
  styleUrl: './story-fight.scss',
})
export class StoryFight {
  readonly fight = input.required<ToldFight>();
  readonly cards = input.required<readonly Card[]>();
  /** What the fight is, in a sentence. */
  readonly about = input.required<string>();
  readonly runs = input.required<number>();

  protected readonly signs = SIGNS;
  protected readonly tables = computed(() => mapOf(this.fight(), this.cards()));
  protected readonly tale = computed(() =>
    taleOf(this.fight(), namesOf(this.fight().creatures, this.cards())),
  );
  /** Whether a row stands for several of one kind. */
  protected readonly grouped = computed(() => this.cards().some((card) => card.count > 1));
}
