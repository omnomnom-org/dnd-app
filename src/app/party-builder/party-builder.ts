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
import { ItemReport, MemberResult, chanceOf } from '../core/party/party-result';
import { Subscription } from 'rxjs';
import {
  FieldError,
  aboutFight,
  fieldErrorText,
  memberErrorText,
  memberIndex,
  memberPath,
  spellAt,
} from '../core/party/party-errors';
import { fightProblem, findProblem } from '../core/party/party-request';
import { addHero, copyHero, fillParty, moveHero, withClass } from '../core/party/party-roster';
import { abilityAt, scoreProblem, withChange } from '../core/party/party-scores';
import { ItemLists } from '../core/party/item-lists';
import { ownItemField, withUsedItems } from '../core/party/party-items';
import { asPlayed, optionAskIn } from '../core/party/party-species';
import { sentHeroes } from '../core/party/party-spells';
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
import { PartyDraft, sameHero } from '../core/party/party-draft';
import { PartyService, PlayState } from '../core/party/party.service';
import { SpellLists } from '../core/party/spell-lists';
import { EmptyState } from '../shared/empty-state/empty-state';
import { Icon } from '../shared/icon/icon';
import { FightPicker } from './fight-picker';
import { FightResult, Played, announced } from './fight-result';
import { focusAfterRender } from './focus-after-render';
import { CardNumbers, HeroCard } from './hero-card';
import { HeroEditor } from './hero-editor';
import {
  EditAt,
  HERO_PARTS,
  NAME_CHANGED,
  PartId,
  PartReason,
  droppedWeapon,
  partAt,
  partsOf,
  injectKnow,
} from './hero-parts';
import { Asked, called, oldSentence, readyText } from './old-result';
import { PartyBar } from './party-bar';
import { ChangeAt, PartyEditing } from './party-editing';

const NOTHING: FieldError[] = [];
const NOT_SAID: ItemReport[] = [];
const NO_REASONS: PartReason[] = [];
const SPELLS_FORGOTTEN = 'The picked spells were for another class and are forgotten.';
const FEATS_FORGOTTEN =
  'The feats picked at class levels were for another class and are forgotten.';

/** A reason on the page; `at` says whose it is and where it can be set right. */
interface Reason extends FieldError {
  at?: {
    id: number;
    part: PartId;
    /** The id of the control in the editor. */
    control?: string;
    /** As it stands on the card. */
    said: string;
    /** The simulator's, as it stands at its field; the page's own are told by the fields. */
    reported?: FieldError;
  };
}

/** Why the page itself did not ask for a fight. */
interface Held {
  /** Whose characters stood in the way; what still does is read off the party. */
  theirs: ReadonlySet<number>;
  /** About the fight, or about there being nobody. */
  others: FieldError[];
}

/** What a fight said of one character, and who they were when it was asked for. */
interface Fought {
  asked: Hero;
  numbers: CardNumbers;
  summary: string;
  items: ItemReport[];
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
  private readonly itemLists = inject(ItemLists);
  private readonly know = injectKnow();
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
  /** What the editor is open on; `stuck` is the character when it was opened at a problem. */
  protected readonly editAt = signal<(EditAt & { id: number; stuck?: Hero }) | null>(null);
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
  private readonly held = signal<Held | null>(null);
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
  /** Open while there is nobody, and while characters are being added. */
  protected readonly classesOpen = computed(() => this.choosing() || !this.heroes().length);
  /** The level of everyone; null where it is not the same. */
  protected readonly commonLevel = computed(() => {
    const [first, ...others] = this.heroes();
    return first && others.every((hero) => hero.level === first.level) ? first.level : null;
  });

