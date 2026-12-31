import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { FieldError, aboutFight } from '../core/party/party-errors';
import { sameHero } from '../core/party/party-draft';
import { withUsedItems } from '../core/party/party-items';
import { fightProblem, findProblem } from '../core/party/party-request';
import {
  ItemReport,
  MemberResult,
  Opponent,
  PartyResult,
  chanceOf,
} from '../core/party/party-result';
import { scoreProblem } from '../core/party/party-scores';
import { sentHeroes } from '../core/party/party-spells';
import { Hero, fightOf } from '../core/party/party.model';
import { PartyService, PlayState } from '../core/party/party.service';
import { Played } from './fight-result';
import { CardNumbers } from './hero-card';
import { HERO_PARTS, PartId, PartReason, injectKnow } from './hero-parts';
import { Asked, oldSentence } from './old-result';
import { Change, PartyEditing } from './party-editing';
import {
  Held,
  Reason,
  ReasonAt,
  Rules,
  blockingReasons,
  heldReasons,
  playedAs,
  refusedReasons,
} from './party-reasons';

const NOT_SAID: ItemReport[] = [];
const NO_REASONS: PartReason[] = [];

/** What a fight said of one character, and who they were when it was asked for. */
interface Fought {
  asked: Hero;
  numbers: CardNumbers;
  summary: string;
  items: ItemReport[];
}

/** A fight that ended with a result: what it was asked for, and whom it set against them. */
export interface LastFight {
  asked: Asked;
  enemies: readonly Opponent[];
}

/** One word of the simulator on the fight that is under way. */
export interface PlayNews {
  state: PlayState;
  /** True once for each fight: with the first word that brings a result. */
  arrived: boolean;
}

/**
 * The fights of the party that `PartyEditing` holds: what was asked for, what came
 * back, and why a fight was not played. It knows nothing of the page's elements.
 */
@Injectable()
export class PartyPlay {
  private readonly service = inject(PartyService);
  private readonly editing = inject(PartyEditing);
  private readonly rules: Rules = { parts: inject(HERO_PARTS), know: injectKnow() };
  private run: Subscription | null = null;
  private readonly told = new Subject<PlayNews>();
  /**
   * Said at once, not by a signal: who listens can still ask where the focus is,
   * before the page is redrawn.
   */
  readonly news = this.told.asObservable();

  private readonly state = signal<PlayState | null>(null);
  private readonly sent = signal<Played | null>(null);
  private readonly held = signal<Held | null>(null);
  private readonly asked = signal<Asked | null>(null);
  // What the result on the page was asked for; "Try again" asks for the same.
  private readonly resultOf = signal<Asked | null>(null);
  // By id, from the last fight that came back: it stays while the next one is played.
  private readonly fought = signal<ReadonlyMap<number, Fought>>(new Map());
  private readonly percentageBefore = signal<number | null>(null);
  private readonly waiting = signal(false);
  private readonly ended = signal<LastFight | null>(null);
  /** The last fight that ended with a result. */
  readonly lastFight = this.ended.asReadonly();
  // The last change as it was when the fight ended; undefined while none has.
  private readonly changeAtEnd = signal<Change | null | undefined>(undefined);

  /** The party and the fight as they were sent. */
  readonly played = this.sent.asReadonly();
  /** The percentage of the result that the newest one replaces. */
  readonly before = this.percentageBefore.asReadonly();
  /** A fight has ended, with a result or without an answer, and that has not been looked at. */
  readonly unseen = this.waiting.asReadonly();

