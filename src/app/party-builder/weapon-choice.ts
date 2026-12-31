import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { choiceOf } from '../core/party/party-scores';
import { Hero, classOf } from '../core/party/party.model';

/** The weapon of one character, in the editor. */
@Component({
  selector: 'app-weapon-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './weapon-choice.html',
  styleUrl: './weapon-choice.scss',
})
export class WeaponChoice {
  readonly hero = input.required<Hero>();
  readonly changed = output<Partial<Hero>>();

  protected readonly weapons = computed(() => classOf(this.hero().classSlug).weapons);
  /** The role picks by itself, whatever scores somebody has chosen. */
  protected readonly hint = computed(
    () => choiceOf(this.hero()).way !== 'role' && !this.hero().weapon,
  );

  protected choose(weapon: string): void {
    this.changed.emit({ weapon: weapon || undefined });
  }
}
