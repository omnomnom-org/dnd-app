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
import { FeatLists } from '../core/party/feat-lists';
import { ItemLists } from '../core/party/item-lists';
import { SpeciesLists } from '../core/party/species-lists';
import { sameReason } from '../core/party/party-errors';
import { castsSpells } from '../core/party/party-spells';
import { ABILITIES, Hero, ROLE_NAMES, classOf } from '../core/party/party.model';
import { SpellLists } from '../core/party/spell-lists';
import { Icon } from '../shared/icon/icon';
import { EditAt, HERO_PARTS, Issue, PartReason, injectKnow, partsOf } from './hero-parts';
import { called } from './old-result';

/** How long a level has to stand before its list is asked for: "1" may become "12". */
export const LEVEL_DELAY_MS = 800;

/** What a fight said of a character, as numbers. */
export interface CardNumbers {
  hp: number | null;
  ac: number | null;
  /** Strength to Charisma. */
  scores: number[] | null;
}

/** A card shows no more problems than this while closed. */
const PROBLEMS_SHOWN = 2;

// A part's own issues, then what else was said of it and is not said already.
function withReasons(issues: Issue[], reasons: readonly PartReason[]): Issue[] {
  const more = reasons
    .filter(({ text }) => !issues.some((issue) => sameReason(issue.text, text)))
    .map(({ text, field }) => ({ text, field, blocks: true }));
  return [...issues, ...more];
}

/** One character: who they are, what is theirs, and, opened, a row for each part. */
@Component({
  selector: 'app-hero-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './hero-card.html',
  styleUrl: './hero-card.scss',
})
export class HeroCard {
  private readonly lists = inject(SpellLists);
  private readonly featLists = inject(FeatLists);
  private readonly itemLists = inject(ItemLists);
  private readonly speciesLists = inject(SpeciesLists);
  private readonly know = injectKnow();
  private readonly parts = inject(HERO_PARTS);

  readonly hero = input.required<Hero>();
  readonly open = input(false);
  readonly full = input(false);
  /** First or last of the party: no further in that direction. */
  readonly first = input(false);
  readonly last = input(false);
  readonly numbers = input<CardNumbers | null>(null);
  /** The numbers are from before a change to this character. */
  readonly old = input(false);
  /** The simulator's sentence on how fully the character is played. */
  readonly summary = input('');
  /** The result on the page says what this character did. */
  readonly story = input(false);
  /** Why the last fight was not played, where it is about this character. */
  readonly errors = input<readonly PartReason[]>([]);

  readonly openChange = output<boolean>();
  /** A row or a problem was taken: the editor opens on that part, or at that control. */
  readonly edit = output<EditAt>();
  readonly copied = output();
  readonly filled = output();
  readonly removed = output();
  readonly moved = output<-1 | 1>();
  readonly storyWanted = output();

  protected readonly abilities = ABILITIES.map((a) => ({ ...a, short: a.key.toUpperCase() }));
  protected readonly name = computed(() => called(this.hero()));
  protected readonly heroClass = computed(() => classOf(this.hero().classSlug));
  protected readonly role = computed(() => ROLE_NAMES[this.hero().role].toLowerCase());

  protected readonly rows = computed(() => {
    const hero = this.hero();
    return partsOf(this.parts, hero).map((part) => ({
      id: part.id,
      title: part.title,
      line: part.line(hero, this.know),
      issues: withReasons(
        part.issues(hero, this.know),
        this.errors().filter((error) => error.part === part.id),
      ),
      notPlayed: part.notPlayed?.(hero, this.know),
    }));
  });

  protected readonly yours = computed(() =>
    this.rows()
      .filter((row) => row.line.yours)
      .map((row) => row.line.short ?? row.line.text)
      .join(', '),
  );
  protected readonly problems = computed(() =>
    this.rows()
      .flatMap((row) =>
        row.issues.map((issue) => ({ ...issue, part: row.id, title: row.title.toLowerCase() })),
      )
      .slice(0, PROBLEMS_SHOWN),
  );

  private readonly classSlug = computed(() => this.hero().classSlug);
  private readonly level = computed(() => this.hero().level);
  private readonly settled = signal<number | null>(null);
  // Somebody who picked spells has them checked against the list, open or not.
  private readonly picked = computed(() => castsSpells(this.classSlug()) && !!this.hero().spells);
  // A background or feats are named by their list, open or not.
  private readonly named = computed(() => !!this.hero().background || !!this.hero().feats);
  // Magic items too: their list says which of them a fight can use.
  private readonly equipped = computed(() => !!this.hero().items);

  // A species is named by its list, which also says whether a choice is missing.
  private readonly born = computed(() => !!this.hero().species);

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
    effect(() => {
      if (this.named()) this.featLists.want(this.classSlug(), this.settled() ?? this.level());
    });
    effect(() => {
      if (this.equipped()) this.itemLists.want(this.classSlug(), this.settled() ?? this.level());
    });
    effect(() => {
      if (this.born()) this.speciesLists.want(this.classSlug(), this.settled() ?? this.level());
    });
  }
}
