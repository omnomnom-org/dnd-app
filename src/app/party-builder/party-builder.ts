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
import { MemberResult, chanceOf } from '../core/party/party-result';
import { sameHero } from '../core/party/party-draft';
import { Subscription } from 'rxjs';
import {
  FieldError,
  aboutFight,
  memberErrorText,
  memberIndex,
  spellAt,
} from '../core/party/party-errors';
import { findProblem } from '../core/party/party-request';
import { addHero, copyHero, fillParty, moveHero, withClass } from '../core/party/party-roster';
import { abilityAt, withChange } from '../core/party/party-scores';
import { sentHeroes, spellProblem } from '../core/party/party-spells';
import {
  CLASSES,
  classOf,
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
import { PartyDraft } from '../core/party/party-draft';
import { PartyService, PlayState } from '../core/party/party.service';
import { SpellLists } from '../core/party/spell-lists';
import { EmptyState } from '../shared/empty-state/empty-state';
import { Icon } from '../shared/icon/icon';
import { FightPicker } from './fight-picker';
import { FightResult, Played } from './fight-result';
import { focusAfterRender } from './focus-after-render';
import { CardNumbers, HeroCard } from './hero-card';
import { HeroEditor } from './hero-editor';
import { HERO_PARTS, PartId, droppedWeapon } from './hero-parts';
import { Asked, called, oldSentence, readyText } from './old-result';
import { PartyBar } from './party-bar';
import { ChangeAt, PartyEditing } from './party-editing';

const NOTHING: FieldError[] = [];
const SPELLS_FORGOTTEN = 'The picked spells were for another class and are forgotten.';

/** A reason on the page; `at` says whose it is and how it came. */
interface Reason extends FieldError {
  at?: { id: number; message: string };
}

/** What a fight said of one character, and who they were when it was asked for. */
interface Fought {
  then: Hero;
  numbers: CardNumbers;
  summary: string;
}

@Component({
  selector: 'app-party-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Icon, FightPicker, FightResult, HeroCard, HeroEditor, PartyBar],
  templateUrl: './party-builder.html',
  styleUrl: './party-builder.scss',
  providers: [PartyEditing],
})
export class PartyBuilder {
  private readonly service = inject(PartyService);
  private readonly spells = inject(SpellLists);
  private readonly injector = inject(Injector);
  protected readonly editing = inject(PartyEditing);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly parts = inject(HERO_PARTS);
  private run: Subscription | null = null;

  protected readonly classes = CLASSES;
  protected readonly maxParty = MAX_PARTY;
  protected readonly minLevel = MIN_LEVEL;
  protected readonly maxLevel = MAX_LEVEL;

  protected readonly heroes = this.editing.heroes;
  protected readonly level = this.editing.level;
  protected readonly openId = signal<number | null>(null);
  /** What the editor is open on. */
  protected readonly editAt = signal<{ id: number; part: PartId } | null>(null);
  protected readonly edited = computed(() => {
    const at = this.editAt();
    return (at && this.heroes().find((hero) => hero.id === at.id)) ?? null;
  });
  protected readonly choosing = signal(false);
  protected readonly fight = this.editing.fight;
  /** What a screen reader is told about the last change. */
  protected readonly said = signal('');
  protected readonly state = signal<PlayState | null>(null);
  protected readonly played = signal<Played | null>(null);
  private readonly problem = signal<FieldError | null>(null);
  private readonly asked = signal<Asked | null>(null);
  // What the result on the page was asked for; "Try again" asks for the same.
  private readonly resultOf = signal<Asked | null>(null);
  // By id, from the last fight that came back: it stays while the next one is played.
  private readonly fought = signal<ReadonlyMap<number, Fought>>(new Map());
  /** No card has numbers yet. */
  protected readonly unfought = computed(
    () => !!this.heroes().length && !this.heroes().some((hero) => this.numbersOf(hero)),
  );
  /** The percentage of the result that the newest one replaces. */
  protected readonly before = signal<number | null>(null);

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

  protected readonly playing = computed(() => !!this.state()?.playing);
  protected readonly old = computed(() => {
    const of = this.resultOf();
    if (!of || !this.state()?.result) return '';
    return oldSentence(of, { heroes: this.heroes(), fight: this.fight() });
  });
  // A sentence that names nobody is read with the name of whose change it was.
  private readonly lastChange = computed(() => {
    const last = this.editing.last();
    if (!last) return '';
    const name = this.heroes()
      .find((hero) => hero.id === last.heroId)
      ?.name.trim();
    return name && !last.text.includes(name) ? `${name}: ${last.text}` : last.text;
  });
  /** The foot of the editor offers to undo what was done in the part it shows. */
  protected readonly lastHere = computed(() => {
    const last = this.editing.last();
    const at = this.editAt();
    return last && at && last.heroId === at.id && last.part === at.part ? this.lastChange() : '';
  });
  protected readonly barText = computed(() => {
    const last = this.lastChange();
    if (last) return last;
    if (this.old()) return 'The result is from before your changes.';
    return readyText(this.heroes(), this.fight());
  });
  protected readonly playLabel = computed(() =>
    this.state()?.result || this.before() !== null ? 'Play again' : 'Play',
  );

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
    const heroes = addHero(this.heroes(), classSlug, this.level(), this.takenId());
    const added = heroes.at(-1)!;
    this.change(this.addedText(added, heroes), { heroes }, { heroId: added.id });
    this.choosing.set(false);
    this.open(added.id);
  }

  protected copy(hero: Hero): void {
    const heroes = copyHero(this.heroes(), hero, this.takenId());
    const added = heroes.at(-1)!;
    this.change(this.addedText(added, heroes), { heroes }, { heroId: added.id });
    this.open(added.id);
  }

  protected fill(hero: Hero): void {
    const heroes = fillParty(this.heroes(), hero, this.takenId());
    const added = heroes.length - this.heroes().length;
    const copies = added === 1 ? '1 copy is' : `${added} copies are`;
    this.change(`${copies} added. ${heroes.length} of ${MAX_PARTY}.`, { heroes });
    this.focusCard(hero.id);
  }

  protected remove(hero: Hero): void {
    const index = this.heroes().findIndex((h) => h.id === hero.id);
    const heroes = this.heroes().filter((h) => h.id !== hero.id);
    this.change(`${called(hero)} is removed.`, { heroes });
    const next = heroes[Math.min(index, heroes.length - 1)];
    if (next) this.focusCard(next.id);
    else this.focus('.add-hero');
  }

  protected move(hero: Hero, by: -1 | 1): void {
    const heroes = moveHero(this.heroes(), hero, by);
    const place = heroes.findIndex((h) => h.id === hero.id);
    if (heroes[place] === this.heroes()[place]) {
      this.say(`${called(hero)} is ${by < 0 ? 'first' : 'last'} already.`);
      return;
    }
    const text = `${called(hero)} is now number ${place + 1} of ${heroes.length}.`;
    this.change(text, { heroes }, { heroId: hero.id });
    // The card moves in the page, and the button loses the focus on the way.
    this.focus(`[data-hero="${hero.id}"] .card__${by < 0 ? 'up' : 'down'}`);
  }

  /** A card's numbers. They come from here alone, so that one day they can come without a fight. */
  protected numbersOf(hero: Hero): CardNumbers | null {
    return this.fought().get(hero.id)?.numbers ?? null;
  }

  protected isOld(hero: Hero): boolean {
    const then = this.fought().get(hero.id)?.then;
    return !!then && !sameHero(hero, then);
  }

  protected summaryOf(hero: Hero): string {
    return this.fought().get(hero.id)?.summary ?? '';
  }

  /** The result on the page says what this character did. */
  protected toldOf(hero: Hero): boolean {
    return !!this.shown()?.result && this.fought().has(hero.id);
  }

  protected seeStory(hero: Hero): void {
    this.focus(`#did-${hero.id}`);
  }

  protected edit(hero: Hero, part: PartId): void {
    // The dialog has its own live region, which starts out silent.
    this.said.set('');
    this.editAt.set({ id: hero.id, part });
  }

  protected showPart(part: PartId): void {
    this.editAt.update((at) => at && { ...at, part });
  }

  protected closeEditor(): void {
    const at = this.editAt();
    if (!at) return;
    this.editAt.set(null);
    this.said.set('');
    const card = `[data-hero="${at.id}"]`;
    // The row it came from, or the card where that part is no longer one of theirs.
    this.focus([`${card} [data-part="${at.part}"]`, `${card} .card__toggle`]);
  }

  protected changeEdited(change: Partial<Hero>): void {
    const current = this.edited()!;
    const next = withChange(current, change);
    const part = this.parts.find((p) => p.id === this.editAt()!.part)!;
    const text = part.said(current, next, this.spells);
    this.replace(next, text, part.typing?.(current, next));
  }

  protected changeClass(classSlug: string): void {
    const current = this.edited()!;
    const next = withChange(current, withClass(this.heroes(), current, classSlug));
    const now = classOf(next.classSlug).name.toLowerCase();
    const lost = [current.spells ? SPELLS_FORGOTTEN : '', droppedWeapon(current, next)];
    this.replace(next, [`${called(next)} is now a ${now}.`, ...lost].filter(Boolean).join(' '));
  }

  protected changeFight(fight: FightSettings): void {
    this.change('The fight is changed.', { fight });
  }

  protected startAfresh(): void {
    this.change('The party is cleared.', { heroes: [], level: DEFAULT_LEVEL });
    this.openId.set(null);
    this.focus('.add-hero');
  }

  protected undo(): void {
    this.editing.undo();
    this.say('Undone.');
    this.focus(this.editAt() ? '#ed-title' : '#party-title');
  }

  private replace(next: Hero, text: string, key?: string): void {
    const heroes = this.heroes().map((h) => (h.id === next.id ? next : h));
    this.change(text, { heroes }, { heroId: next.id, part: this.editAt()?.part, key });
  }

  /** The one way the page changes the party. */
  private change(text: string, next: Partial<PartyDraft>, at?: ChangeAt): void {
    if (this.editing.change(text, next, at)) this.say(text);
  }

  // The same sentence twice is read twice only if the text of the region changes.
  private say(text: string): void {
    this.said.update((before) => (before === text ? `${text}\u00a0` : text));
  }

  private addedText(added: Hero, heroes: readonly Hero[]): string {
    return `${added.name} is added. ${heroes.length} of ${MAX_PARTY}.`;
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
    this.keepPercentage();
    this.resultOf.set({ heroes, fight: this.fight() });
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

  private keepPercentage(): void {
    const result = this.state()?.result;
    if (result) this.before.set(chanceOf(result.wins, result.runs).point);
  }

  private start(played: Played): void {
    this.run?.unsubscribe();
    this.problem.set(null);
    this.asked.set({ heroes: this.heroes(), fight: this.fight() });
    this.played.set(played);
    let arrived = false;
    this.run = this.service.play(played.heroes, played.fight).subscribe((state) => {
      // Asked before the page is redrawn: "Cancel" goes away with the end of the play.
      const onCancel = !state.playing && !!document.activeElement?.matches('.progress__cancel');
      const onPlay = !arrived && !!state.result && !!document.activeElement?.matches('.bar__play');
      arrived ||= !!state.result;
      this.state.set(state);
      if (state.result) this.keepFought(state.result.members);
      if (state.failure?.kind === 'refused' && !state.result) this.showErrors();
      else if (onCancel || onPlay) this.focusResult();
    });
  }

  // The simulator counts the party by place, as it was when the fight was asked for.
  private keepFought(members: readonly MemberResult[]): void {
    const heroes = this.resultOf()!.heroes;
    this.fought.set(
      new Map(
        members.slice(0, heroes.length).map((member, i) => {
          const { maxHp: hp, ac, scores, summary } = member;
          return [heroes[i].id, { then: heroes[i], numbers: { hp, ac, scores }, summary }];
        }),
      ),
    );
  }

  // The numbers and the result know characters by id, so such an id is not given again.
  private takenId(): number {
    const asked = this.resultOf()?.heroes ?? [];
    return Math.max(0, ...this.fought().keys(), ...asked.map((hero) => hero.id));
  }

  private setLevel(level: number): void {
    const heroes = this.heroes().map((hero) => ({ ...hero, level }));
    this.change(`The whole party is level ${level}.`, { level, heroes }, { key: 'party-level' });
  }

  private open(id: number): void {
    this.openId.set(id);
    this.focusCard(id);
  }

  private focusCard(id: number): void {
    this.focus(`[data-hero="${id}"] .card__toggle`);
  }

  private focusResult(): void {
    this.focus('.result-title');
  }

  // The box above the party comes first in the page, then the one at the fight.
  private showErrors(): void {
    this.focus('.errors');
  }

  // The first of these that is on the page.
  private focus(selector: string | string[]): void {
    focusAfterRender(this.host, selector, this.injector);
  }
}