  // Why the last Play was not played. An error goes away when what it is about changes.
  private readonly errors = computed<Reason[]>(() => {
    const asked = this.asked();
    if (!asked) return [];
    const heroes = this.heroes();
    const sameParty = heroes === asked.heroes;
    const sameFight = this.fight() === asked.fight;
    const held = this.held();
    if (held) {
      return [
        ...heroes.filter((hero) => held.theirs.has(hero.id)).flatMap((hero) => this.blocking(hero)),
        ...held.others.filter(({ field }) => (aboutFight(field) ? sameFight : sameParty)),
      ];
    }
    const failure = this.state()?.failure;
    if (failure?.kind !== 'refused') return [];
    const errors = failure.errors.length
      ? failure.errors
      : [{ field: '', message: failure.message }];
    return errors.flatMap((error) => {
      const { field } = error;
      if (aboutFight(field)) return sameFight ? [error] : [];
      const index = memberIndex(field);
      // The simulator numbers the party it was sent, which "Try again" keeps.
      const sent = index === null ? undefined : this.played()?.heroes[index];
      if (!sent) return sameParty && (field !== '' || sameFight) ? [error] : [];
      const before = asked.heroes.find((hero) => hero.id === sent.id);
      return before && heroes.includes(before) ? [this.about(error, sent, before)] : [];
    });
  });
  // What is said of each character, for the card and for the editor.
  private readonly reasonsOf = computed(() => {
    const byHero = new Map<number, NonNullable<Reason['at']>[]>();
    for (const { at } of this.errors()) {
      if (at) byHero.set(at.id, [...(byHero.get(at.id) ?? []), at]);
    }
    return byHero;
  });
  protected readonly cardReasons = computed(
    () =>
      new Map<number, PartReason[]>(
        [...this.reasonsOf()].map(([id, reasons]) => [
          id,
          reasons.map(({ part, control, said }) => ({ part, field: control, text: said })),
        ]),
      ),
  );
  protected readonly fightErrors = computed(() =>
    this.errors()
      .filter((error) => aboutFight(error.field))
      .map((error) => error.message),
  );
  protected readonly partyReasons = computed(() =>
    this.errors().filter((error) => !aboutFight(error.field)),
  );
  /** What the fields of the editor are told. */
  protected readonly reported = computed<FieldError[]>(() => {
    const at = this.editAt();
    const hero = this.edited();
    if (!at || !hero) return NOTHING;
    const reported = (this.reasonsOf().get(hero.id) ?? [])
      .filter((reason) => reason.part === at.part && reason.reported)
      .map((reason) => reason.reported!);
    // The scores are judged without being asked where somebody is sent to set them right:
    // until the character changes, as a refused Play leaves them.
    const held = !!this.held()?.theirs.has(hero.id) && !!this.asked()?.heroes.includes(hero);
    const sent = at.part === 'scores' && (held || at.stuck === hero);
    const problem = sent ? scoreProblem([hero]) : null;
    return problem ? [...reported, problem] : reported;
  });

  /** What the last fight said of the edited character's items, while they are as they were. */
  protected readonly answered = computed(() => {
    const hero = this.edited();
    if (!hero || this.isOld(hero)) return NOT_SAID;
    return this.fought().get(hero.id)?.items ?? NOT_SAID;
  });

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

  protected reasonsAt(hero: Hero): PartReason[] {
    return this.cardReasons().get(hero.id) ?? NO_REASONS;
  }

  protected startChoosing(): void {
    this.service.warmUp();
    // With nobody the classes are open already: the press leads to them.
    if (this.heroes().length) this.choosing.update((open) => !open);
    else this.focus('.class-choice button');
  }

