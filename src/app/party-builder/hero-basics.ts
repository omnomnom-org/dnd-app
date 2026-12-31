import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  CLASSES,
  Hero,
  MAX_LEVEL,
  MIN_LEVEL,
  NAME_MAX,
  PartyRole,
  ROLE_NAMES,
  classOf,
} from '../core/party/party.model';

const LEVELS = Array.from({ length: MAX_LEVEL - MIN_LEVEL + 1 }, (_, i) => MIN_LEVEL + i);

/** Name, class, level and role of one character, in the editor. */
@Component({
  selector: 'app-hero-basics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero-basics.html',
  styleUrl: './hero-basics.scss',
})
export class HeroBasics {
  readonly hero = input.required<Hero>();

  readonly changed = output<Partial<Hero>>();
  readonly classChanged = output<string>();

  protected readonly classes = CLASSES;
  protected readonly levels = LEVELS;
  protected readonly roleNames = ROLE_NAMES;
  protected readonly nameMax = NAME_MAX;
  protected readonly roles = computed(() => classOf(this.hero().classSlug).roles);
  protected readonly unnamed = computed(() => !this.hero().name.trim());

  protected setRole(role: PartyRole): void {
    this.changed.emit({ role });
  }
}
