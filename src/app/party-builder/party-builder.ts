import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { findProblem } from '../core/party/party-request';
import { addHero, copyHero, fillParty, withClass } from '../core/party/party-roster';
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
import { EmptyState } from '../shared/empty-state/empty-state';
import { Icon } from '../shared/icon/icon';
import { FightPicker } from './fight-picker';
import { FightResult, Played } from './fight-result';
import { HeroCard } from './hero-card';

@Component({
  selector: 'app-party-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Icon, FightPicker, FightResult, HeroCard],
  templateUrl: './party-builder.html',
  styleUrl: './party-builder.scss',
})
export class PartyBuilder {
  private readonly service = inject(PartyService);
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
  private readonly problem = signal<string | null>(null);

  protected readonly full = computed(() => this.heroes().length >= MAX_PARTY);

  // Errors about the monsters stand at the fight, all others above the cards.
  private readonly refused = computed(() => {
    const failure = this.state()?.failure;
    if (failure?.kind !== 'refused') return [];
    return failure.errors.length ? failure.errors : [{ field: '', message: failure.message }];
  });
  protected readonly fightErrors = computed(() =>
    this.refused()
      .filter((error) => error.field.startsWith('enemies'))
      .map((error) => error.message),
  );
  protected readonly partyErrors = computed(() => {
    const own = this.problem();
    const theirs = this.refused()
      .filter((error) => !error.field.startsWith('enemies'))
      .map((error) => error.message);
    return own ? [own, ...theirs] : theirs;
  });

  private readonly errorBox = viewChild<ElementRef<HTMLElement>>('errorBox');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.run?.unsubscribe());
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
    this.heroes.update((heroes) => heroes.map((h) => (h.id === hero.id ? { ...h, ...change } : h)));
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

  protected play(): void {
    const heroes = this.heroes();
    const fight = fightOf(this.fight());
    const problem = findProblem(heroes, fight);
    this.problem.set(problem);
    if (problem) {
      this.showErrors();
      return;
    }
    this.start({ heroes, fight });
  }

  /** The same fight again, as it was asked. */
  protected retry(): void {
    const played = this.played();
    if (played) this.start(played);
  }

  protected cancel(): void {
    this.run?.unsubscribe();
    this.state.update((state) =>
      state?.result ? { ...state, playing: false, waking: false, wait: null } : null,
    );
  }

  private start(played: Played): void {
    this.run?.unsubscribe();
    this.problem.set(null);
    this.played.set(played);
    this.run = this.service.play(played.heroes, played.fight).subscribe((state) => {
      this.state.set(state);
      if (state.failure?.kind === 'refused' && !state.result) this.showErrors();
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

  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  private showErrors(): void {
    afterNextRender(() => this.errorBox()?.nativeElement.focus(), { injector: this.injector });
  }
}