  protected add(classSlug: string): void {
    const heroes = addHero(this.heroes(), classSlug, this.level(), this.takenId());
    const added = heroes.at(-1)!;
    this.service.warmUp();
    this.change(this.addedText(added, heroes), { heroes }, { heroId: added.id });
    // The choice stays, and the focus on the class, for the next one.
    this.choosing.set(heroes.length < MAX_PARTY);
    if (heroes.length === MAX_PARTY) this.focus('#party-title');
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
    const asked = this.fought().get(hero.id)?.asked;
    return !!asked && !sameHero(hero, asked);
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

  protected edit(hero: Hero, { part, field }: EditAt): void {
    // The dialog has its own live region, which starts out silent.
    this.said.set('');
    this.editAt.set({ id: hero.id, part, field, stuck: field ? hero : undefined });
  }

  /** From the list of reasons to the field that one of them is about. */
  protected goTo({ id, part, control }: NonNullable<Reason['at']>): void {
    this.edit(
      this.heroes().find((hero) => hero.id === id)!,
      { part, field: control },
    );
  }

  protected showPart(part: PartId): void {
    this.editAt.update((at) => at && { id: at.id, part });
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
    const text = part.said(current, next, this.know);
    // A name is said when its field is left, not for every letter.
    this.replace(next, text, part.typing?.(current, next), change.name === undefined);
  }

  /** A field of the editor is left with another value than it had. */
  protected leftField({ target }: Event): void {
    if ((target as Element).id === 'hero-name') this.say(NAME_CHANGED);
  }

  protected changeClass(classSlug: string): void {
    const current = this.edited()!;
    const next = withChange(current, withClass(this.heroes(), current, classSlug));
    const now = classOf(next.classSlug).name.toLowerCase();
    const lost = [
      current.spells ? SPELLS_FORGOTTEN : '',
      current.feats?.some((pick) => pick.from === 'class') ? FEATS_FORGOTTEN : '',
      droppedWeapon(current, next),
    ];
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
    const at = this.editAt();
    if (!at) return this.focus('#party-title');
    const hero = this.edited();
    const near = hero && this.parts.find((part) => part.id === at.part)?.near?.(hero);
    this.focus([...(near || []), '#ed-title']);
  }

  private replace(next: Hero, text: string, key?: string, aloud = true): void {
    const heroes = this.heroes().map((h) => (h.id === next.id ? next : h));
    this.change(text, { heroes }, { heroId: next.id, part: this.editAt()?.part, key }, aloud);
  }

  /** The one way the page changes the party. */
  private change(text: string, next: Partial<PartyDraft>, at?: ChangeAt, aloud = true): void {
    if (this.editing.change(text, next, at) && aloud) this.say(text);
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

  // What the choices never offer is kept, and is not sent: it counts as not chosen.
  private playedAs(hero: Hero): Hero {
    return asPlayed(hero, this.know.species.listOf(hero), this.know.feats.listOf(hero));
  }

  // A reason of the simulator that is about one character: who, in which part, where.
  private about(refused: FieldError, sent: Hero, hero: Hero): Reason {
    // A missing choice is said as the page says it; the simulator's sentence lists slugs.
    const ask = memberPath(refused.field) === 'species.option' && optionAskIn(refused.message);
    const error = ask ? { field: refused.field, message: `${ask}.` } : refused;
    // What an error points at is named where its message does not: a spell or an ability.
    const slug = spellAt(error.field, sent.spells);
    const spell = slug && (this.spells.spell(slug)?.name ?? slug);
    const named = spell ?? abilityAt(error.field);
    const name = sent.name.trim();
    // The simulator counts the items it was sent; the page shows all the character has.
    const field = ownItemField(error.field, sent, hero);
    const path = memberPath(field);
    // The simulator counts the feats of what it was sent.
    const counted = this.playedAs(hero);
    const part = partAt(this.parts, counted, path);
    return {
      field: error.field,
      message: memberErrorText(error, name, named, part.title.toLowerCase()),
      at: {
        id: hero.id,
        part: part.id,
        control: part.control?.(counted, path),
        said: fieldErrorText(error, name, named),
        reported: { field, message: fieldErrorText(error, name, spell) },
      },
    };
  }

  // What the parts of one character themselves say stands in the way of a fight.
  private blocking(hero: Hero): Reason[] {
    return partsOf(this.parts, hero).flatMap((part) =>
      part
        .issues(hero, this.know)
        .filter((issue) => issue.blocks)
        .map((issue) => ({
          field: 'party',
          message: `${hero.name.trim() || 'No name'}, ${part.title.toLowerCase()}: ${issue.text}`,
          at: { id: hero.id, part: part.id, control: issue.field, said: issue.text },
        })),
    );
  }

  protected play(): void {
    const heroes = this.heroes();
    const fight = fightOf(this.fight());
    const theirs = heroes.filter((hero) => this.blocking(hero).length);
    // What is wrong with a character is listed already; the fight is checked all the same.
    const problem = theirs.length ? fightProblem(fight) : findProblem(heroes, fight);
    if (theirs.length || problem) {
      const others = problem ? [problem] : [];
      this.held.set({ theirs: new Set(theirs.map((hero) => hero.id)), others });
      this.asked.set({ heroes, fight: this.fight() });
      this.showErrors();
      return;
    }
    this.keepPercentage();
    const asked = { heroes, fight: this.fight() };
    this.resultOf.set(asked);
    const sent = withUsedItems(
      sentHeroes(
        heroes.map((hero) => this.playedAs(hero)),
        this.spells.listOf,
      ),
      this.itemLists.listOf,
    );
    this.start({ heroes: sent, fight }, asked);
  }

  /** The same fight again, as it was asked. */
  protected retry(): void {
    const played = this.played();
    if (!played) return;
    // A refusal is about the characters as they were then, not as they may be now.
    this.start(played, this.resultOf()!);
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

  private start(played: Played, asked: Asked): void {
    this.run?.unsubscribe();
    this.held.set(null);
    this.asked.set(asked);
    this.played.set(played);
    let arrived = false;
    this.run = this.service.play(played.heroes, played.fight).subscribe((state) => {
      // Asked before the page is redrawn: "Cancel" goes away with the end of the play.
      const onCancel = !state.playing && !!document.activeElement?.matches('.progress__cancel');
      const onPlay = !arrived && !!state.result && !!document.activeElement?.matches('.bar__play');
      arrived ||= !!state.result;
      this.state.set(state);
      if (state.result) this.keepFought(state.result.members);
      // Behind an open editor the result's own status line is not read out.
      if (!state.playing && this.editAt()) this.say(announced(state));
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
          const { maxHp: hp, ac, scores, summary, items } = member;
          const numbers = { hp, ac, scores };
          return [heroes[i].id, { asked: heroes[i], numbers, summary, items }];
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
