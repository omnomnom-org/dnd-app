import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { choiceOf } from '../core/party/party-scores';
import { Hero, classOf } from '../core/party/party.model';

/** The weapon of one character, in its card. */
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

  /** Set once another class cannot use the weapon, and until one is named again. */
  protected readonly dropped = linkedSignal<Hero, string>({
    source: () => this.hero(),
    computation: (hero, previous) => {
      if (!previous || hero.weapon) return '';
      const { classSlug, weapon } = previous.source;
      if (classSlug === hero.classSlug) return previous.value;
      if (!weapon) return '';
      const { name, weapons } = classOf(hero.classSlug);
      const who = name.toLowerCase();
      return weapons
        ? `A ${who} cannot use the ${weapon}, so the weapon is chosen by the role again.`
        : `The weapon of a ${who} is chosen by the role, so the ${weapon} is no longer picked.`;
    },
  });

  protected choose(weapon: string): void {
    this.changed.emit({ weapon: weapon || undefined });
  }
}
