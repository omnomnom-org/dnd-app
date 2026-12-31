import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  CLASSES,
  Hero,
  MAX_LEVEL,
  MIN_LEVEL,
  NAME_MAX,
  PartyRole,
  ROLE_NAMES,
  clampWhole,
  classOf,
  wholeIn,
} from '../core/party/party.model';
import { FieldError } from '../core/party/party-errors';
import { Icon } from '../shared/icon/icon';
import { ScoreChoice } from './score-choice';
import { SpellChoice } from './spell-choice';
import { WeaponChoice } from './weapon-choice';

@Component({
  selector: 'app-hero-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ScoreChoice, SpellChoice, WeaponChoice],
  templateUrl: './hero-card.html',
  styleUrl: './hero-card.scss',
})
export class HeroCard {
  readonly hero = input.required<Hero>();
  readonly reported = input<readonly FieldError[]>([]);
  readonly open = input(false);
  readonly full = input(false);

  readonly changed = output<Partial<Hero>>();
  readonly classChanged = output<string>();
  readonly openChange = output<boolean>();
  readonly copied = output();
  readonly filled = output();
  readonly removed = output();

  protected readonly classes = CLASSES;
  protected readonly roleNames = ROLE_NAMES;
  protected readonly nameMax = NAME_MAX;
  protected readonly minLevel = MIN_LEVEL;
  protected readonly maxLevel = MAX_LEVEL;
  protected readonly heroClass = computed(() => classOf(this.hero().classSlug));

  protected setRole(role: string): void {
    this.changed.emit({ role: role as PartyRole });
  }

  protected typeLevel(raw: string): void {
    const level = wholeIn(raw, MIN_LEVEL, MAX_LEVEL);
    if (level !== null) this.changed.emit({ level });
  }

  protected leaveLevel(field: HTMLInputElement): void {
    const level = clampWhole(field.value, MIN_LEVEL, MAX_LEVEL, this.hero().level);
    field.value = String(level);
    this.changed.emit({ level });
  }
}
