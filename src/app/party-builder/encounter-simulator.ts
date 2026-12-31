import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterOutlet } from '@angular/router';
import { FieldError } from '../core/party/party-errors';
import { ItemReport } from '../core/party/party-result';
import { withClass } from '../core/party/party-roster';
import { withChange } from '../core/party/party-scores';
import { classOf, Hero } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { endText, undoneText } from './bar-text';
import { ALL_RUNS } from './fight-result';
import { HeroEditor } from './hero-editor';
import {
  HERO_PARTS,
  NAME_CHANGED,
  PartId,
  droppedWeapon,
  injectHeroLists,
  injectKnow,
} from './hero-parts';
import { called, readyText } from './old-result';
import { PartyBar } from './party-bar';
import { PartyEditing } from './party-editing';
import { PartyPlay, PlayNews } from './party-play';
import { ReasonAt } from './party-reasons';
import { SimDesk } from './sim-desk';
import { simLink } from './sim-pages';
import { SimPlaces } from './sim-places';

const NOTHING: FieldError[] = [];
const NOT_SAID: ItemReport[] = [];
const SPELLS_FORGOTTEN = 'The picked spells were for another class and are forgotten.';
const FEATS_FORGOTTEN =
  'The feats picked at class levels were for another class and are forgotten.';
/** Where a reason leads that is about no field of a character. */
const PLACES = {
  party: ['.class-choice button', '.add-hero', '#party-title'],
  encounter: ['app-fight-picker .errors', '#fight-title'],
};

/** One reason why the fight cannot be played, and the sub-page it is settled on. */
interface Blocker {
  message: string;
  page: keyof typeof PLACES;
  at?: ReasonAt;
}

/** How a running fight stands, for the bar. */
function progressText({ wait, waking, result }: PlayState): string {
  if (wait) return `${wait.message} Trying again shortly.`;
  if (waking) return 'The simulator is waking up. Up to two minutes.';
  if (result) return `${result.runs} of ${ALL_RUNS} fights played.`;
  return 'Playing the fight.';
}

/**
 * The Encounter Simulator: its name, the three sub-pages, and what goes with all of them,
 * which is the editor of a character, the reasons why a fight is not played and the bar.
 */
@Component({
  selector: 'app-encounter-simulator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HeroEditor, PartyBar, SimPlaces],
  templateUrl: './encounter-simulator.html',
  styleUrl: './encounter-simulator.scss',
  providers: [SimDesk],
})
export class EncounterSimulator {
  private readonly know = injectKnow();
  private readonly heroLists = injectHeroLists();
  private readonly parts = inject(HERO_PARTS);
  private readonly router = inject(Router);
  protected readonly editing = inject(PartyEditing);
  protected readonly plays = inject(PartyPlay);
  protected readonly desk = inject(SimDesk);

  // A fight was refused behind the open editor: its box gets the focus when that closes.
  private refused = false;

  protected readonly edited = computed(() => {
    const at = this.desk.editAt();
    return (at && this.editing.heroes().find((hero) => hero.id === at.id)) ?? null;
  });

  /** What the fields of the editor are told. */
  protected readonly reported = computed<FieldError[]>(() => {
    const at = this.desk.editAt();
    const hero = this.edited();
    return at && hero ? this.plays.reportedAt(hero, at) : NOTHING;
  });

  /** What the last fight said of the edited character's items, while they are as they were. */
  protected readonly answered = computed(() => {
    const hero = this.edited();
    return hero ? this.plays.itemsSaidOf(hero) : NOT_SAID;
  });

  protected readonly blockers = computed<Blocker[]>(() => [
    ...this.plays
      .partyReasons()
      .map(({ message, at }) => ({ message, at, page: 'party' as const })),
    ...this.plays.fightErrors().map((message) => ({ message, page: 'encounter' as const })),
  ]);

  // A sentence that names nobody is read with the name of whose change it was.
  private readonly lastChange = computed(() => {
    const last = this.editing.last();
    if (!last) return '';
    const name = this.editing
      .heroes()
      .find((hero) => hero.id === last.heroId)
      ?.name.trim();
    return name && !last.text.includes(name) ? `${name}: ${last.text}` : last.text;
  });
  /** The foot of the editor offers to undo what was done in the part it shows. */
  protected readonly lastHere = computed(() => {
    const last = this.editing.last();
    const at = this.desk.editAt();
    return last && at && last.heroId === at.id && last.part === at.part ? this.lastChange() : '';
  });

  // How a fight ended while another sub-page was shown, until it is looked at or something
  // is changed.
  private readonly unseen = computed(() => {
    const waits = this.plays.unseen() && this.desk.page() !== 'results';
    return waits ? this.plays.justEnded() : null;
  });
  protected readonly resultsLink = computed(() =>
    this.unseen() && !this.plays.playing() ? simLink('results') : null,
  );
  protected readonly barText = computed(() => {
    const state = this.plays.shown();
    if (state?.playing) return progressText(state);
    // After a fight the bar speaks of it, and names what "Undo" would take back. One that
    // brought nothing is spoken of only while nobody has seen it.
    const ended = this.plays.justEnded();
    const fought = this.unseen() ?? (ended?.result ? ended : null);
    const last = this.lastChange();
    if (fought) return endText(fought, this.plays.old(), last);
    if (last) return last;
    if (this.plays.old()) return 'The result is from before your changes.';
    return readyText(this.editing.heroes(), this.editing.fight());
  });

