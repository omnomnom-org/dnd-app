import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ItemReport } from '../core/party/party-result';
import { FieldError } from '../core/party/party-errors';
import { addHero, copyHero, fillParty, moveHero, withClass } from '../core/party/party-roster';
import { withChange } from '../core/party/party-scores';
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
  wholeIn,
} from '../core/party/party.model';
import { PartyDraft } from '../core/party/party-draft';
import { PartyService } from '../core/party/party.service';
import { EmptyState } from '../shared/empty-state/empty-state';
import { Icon } from '../shared/icon/icon';
import { FightPicker } from './fight-picker';
import { FightResult, announced } from './fight-result';
import { focusAfterRender } from './focus-after-render';
import { HeroCard } from './hero-card';
import { HeroEditor } from './hero-editor';
import { EditAt, HERO_PARTS, NAME_CHANGED, PartId, droppedWeapon, injectKnow } from './hero-parts';
import { called, readyText } from './old-result';
import { PartyBar } from './party-bar';
import { ChangeAt, PartyEditing } from './party-editing';
import { PartyPlay, PlayNews } from './party-play';
import { ReasonAt } from './party-reasons';

const NOTHING: FieldError[] = [];
const NOT_SAID: ItemReport[] = [];
const SPELLS_FORGOTTEN = 'The picked spells were for another class and are forgotten.';
const FEATS_FORGOTTEN =
  'The feats picked at class levels were for another class and are forgotten.';

@Component({
  selector: 'app-party-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Icon, FightPicker, FightResult, HeroCard, HeroEditor, PartyBar],
  templateUrl: './party-builder.html',
  styleUrl: './party-builder.scss',
  providers: [PartyEditing, PartyPlay],
})
export class PartyBuilder {
  private readonly service = inject(PartyService);
  private readonly know = injectKnow();
  private readonly injector = inject(Injector);
  protected readonly editing = inject(PartyEditing);
  protected readonly plays = inject(PartyPlay);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly parts = inject(HERO_PARTS);

  protected readonly classes = CLASSES;
  protected readonly maxParty = MAX_PARTY;
  protected readonly minLevel = MIN_LEVEL;
  protected readonly maxLevel = MAX_LEVEL;

  protected readonly heroes = this.editing.heroes;
  protected readonly level = this.editing.level;
  protected readonly openId = this.editing.openId;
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
  protected readonly full = computed(() => this.heroes().length >= MAX_PARTY);
  /** Open while there is nobody, and while characters are being added. */
  protected readonly classesOpen = computed(() => this.choosing() || !this.heroes().length);
  /** The level of everyone; null where it is not the same. */
  protected readonly commonLevel = computed(() => {
    const [first, ...others] = this.heroes();
    return first && others.every((hero) => hero.level === first.level) ? first.level : null;
  });

  /** What the fields of the editor are told. */
  protected readonly reported = computed<FieldError[]>(() => {
    const at = this.editAt();
    const hero = this.edited();
    return at && hero ? this.plays.reportedAt(hero, at) : NOTHING;
  });

  /** What the last fight said of the edited character's items, while they are as they were. */
  protected readonly answered = computed(() => {
    const hero = this.edited();
    return hero ? this.plays.itemsSaidOf(hero) : NOT_SAID;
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
    if (this.plays.old()) return 'The result is from before your changes.';
    return readyText(this.heroes(), this.fight());
  });

  constructor() {
    this.plays.news.pipe(takeUntilDestroyed()).subscribe((news) => this.follow(news));
  }

  protected startChoosing(): void {
    this.service.warmUp();
    // With nobody the classes are open already: the press leads to them.
    if (this.heroes().length) this.choosing.update((open) => !open);
    else this.focus('.class-choice button');
  }

  protected add(classSlug: string): void {
    const heroes = addHero(this.heroes(), classSlug, this.level(), this.plays.takenId());
    const added = heroes.at(-1)!;
    this.service.warmUp();
    this.change(this.addedText(added, heroes), { heroes }, { heroId: added.id });
    // The choice stays, and the focus on the class, for the next one.
    this.choosing.set(heroes.length < MAX_PARTY);
    if (heroes.length === MAX_PARTY) this.focus('#party-title');
  }

  protected copy(hero: Hero): void {
    const heroes = copyHero(this.heroes(), hero, this.plays.takenId());
    const added = heroes.at(-1)!;
    this.change(this.addedText(added, heroes), { heroes }, { heroId: added.id });
    this.open(added.id);
  }

  protected fill(hero: Hero): void {
    const heroes = fillParty(this.heroes(), hero, this.plays.takenId());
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

  protected seeStory(hero: Hero): void {
    this.focus(`#did-${hero.id}`);
  }

  protected edit(hero: Hero, { part, field }: EditAt): void {
    // The dialog has its own live region, which starts out silent.
    this.said.set('');
    this.editAt.set({ id: hero.id, part, field, stuck: field ? hero : undefined });
  }

  /** From the list of reasons to the field that one of them is about. */
  protected goTo({ id, part, control }: ReasonAt): void {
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

  protected play(): void {
    if (!this.plays.play()) this.showErrors();
  }

  protected retry(): void {
    // "Try again" goes away with the failure it stood under.
    if (this.plays.retry()) this.focusResult();
  }

  protected cancel(): void {
    this.plays.cancel();
    this.focusResult();
  }

  // Asked before the page is redrawn: "Cancel" goes away with the end of the play.
  private follow({ state, arrived }: PlayNews): void {
    const onCancel = !state.playing && !!document.activeElement?.matches('.progress__cancel');
    const onPlay = arrived && !!document.activeElement?.matches('.bar__play');
    // Behind an open editor the result's own status line is not read out.
    if (!state.playing && this.editAt()) this.say(announced(state));
    if (state.failure?.kind === 'refused' && !state.result) this.showErrors();
    else if (onCancel || onPlay) this.focusResult();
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
