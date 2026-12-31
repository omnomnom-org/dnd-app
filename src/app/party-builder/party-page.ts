import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  linkedSignal,
} from '@angular/core';
import { addHero, copyHero, fillParty, moveHero } from '../core/party/party-roster';
import {
  CLASSES,
  DEFAULT_LEVEL,
  Hero,
  MAX_LEVEL,
  MAX_PARTY,
  MIN_LEVEL,
  clampWhole,
  wholeIn,
} from '../core/party/party.model';
import { PartyService } from '../core/party/party.service';
import { EmptyState } from '../shared/empty-state/empty-state';
import { Icon } from '../shared/icon/icon';
import { HeroCard } from './hero-card';
import { holdInPlace } from './keep-above-bar';
import { called } from './old-result';
import { PartyEditing } from './party-editing';
import { PartyPlay } from './party-play';
import { SimDesk } from './sim-desk';

/** The first sub-page of the Encounter Simulator: who is in the party. */
@Component({
  selector: 'app-party-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Icon, HeroCard],
  templateUrl: './party-page.html',
  styleUrl: './party-page.scss',
})
export class PartyPage {
  private readonly service = inject(PartyService);
  protected readonly editing = inject(PartyEditing);
  protected readonly plays = inject(PartyPlay);
  protected readonly desk = inject(SimDesk);
  private readonly injector = inject(Injector);

  protected readonly classes = CLASSES;
  protected readonly maxParty = MAX_PARTY;
  protected readonly minLevel = MIN_LEVEL;
  protected readonly maxLevel = MAX_LEVEL;
  protected readonly heroes = this.editing.heroes;
  private readonly level = this.editing.level;

  protected readonly full = computed(() => this.heroes().length >= MAX_PARTY);
  // A party that is full, however it got there, closes the classes for good.
  private readonly choosing = linkedSignal<boolean, boolean>({
    source: this.full,
    computation: (full, before) => !full && !!before?.value,
  });
  /** Whether the class buttons are shown; with no character yet they always are. */
  protected readonly classesOpen = computed(
    () => !this.heroes().length || (this.choosing() && !this.full()),
  );
  protected readonly commonLevel = computed(() => {
    const [first, ...rest] = this.heroes().map((hero) => hero.level);
    return first !== undefined && rest.every((level) => level === first) ? first : null;
  });

  protected startChoosing(): void {
    this.service.warmUp();
    this.choosing.update((open) => !open);
  }

  protected add(classSlug: string, pressed: EventTarget | null): void {
    const heroes = addHero(this.heroes(), classSlug, this.level(), this.plays.takenId());
    const added = heroes.at(-1)!;
    const full = heroes.length === MAX_PARTY;
    this.service.warmUp();
    // The new card stands above the classes: the pressed one is held where it is, so that
    // the next tap on the same spot adds another one.
    if (!full) holdInPlace(pressed, this.injector);
    this.desk.change(this.addedText(added, heroes), { heroes }, { heroId: added.id });
    // The choice stays, and the focus on the class, for the next one.
    this.choosing.set(!full);
    if (full) this.desk.focus('#party-title');
  }

  protected copy(hero: Hero): void {
    const heroes = copyHero(this.heroes(), hero, this.plays.takenId());
    const added = heroes.at(-1)!;
    this.desk.change(this.addedText(added, heroes), { heroes }, { heroId: added.id });
    this.open(added.id);
  }

  protected fill(hero: Hero): void {
    const heroes = fillParty(this.heroes(), hero, this.plays.takenId());
    const added = heroes.length - this.heroes().length;
    const copies = added === 1 ? '1 copy is' : `${added} copies are`;
    this.desk.change(`${copies} added. ${heroes.length} of ${MAX_PARTY}.`, { heroes });
    this.focusCard(hero.id);
  }

  protected remove(hero: Hero): void {
    const index = this.heroes().findIndex((h) => h.id === hero.id);
    const heroes = this.heroes().filter((h) => h.id !== hero.id);
    this.desk.change(`${called(hero)} is removed.`, { heroes });
    const next = heroes[Math.min(index, heroes.length - 1)];
    if (next) this.focusCard(next.id);
    else this.focusClasses();
  }

  protected move(hero: Hero, by: -1 | 1): void {
    const heroes = moveHero(this.heroes(), hero, by);
    const place = heroes.findIndex((h) => h.id === hero.id);
    if (heroes[place] === this.heroes()[place]) {
      this.desk.say(`${called(hero)} is ${by < 0 ? 'first' : 'last'} already.`);
      return;
    }
    const text = `${called(hero)} is now number ${place + 1} of ${heroes.length}.`;
    this.desk.change(text, { heroes }, { heroId: hero.id });
    // The card moves in the page, and the button loses the focus on the way.
    this.desk.focus(`[data-hero="${hero.id}"] .card__${by < 0 ? 'up' : 'down'}`);
  }

  protected seeStory(hero: Hero): void {
    // Their name in the middle, so that what is said of them stands below it, clear of the bar.
    this.desk.open('results', () => this.desk.focus(`#did-${hero.id}`, true));
  }

  // A card that closes because another one opened must not close that one.
  protected toggled(hero: Hero, open: boolean): void {
    if (open) this.editing.openId.set(hero.id);
    else if (this.editing.openId() === hero.id) this.editing.openId.set(null);
  }

  protected typeLevel(raw: string): void {
    const level = wholeIn(raw, MIN_LEVEL, MAX_LEVEL);
    if (level !== null) this.setLevel(level);
  }

  protected leaveLevel(field: HTMLInputElement): void {
    const shown = this.commonLevel();
    if (!field.value.trim()) {
      field.value = String(shown ?? '');
      return;
    }
    const level = clampWhole(field.value, MIN_LEVEL, MAX_LEVEL, shown ?? this.level());
    field.value = String(level);
    if (level !== shown) this.setLevel(level);
  }

  /** From the highest level of the party, one up or down for everyone. */
  protected stepLevel(by: -1 | 1): void {
    const highest = Math.max(...this.heroes().map((hero) => hero.level));
    this.setLevel(Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, highest + by)));
  }

  protected startAfresh(): void {
    this.desk.change('The party is cleared.', { heroes: [], level: DEFAULT_LEVEL });
    this.editing.openId.set(null);
    this.focusClasses();
  }

  private setLevel(level: number): void {
    const heroes = this.heroes().map((hero) => ({ ...hero, level }));
    this.desk.change(
      `The whole party is level ${level}.`,
      { level, heroes },
      { key: 'party-level' },
    );
  }

  private open(id: number): void {
    this.editing.openId.set(id);
    this.focusCard(id);
  }

  /** With nobody in the party there are only the classes. */
  private focusClasses(): void {
    this.desk.focus('.class-choice button');
  }

  private focusCard(id: number): void {
    this.desk.focus(`[data-hero="${id}"] .card__toggle`);
  }

  private addedText(added: Hero, heroes: readonly Hero[]): string {
    return `${added.name} is added. ${heroes.length} of ${MAX_PARTY}.`;
  }
}
