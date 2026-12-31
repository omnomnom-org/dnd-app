import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { choiceOf } from '../core/party/party-scores';
import { Hero, classOf } from '../core/party/party.model';
import { FieldError } from '../core/party/party-errors';

/** The weapon of one character, in the editor. */
@Component({
  selector: 'app-weapon-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './weapon-choice.html',
  styleUrl: './weapon-choice.scss',
})
export class WeaponChoice {
  readonly hero = input.required<Hero>();
  /** Why the last fight was not played, where it is about the weapon. */
  readonly reported = input<readonly FieldError[]>([]);
  readonly changed = output<Partial<Hero>>();

  protected readonly weapons = computed(() => classOf(this.hero().classSlug).weapons);
  /** The role picks by itself, whatever scores somebody has chosen. */
  protected readonly hint = computed(
    () => choiceOf(this.hero()).way !== 'role' && !this.hero().weapon,
  );

  protected readonly fault = computed(() =>
    this.reported()
      .map((error) => error.message)
      .join(' '),
  );
  /** The ids of what is said about the choice. */
  protected readonly described = computed(() => {
    const id = this.hero().id;
    const ids = [this.fault() && `weapon-fault-${id}`, this.hint() && `weapon-hint-${id}`];
    return ids.filter(Boolean).join(' ') || null;
  });

  protected choose(weapon: string): void {
    this.changed.emit({ weapon: weapon || undefined });
  }
}
