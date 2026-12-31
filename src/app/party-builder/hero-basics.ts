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
import { FieldError, memberPath } from '../core/party/party-errors';
import { OTHER_FAULTS } from './hero-parts';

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
  /** Why the last fight was not played, where it is about one of these. */
  readonly reported = input<readonly FieldError[]>([]);

  readonly changed = output<Partial<Hero>>();
  readonly classChanged = output<string>();

  protected readonly classes = CLASSES;
  protected readonly levels = LEVELS;
  protected readonly roleNames = ROLE_NAMES;
  protected readonly nameMax = NAME_MAX;
  protected readonly roles = computed(() => classOf(this.hero().classSlug).roles);
  protected readonly otherFaults = OTHER_FAULTS;
  /** What is wrong, by the field that says it; `other` has no field of its own here. */
  protected readonly faults = computed(() => {
    const faults = { name: '', level: '', role: '', classSlug: '', other: [] as string[] };
    for (const { field, message } of this.reported()) {
      const path = memberPath(field);
      if (path === 'name' || path === 'level' || path === 'role') faults[path] = message;
      else if (path === 'classSlug' || path === 'type') faults.classSlug = message;
      else faults.other.push(message);
    }
    if (!this.hero().name.trim()) faults.name = 'Every character needs a name.';
    return faults;
  });

  protected setRole(role: PartyRole): void {
    this.changed.emit({ role });
  }
}