  // Why the last Play was not played. An error goes away when what it is about changes.
  private readonly errors = computed<Reason[]>(() => {
    const asked = this.asked();
    if (!asked) return [];
    const heroes = this.editing.heroes();
    const now = {
      heroes,
      sameParty: heroes === asked.heroes,
      sameFight: this.editing.fight() === asked.fight,
    };
    const held = this.held();
    if (held) return heldReasons(held, now, this.rules);
    const sent = this.played()?.heroes;
    return refusedReasons(this.state()?.failure, asked, now, sent, this.rules);
  });
  // What is said of each character, for the card and for the editor.
  private readonly reasonsOf = computed(() => {
    const byHero = new Map<number, ReasonAt[]>();
    for (const { at } of this.errors()) {
      if (at) byHero.set(at.id, [...(byHero.get(at.id) ?? []), at]);
    }
    return byHero;
  });
  private readonly cardReasons = computed(
    () =>
      new Map<number, PartReason[]>(
        [...this.reasonsOf()].map(([id, reasons]) => [
          id,
          reasons.map(({ part, control, said }) => ({ part, field: control, text: said })),
        ]),
      ),
  );
  readonly fightErrors = computed(() =>
    this.errors()
      .filter((error) => aboutFight(error.field))
      .map((error) => error.message),
  );
  readonly partyReasons = computed(() => this.errors().filter((error) => !aboutFight(error.field)));

  // A refusal whose reason is gone leaves nothing to say about that fight.
  readonly shown = computed(() => {
    const state = this.state();
    const gone = state?.failure?.kind === 'refused' && !state.result && !this.errors().length;
    return gone ? null : state;
  });
  readonly playing = computed(() => !!this.state()?.playing);
  /** The sentence that says the result is from before a change; '' while it is not. */
  readonly old = computed(() => {
    const of = this.resultOf();
    if (!of || !this.state()?.result) return '';
    return oldSentence(of, { heroes: this.editing.heroes(), fight: this.editing.fight() });
  });
  /** How the last fight ended, while nothing has been changed after it. */
  readonly justEnded = computed(() =>
    this.changeAtEnd() === this.editing.last() ? this.shown() : null,
  );
  /** How many things of the party stand in the way of a fight, as far as the page knows. */
  readonly toSettle = computed(() => {
    const own = this.editing.heroes().flatMap((hero) => blockingReasons(hero, this.rules));
    // One reason said twice counts once; two characters of one name are two.
    const all = [...own, ...this.partyReasons()];
    return new Set(all.map(({ at, message }) => `${at?.id} ${message}`)).size;
  });
  readonly playLabel = computed(() =>
    this.state()?.result || this.before() !== null ? 'Play again' : 'Play',
  );
  /** No card has numbers yet. */
  readonly unfought = computed(() => {
    const heroes = this.editing.heroes();
    return !!heroes.length && !heroes.some((hero) => this.numbersOf(hero));
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.run?.unsubscribe());
  }

  reasonsAt(hero: Hero): PartReason[] {
    return this.cardReasons().get(hero.id) ?? NO_REASONS;
  }

  /**
   * What the fields of one part of the editor are told. `stuck` is the character
   * as they were when somebody was sent to a field of theirs.
   */
  reportedAt(hero: Hero, { part, stuck }: { part: PartId; stuck?: Hero }): FieldError[] {
    const reported = (this.reasonsOf().get(hero.id) ?? [])
      .filter((reason) => reason.part === part && reason.reported)
      .map((reason) => reason.reported!);
    // The scores are judged without being asked where somebody is sent to set them right:
    // until the character changes, as a refused Play leaves them.
    const held = !!this.held()?.theirs.has(hero.id) && !!this.asked()?.heroes.includes(hero);
    const judged = part === 'scores' && (held || stuck === hero);
    const problem = judged ? scoreProblem([hero]) : null;
    return problem ? [...reported, problem] : reported;
  }

  /** A card's numbers. They come from here alone, so that one day they can come without a fight. */
  numbersOf(hero: Hero): CardNumbers | null {
    return this.fought().get(hero.id)?.numbers ?? null;
  }

  isOld(hero: Hero): boolean {
    const asked = this.fought().get(hero.id)?.asked;
    return !!asked && !sameHero(hero, asked);
  }

  summaryOf(hero: Hero): string {
    return this.fought().get(hero.id)?.summary ?? '';
  }

  /** The result on the page says what this character did. */
  toldOf(hero: Hero): boolean {
    return !!this.shown()?.result && this.fought().has(hero.id);
  }

  /** What the last fight said of a character's items, while they are as they were. */
  itemsSaidOf(hero: Hero): ItemReport[] {
    if (this.isOld(hero)) return NOT_SAID;
    return this.fought().get(hero.id)?.items ?? NOT_SAID;
  }

