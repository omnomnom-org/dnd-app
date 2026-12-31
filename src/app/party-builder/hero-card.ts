import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { castsSpells } from '../core/party/party-spells';
import { Hero, ROLE_NAMES, classOf } from '../core/party/party.model';
import { SpellLists } from '../core/party/spell-lists';
import { Icon } from '../shared/icon/icon';
import { HERO_PARTS, PartId, partsOf } from './hero-parts';

/** How long a level has to stand before its list is asked for: "1" may become "12". */
export const LEVEL_DELAY_MS = 800;

/** One character: who they are, and, opened, a row for each part. */
@Component({
  selector: 'app-hero-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './hero-card.html',
  styleUrl: './hero-card.scss',
})
export class HeroCard {
  private readonly lists = inject(SpellLists);
  private readonly parts = inject(HERO_PARTS);

  readonly hero = input.required<Hero>();
  readonly open = input(false);
  readonly full = input(false);

  readonly openChange = output<boolean>();
  /** A row was taken: the editor opens on that part. */
  readonly edit = output<PartId>();
  readonly copied = output();
  readonly filled = output();
  readonly removed = output();

  protected readonly heroClass = computed(() => classOf(this.hero().classSlug));
  protected readonly role = computed(() => ROLE_NAMES[this.hero().role].toLowerCase());

  protected readonly rows = computed(() => {
    const hero = this.hero();
    return partsOf(this.parts, hero).map((part) => ({
      id: part.id,
      title: part.title,
      line: part.line(hero, this.lists),
      issues: part.issues(hero, this.lists),
      notPlayed: part.notPlayed?.(hero, this.lists),
    }));
  });

  private readonly classSlug = computed(() => this.hero().classSlug);
  private readonly level = computed(() => this.hero().level);
  private readonly settled = signal<number | null>(null);
  // Somebody who picked spells has them checked against the list, open or not.
  private readonly picked = computed(() => castsSpells(this.classSlug()) && !!this.hero().spells);

  constructor() {
    effect((onCleanup) => {
      const level = this.level();
      if (untracked(this.settled) === null) {
        this.settled.set(level);
        return;
      }
      const timer = setTimeout(() => this.settled.set(level), LEVEL_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      if (this.picked()) this.lists.want(this.classSlug(), this.settled() ?? this.level());
    });
  }
}
