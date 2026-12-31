import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import {
  FieldError,
  aboutFight,
  memberErrorText,
  memberIndex,
  spellAt,
} from '../core/party/party-errors';
import { findProblem } from '../core/party/party-request';
import { addHero, copyHero, fillParty, withClass } from '../core/party/party-roster';
import { abilityAt, withChange } from '../core/party/party-scores';
import { sentHeroes, spellProblem } from '../core/party/party-spells';
import {
  CLASSES,
  DEFAULT_FIGHT,
  DEFAULT_LEVEL,
  FightSettings,
  Hero,
  MAX_LEVEL,
  MAX_PARTY,
  MIN_LEVEL,
  clampWhole,
  fightOf,
  wholeIn,
} from '../core/party/party.model';
import { PartyService, PlayState } from '../core/party/party.service';
import { SpellLists } from '../core/party/spell-lists';
import { EmptyState } from '../shared/empty-state/empty-state';
import { Icon } from '../shared/icon/icon';
import { FightPicker } from './fight-picker';
import { FightResult, Played } from './fight-result';
import { focusAfterRender } from './focus-after-render';
import { HeroCard } from './hero-card';

const NOTHING: FieldError[] = [];

/** A reason on the page; `at` says whose it is and how it came. */
interface Reason extends FieldError {
  at?: { id: number; message: string };
}

/** The form as it was when Play was last tapped. */
interface Asked {
  heroes: readonly Hero[];
  fight: FightSettings;
}

@Component({
  selector: 'app-party-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Icon, FightPicker, FightResult, HeroCard],
  templateUrl: './party-builder.html',
  styleUrl: './party-builder.scss',
})
export class PartyBuilder {
  private readonly service = inject(PartyService);
  private readonly spells = inject(SpellLists);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private run: Subscription | null = null;

  protected readonly classes = CLASSES;
  protected readonly maxParty = MAX_PARTY;
  protected readonly minLevel = MIN_LEVEL;
  protected readonly maxLevel = MAX_LEVEL;

  protected readonly heroes = signal<Hero[]>([]);
  protected readonly level = signal(DEFAULT_LEVEL);
  protected readonly openId = signal<number | null>(null);
  protected readonly choosing = signal(false);
  protected readonly fight = signal<FightSettings>(DEFAULT_FIGHT);
  protected readonly state = signal<PlayState | null>(null);
  protected readonly played = signal<Played | null>(null);
  private readonly problem = signal<FieldError | null>(null);
  private readonly asked = signal<Asked | null>(null);

  protected readonly full = computed(() => this.heroes().length >= MAX_PARTY);

  // Why the last Play was not played. An error goes away when what it is about changes.
  private readonly errors = computed<Reason[]>(() => {
    const asked = this.asked();
    if (!asked) return [];
    const problem = this.problem();
    const failure = this.state()?.failure;
    let errors: FieldError[] = problem ? [problem] : [];
    if (!problem && failure?.kind === 'refused') {
      errors = failure.errors.length ? failure.errors : [{ field: '', message: failure.message }];
    }
    const heroes = this.heroes();
    const sameParty = heroes === asked.heroes;
    const sameFight = this.fight() === asked.fight;
    return errors.flatMap((error) => {
      const { field, message } = error;
      if (aboutFight(field)) return sameFight ? [error] : [];
      const index = memberIndex(field);
      // The simulator numbers the party it was sent, which "Try again" keeps.
      // The page's own reasons number the party as it was asked.
      const numbered = problem ? asked.heroes : this.played()?.heroes;
      const sent = index === null ? undefined : numbered?.[index];
      if (!sent) return sameParty && (field !== '' || sameFight) ? [error] : [];
      const before = asked.heroes.find((hero) => hero.id === sent.id);
      return before && heroes.includes(before)
        ? [{ field, message: this.errorText(error, sent), at: { id: sent.id, message } }]
        : [];
    });
  });
  // What is reported about each character, in the words it came in, for the fields it names.
  private readonly reported = computed(() => {
    const byHero = new Map<number, FieldError[]>();
    for (const { field, at } of this.errors()) {
      if (at) byHero.set(at.id, [...(byHero.get(at.id) ?? []), { field, message: at.message }]);
    }
    return byHero;
  });
  protected readonly fightErrors = computed(() =>
    this.errors()
      .filter((error) => aboutFight(error.field))
      .map((error) => error.message),
  );
  protected readonly partyErrors = computed(() =>
    this.errors()
      .filter((error) => !aboutFight(error.field))
      .map((error) => error.message),
  );

  // A refusal whose reason is gone leaves nothing to say about that fight.
  protected readonly shown = computed(() => {
    const state = this.state();
    const gone = state?.failure?.kind === 'refused' && !state.result && !this.errors().length;
    return gone ? null : state;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.run?.unsubscribe());
  }