  constructor() {
    // Another tab may have changed the party since this page was last here.
    this.editing.reread(this.plays.takenId());
    // The party and its fights stay as the page is left. What was typed last is written down,
    // and the reasons against a fight are dropped.
    inject(DestroyRef).onDestroy(() => {
      this.editing.flush();
      this.plays.forgetReasons();
    });
    this.plays.news.pipe(takeUntilDestroyed()).subscribe((news) => this.follow(news));
    effect(() => {
      if (this.plays.unseen() && this.desk.page() === 'results') this.plays.look();
    });
    // The cards of the Party Builder ask for the lists of their characters. On the other two
    // sub-pages there are no cards, and a fight can be played from there.
    effect(() => {
      const page = this.desk.page();
      if (page && page !== 'party') this.wantLists();
    });
  }

  private wantLists(): void {
    for (const hero of this.editing.heroes()) {
      for (const { lists, needs } of this.heroLists) {
        if (needs(hero)) lists.want(hero.classSlug, hero.level);
      }
    }
  }

  protected lead({ page, at }: Blocker): void {
    if (at) this.desk.goTo(at);
    else this.desk.open(page, () => this.desk.focus(PLACES[page]));
  }

  protected showPart(part: PartId): void {
    this.desk.editAt.update((at) => at && { id: at.id, part });
  }

  protected closeEditor(): void {
    const at = this.desk.editAt();
    if (!at) return;
    this.desk.editAt.set(null);
    this.desk.said.set('');
    const card = `[data-hero="${at.id}"]`;
    // The row it came from, or the card where that part is no longer one of theirs.
    const back = [`${card} [data-part="${at.part}"]`, `${card} .card__toggle`];
    this.desk.focus(this.refused ? ['.blocks', ...back] : back);
    this.refused = false;
  }

  protected changeEdited(change: Partial<Hero>): void {
    const current = this.edited()!;
    const next = withChange(current, change);
    const part = this.parts.find((p) => p.id === this.desk.editAt()!.part)!;
    const text = part.said(current, next, this.know);
    // A name is said when its field is left, not for every letter.
    this.replace(next, text, part.typing?.(current, next), change.name === undefined);
  }

  /** A field of the editor is left with another value than it had. */
  protected leftField({ target }: Event): void {
    if ((target as Element).id === 'hero-name') this.desk.say(NAME_CHANGED);
  }

  protected changeClass(classSlug: string): void {
    const current = this.edited()!;
    const next = withChange(current, withClass(this.editing.heroes(), current, classSlug));
    const now = classOf(next.classSlug).name.toLowerCase();
    const lost = [
      current.spells ? SPELLS_FORGOTTEN : '',
      current.feats?.some((pick) => pick.from === 'class') ? FEATS_FORGOTTEN : '',
      droppedWeapon(current, next),
    ];
    this.replace(next, [`${called(next)} is now a ${now}.`, ...lost].filter(Boolean).join(' '));
  }

  protected undo(): void {
    // The change may be on another sub-page, so it is said what was undone.
    const undone = this.lastChange();
    this.editing.undo();
    this.desk.say(undone ? undoneText(undone) : 'Undone.');
    const at = this.desk.editAt();
    if (at) {
      const hero = this.edited();
      const near = hero && this.parts.find((part) => part.id === at.part)?.near?.(hero);
      this.desk.focus([...(near || []), '#ed-title']);
    } else if (this.desk.page() === 'party') {
      this.desk.focus('#party-title');
    } else if (!this.editing.canUndo()) {
      // Elsewhere the focus stays on "Undo"; this was the last step, and the button goes.
      this.desk.focus('.bar__text');
    }
  }

  protected play(): void {
    if (!this.plays.play()) this.desk.focus('.blocks');
    else if (this.desk.page() !== 'results') void this.router.navigateByUrl(simLink('results'));
  }

  // Asked before the page is redrawn: "Cancel" goes away with the end of the play.
  private follow({ state, arrived }: PlayNews): void {
    const active = document.activeElement;
    const onCancel = !state.playing && !!active?.matches('.progress__cancel, .bar__cancel');
    const onResults = this.desk.page() === 'results';
    const onPlay = arrived && onResults && !!active?.matches('.bar__play');
    this.desk.tell(state);
    if (state.failure?.kind === 'refused' && !state.result) {
      // Behind the dialog nothing can take the focus.
      if (this.desk.editAt()) this.refused = true;
      else this.desk.focus('.blocks');
    } else if (onCancel || onPlay) {
      this.desk.focus(onResults ? '.result-title' : '.bar__play');
    }
  }

  private replace(next: Hero, text: string, key?: string, aloud = true): void {
    const heroes = this.editing.heroes().map((h) => (h.id === next.id ? next : h));
    const at = { heroId: next.id, part: this.desk.editAt()?.part, key };
    this.desk.change(text, { heroes }, at, aloud);
  }
}