  /** The numbers and the result know characters by id, so such an id is not given again. */
  takenId(): number {
    const asked = this.resultOf()?.heroes ?? [];
    return Math.max(0, ...this.fought().keys(), ...asked.map((hero) => hero.id));
  }

  /** False where the page holds the fight back: the reasons then say why. */
  play(): boolean {
    const heroes = this.editing.heroes();
    const settings = this.editing.fight();
    const fight = fightOf(settings);
    const theirs = heroes.filter((hero) => blockingReasons(hero, this.rules).length);
    // What is wrong with a character is listed already; the fight is checked all the same.
    const problem = theirs.length ? fightProblem(fight) : findProblem(heroes, fight);
    if (theirs.length || problem) {
      const others = problem ? [problem] : [];
      this.held.set({ theirs: new Set(theirs.map((hero) => hero.id)), others });
      this.asked.set({ heroes, fight: settings });
      return false;
    }
    this.keepPercentage();
    const asked = { heroes, fight: settings };
    this.resultOf.set(asked);
    const { know } = this.rules;
    const sent = withUsedItems(
      sentHeroes(
        heroes.map((hero) => playedAs(hero, know)),
        know.listOf,
      ),
      know.items.listOf,
    );
    this.start({ heroes: sent, fight }, asked);
    return true;
  }

  /** The same fight again, as it was asked. False where there was none. */
  retry(): boolean {
    const played = this.played();
    if (!played) return false;
    // A refusal is about the characters as they were then, not as they may be now.
    this.start(played, this.resultOf()!);
    return true;
  }

  cancel(): void {
    this.run?.unsubscribe();
    this.state.update(
      (state) => state && { ...state, playing: false, waking: false, wait: null, cancelled: true },
    );
    this.changeAtEnd.set(this.editing.last());
    // The fights it had played are its result: they are there to be seen.
    const result = this.state()?.result;
    if (result) {
      this.waiting.set(true);
      this.keepLast(this.resultOf()!, result);
    }
  }

  /**
   * What stood in the way of a fight is not said again to somebody who comes back: the next
   * Play finds it anew. A fight that is still under way can yet be refused.
   */
  forgetReasons(): void {
    if (this.playing()) return;
    this.held.set(null);
    this.asked.set(null);
  }

  /** The result is in front of the visitor. */
  look(): void {
    this.waiting.set(false);
  }

  private keepPercentage(): void {
    const result = this.state()?.result;
    if (result) this.percentageBefore.set(chanceOf(result.wins, result.runs).point);
  }

  private start(played: Played, asked: Asked): void {
    this.run?.unsubscribe();
    this.held.set(null);
    this.asked.set(asked);
    this.sent.set(played);
    this.waiting.set(false);
    this.changeAtEnd.set(undefined);
    let answered = false;
    this.run = this.service.play(played.heroes, played.fight).subscribe((state) => {
      const arrived = !answered && !!state.result;
      answered ||= arrived;
      this.state.set(state);
      if (state.result) this.keepFought(state.result.members);
      if (!state.playing) {
        this.changeAtEnd.set(this.editing.last());
        // A refusal has no more to show than its reasons, which stand on every sub-page.
        if (state.result || state.failure?.kind !== 'refused') this.waiting.set(true);
        if (state.result) this.keepLast(asked, state.result);
      }
      this.told.next({ state, arrived });
    });
  }

  private keepLast(asked: Asked, { fight }: PartyResult): void {
    this.ended.set({ asked, enemies: fight.enemies });
  }

  // The simulator counts the party by place, as it was when the fight was asked for.
  private keepFought(members: readonly MemberResult[]): void {
    const heroes = this.resultOf()!.heroes;
    this.fought.set(
      new Map(
        members.slice(0, heroes.length).map((member, i) => {
          const { maxHp: hp, ac, scores, summary, items } = member;
          const numbers = { hp, ac, scores };
          return [heroes[i].id, { asked: heroes[i], numbers, summary, items }];
        }),
      ),
    );
  }
}