  protected reportedAt(hero: Hero): FieldError[] {
    return this.reported().get(hero.id) ?? NOTHING;
  }

  protected startChoosing(): void {
    this.choosing.update((open) => !open);
    this.service.warmUp();
  }

  protected add(classSlug: string): void {
    this.heroes.update((heroes) => addHero(heroes, classSlug, this.level()));
    this.choosing.set(false);
    this.open(this.heroes().at(-1)!.id);
  }

  protected copy(hero: Hero): void {
    this.heroes.update((heroes) => copyHero(heroes, hero));
    this.open(this.heroes().at(-1)!.id);
  }

  protected fill(hero: Hero): void {
    this.heroes.update((heroes) => fillParty(heroes, hero));
    this.focusCard(hero.id);
  }

  protected remove(hero: Hero): void {
    const index = this.heroes().findIndex((h) => h.id === hero.id);
    this.heroes.update((heroes) => heroes.filter((h) => h.id !== hero.id));
    const next = this.heroes()[Math.min(index, this.heroes().length - 1)];
    if (next) this.focusCard(next.id);
    else this.focus('.add-hero');
  }

  protected change(hero: Hero, change: Partial<Hero>): void {
    this.heroes.update((heroes) =>
      heroes.map((h) => (h.id === hero.id ? withChange(h, change) : h)),
    );
  }

  protected changeClass(hero: Hero, classSlug: string): void {
    const current = this.heroes().find((h) => h.id === hero.id)!;
    this.change(hero, withClass(this.heroes(), current, classSlug));
  }

  // A card that closes because another one opened must not close that one.
  protected toggled(hero: Hero, open: boolean): void {
    if (open) this.openId.set(hero.id);
    else if (this.openId() === hero.id) this.openId.set(null);
  }

  protected typeLevel(raw: string): void {
    const level = wholeIn(raw, MIN_LEVEL, MAX_LEVEL);
    if (level !== null) this.setLevel(level);
  }

  protected leaveLevel(field: HTMLInputElement): void {
    const level = clampWhole(field.value, MIN_LEVEL, MAX_LEVEL, this.level());
    field.value = String(level);
    if (level !== this.level()) this.setLevel(level);
  }

  // What an error points at is named where its message does not: a spell or an ability.
  private errorText(error: FieldError, sent: Hero): string {
    const slug = spellAt(error.field, sent.spells);
    const spell = slug && (this.spells.spell(slug)?.name ?? slug);
    return memberErrorText(error, sent.name.trim(), spell ?? abilityAt(error.field));
  }

  protected play(): void {
    const heroes = this.heroes();
    const fight = fightOf(this.fight());
    const problem =
      findProblem(heroes, fight) ?? spellProblem(heroes, this.spells.listOf, this.spells.spell);
    if (problem) {
      this.problem.set(problem);
      this.asked.set({ heroes, fight: this.fight() });
      this.showErrors();
      return;
    }
    this.start({ heroes: sentHeroes(heroes, this.spells.listOf), fight });
  }

  /** The same fight again, as it was asked. */
  protected retry(): void {
    const played = this.played();
    if (!played) return;
    this.start(played);
    // "Try again" goes away with the failure it stood under.
    this.focusResult();
  }

  protected cancel(): void {
    this.run?.unsubscribe();
    this.state.update(
      (state) => state && { ...state, playing: false, waking: false, wait: null, cancelled: true },
    );
    this.focusResult();
  }

  private start(played: Played): void {
    this.run?.unsubscribe();
    this.problem.set(null);
    this.asked.set({ heroes: this.heroes(), fight: this.fight() });
    this.played.set(played);
    this.run = this.service.play(played.heroes, played.fight).subscribe((state) => {
      // Asked before the page is redrawn: "Cancel" goes away with the end of the play.
      const onCancel = !state.playing && !!document.activeElement?.matches('.progress__cancel');
      this.state.set(state);
      if (state.failure?.kind === 'refused' && !state.result) this.showErrors();
      else if (onCancel) this.focusResult();
    });
  }

  private setLevel(level: number): void {
    this.level.set(level);
    this.heroes.update((heroes) => heroes.map((hero) => ({ ...hero, level })));
  }

  private open(id: number): void {
    this.openId.set(id);
    this.focusCard(id);
  }

  private focusCard(id: number): void {
    this.focus(`[data-hero="${id}"] summary`);
  }

  private focusResult(): void {
    this.focus('.result-title');
  }

  // The box above the party comes first in the page, then the one at the fight.
  private showErrors(): void {
    this.focus('.errors');
  }

  private focus(selector: string): void {
    focusAfterRender(this.host, selector, this.injector);
  }
}
