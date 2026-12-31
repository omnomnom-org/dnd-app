import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { Location } from '@angular/common';
import { NavigationStart, Router, Scroll } from '@angular/router';
import { first } from 'rxjs';
import { FieldError } from '../core/party/party-errors';
import { ItemReport } from '../core/party/party-result';
import { Hero, classOf } from '../core/party/party.model';
import { Icon } from '../shared/icon/icon';
import { FeatChoice } from './feat-choice';
import { ItemChoice } from './item-choice';
import { focusAfterRender } from './focus-after-render';
import { HeroBasics } from './hero-basics';
import { HERO_PARTS, HeroPart, PartId, injectKnow, partsOf } from './hero-parts';
import { ScoreChoice } from './score-choice';
import { SpeciesChoice } from './species-choice';
import { SpellChoice } from './spell-choice';
import { WeaponChoice } from './weapon-choice';

/**
 * One part of one character, in a sheet over the page: the only dialog of the
 * Encounter Simulator. It is open while it has a character. The Back button closes it,
 * so every way of closing it goes back one entry of the history.
 */
@Component({
  selector: 'app-hero-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Icon,
    FeatChoice,
    HeroBasics,
    ItemChoice,
    ScoreChoice,
    SpeciesChoice,
    SpellChoice,
    WeaponChoice,
  ],
  templateUrl: './hero-editor.html',
  styleUrl: './hero-editor.scss',
  // For the tap beside the sheet. The keyboard's way out is Escape, the dialog's (cancel).
  host: { '(pointerdown)': 'pressed($event)', '(click)': 'outside($event)' },
})
export class HeroEditor {
  private readonly parts = inject(HERO_PARTS);
  private readonly know = injectKnow();
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** From opening until the page is told; a browser may have closed the dialog before. */
  private open = false;
  /** A close is on its way through the history; a second one would leave the page. */
  private closing = false;
  private pressedInside = false;

  readonly hero = input<Hero | null>(null);
  readonly part = input<PartId>('basics');
  readonly reported = input<readonly FieldError[]>([]);
  /** What the last fight said of this character's magic items. */
  readonly answered = input<readonly ItemReport[]>([]);
  /** The id of the control to open at; without one the editor opens at its title. */
  readonly field = input<string>();
  /** For screen readers: what the last change did. */
  readonly said = input('');
  /** The last change, while it is one of this part. */
  readonly last = input('');

  readonly changed = output<Partial<Hero>>();
  readonly classChanged = output<string>();
  readonly partChange = output<PartId>();
  readonly undone = output();
  readonly closed = output();

  private readonly shown = computed(() => {
    const hero = this.hero();
    return hero ? partsOf(this.parts, hero) : [];
  });
  private readonly index = computed(() => this.shown().findIndex((p) => p.id === this.part()));
  protected readonly current = computed<HeroPart | null>(() => this.shown()[this.index()] ?? null);
  protected readonly previous = computed(() => this.shown()[this.index() - 1] ?? null);
  protected readonly next = computed(() =>
    this.index() < 0 ? null : (this.shown()[this.index() + 1] ?? null),
  );
  protected readonly subtitle = computed(() => {
    const hero = this.hero();
    if (!hero) return '';
    const name = hero.name.trim() || 'No name';
    return `${name}, ${classOf(hero.classSlug).name.toLowerCase()}, level ${hero.level}`;
  });
  /** Absent for a part whose way back is one of its own choices. */
  protected readonly back = computed(() => {
    const hero = this.hero();
    const back = this.current()?.back;
    if (!hero || !back) return null;
    return { ...back, yours: this.current()!.line(hero, this.know).yours };
  });

  constructor() {
    const left = this.location.subscribe(() => this.left());
    inject(DestroyRef).onDestroy(() => left.unsubscribe());
    afterRenderEffect(() => {
      const wanted = !!this.hero();
      untracked(() => {
        if (wanted && !this.open) this.show();
        else if (!wanted && this.open) this.close();
      });
    });
    // Another class has taken the part away.
    afterRenderEffect(() => {
      if (this.hero() && !this.current()) untracked(() => this.partChange.emit('basics'));
    });
  }

  protected go(part: PartId): void {
    this.partChange.emit(part);
    focusAfterRender(this.host, '#ed-title', this.injector);
  }

  protected goBack(apply: (hero: Hero) => Partial<Hero>): void {
    const near = this.current()?.near?.(this.hero()!) ?? [];
    this.changed.emit(apply(this.hero()!));
    // The button that was tapped goes away.
    focusAfterRender(this.host, [...near, '#ed-title'], this.injector);
  }

  protected close(): void {
    if (this.closing) return;
    this.closing = true;
    const state = this.location.getState() as { partyEditor?: boolean } | null;
    if (state?.partyEditor) this.location.back();
    else this.left();
  }

  // A browser may close a dialog by itself, on a second Escape for one.
  protected closedByItself(): void {
    if (this.open && !this.dialog().nativeElement.open) this.close();
  }

  protected escape(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected pressed(event: MouseEvent): void {
    this.pressedInside = !this.beside(event);
  }

  // A press that began in the sheet, to mark the text of a field for one, has not left it.
  protected outside(event: MouseEvent): void {
    const began = this.pressedInside;
    this.pressedInside = false;
    if (!began && event.detail !== 0 && this.beside(event)) this.close();
  }

  // A tap beside the sheet lands on the dialog itself, outside its box.
  private beside({ target, clientX, clientY }: MouseEvent): boolean {
    const dialog = this.dialog().nativeElement;
    if (target !== dialog) return false;
    const box = dialog.getBoundingClientRect();
    return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom;
  }

  private show(): void {
    const state = { ...(this.location.getState() as object), partyEditor: true };
    this.location.go(this.location.path(true), '', state);
    this.open = true;
    this.dialog().nativeElement.showModal();
    const field = this.field();
    if (field) focusAfterRender(this.host, [`#${field}`, '#ed-title'], this.injector, true);
    else focusAfterRender(this.host, '#ed-title', this.injector);
  }

  private left(): void {
    this.closing = false;
    if (!this.open) return;
    this.open = false;
    const y = window.scrollY;
    const page = this.location.path();
    this.dialog().nativeElement.close();
    // The router takes this step back for a new page and scrolls to the top: put
    // the page back where it was. Its handler comes after this one, in the same task.
    this.router.events
      .pipe(
        first((e) => e instanceof Scroll || (e instanceof NavigationStart && e.url !== page), null),
      )
      .subscribe((event) => {
        if (event instanceof Scroll) {
          queueMicrotask(() => window.scrollTo({ top: y, behavior: 'instant' }));
        }
      });
    this.closed.emit();
  }
}
