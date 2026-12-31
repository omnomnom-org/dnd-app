import { ViewportScroller } from '@angular/common';
import { ElementRef, Injectable, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router, Scroll } from '@angular/router';
import { PartyDraft } from '../core/party/party-draft';
import { Hero } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { keepBelowPlaces } from './below-places';
import { announced } from './fight-result';
import { focusAfterRender } from './focus-after-render';
import { EditAt } from './hero-parts';
import { ChangeAt, PartyEditing } from './party-editing';
import { PartyPlay } from './party-play';
import { ReasonAt } from './party-reasons';
import { SimPage, pageOf, simLink } from './sim-pages';

/** What the editor is open on; `stuck` is the character when it was opened at a problem. */
export type OpenAt = EditAt & { id: number; stuck?: Hero };

/**
 * What the sub-pages share with their shell: the one live region, the editor, and where the
 * focus goes. It lasts as long as the shell, so a wish left open goes with it.
 */
@Injectable()
export class SimDesk {
  private readonly editing = inject(PartyEditing);
  private readonly plays = inject(PartyPlay);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly viewport = inject(ViewportScroller);

  /** The sub-page that is shown. */
  readonly page = signal<SimPage | null>(pageOf(this.router.url));
  /** What a screen reader is told. */
  readonly said = signal('');
  readonly editAt = signal<OpenAt | null>(null);

  // The sub-page the focus was on last; null until one is reached.
  private before: SimPage | null = null;
  // What is to be done on a sub-page once it is reached.
  private wish: { page: SimPage; act: () => void } | null = null;
  private toldOfPlay = '';
  // How far the window was scrolled when a move began; null for "Back" and "Forward".
  private leftAt: number | null = null;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.page.set(pageOf(event.urlAfterRedirects));
      else if (event instanceof NavigationStart) {
        const asked = event.navigationTrigger === 'imperative';
        this.leftAt = asked ? this.viewport.getScrollPosition()[1] : null;
      }
      // After the router's own scrolling, which hears the same event later than this page.
      // The editor, too, adds a history entry of its own only then.
      else if (event instanceof Scroll && event.routerEvent instanceof NavigationEnd) {
        queueMicrotask(() => this.arrived());
      }
    });
  }

  // The same sentence twice is read twice only if the text of the region changes.
  say(text: string): void {
    this.said.update((before) => (before === text ? `${text}\u00a0` : text));
  }

  /** The one way the pages change the party and the encounter. */
  change(text: string, next: Partial<PartyDraft>, at?: ChangeAt, aloud = true): void {
    if (this.editing.change(text, next, at) && aloud) this.say(text);
  }

  /** A fight is said when it starts, waits and ends, not at each step. */
  tell(state: PlayState): void {
    if (state.playing && state.result && !state.wait) return;
    const text = announced(state);
    if (text && text !== this.toldOfPlay) this.say(text);
    this.toldOfPlay = text;
  }

  cancel(): void {
    this.plays.cancel();
    const state = this.plays.shown();
    if (state) this.tell(state);
    // "Cancel" goes away with the end of the play.
    this.focus(this.page() === 'results' ? '.result-title' : '.bar__play');
  }

  edit(hero: Hero, { part, field }: EditAt): void {
    // The dialog has its own live region, which starts out silent.
    this.said.set('');
    this.editAt.set({ id: hero.id, part, field, stuck: field ? hero : undefined });
  }

  /** From the list of reasons to the field that one of them is about. */
  goTo({ id, part, control }: ReasonAt): void {
    this.open('party', () => {
      const hero = this.editing.heroes().find((one) => one.id === id);
      // Adding them may have been undone on the way.
      if (hero) this.edit(hero, { part, field: control });
    });
  }

  /** The first of these that is on the page gets the focus; with `middle` it comes to the middle. */
  focus(selector: string | readonly string[], middle = false): void {
    focusAfterRender(this.host, selector, this.injector, middle);
  }

  /** Does `act` on a sub-page, going there first if another one is shown. */
  open(page: SimPage, act: () => void): void {
    if (this.page() === page) return act();
    const wish = { page, act };
    this.wish = wish;
    const drop = () => {
      if (this.wish === wish) this.wish = null;
    };
    this.router.navigateByUrl(simLink(page)).then((done) => done || drop(), drop);
  }

  // After a move from one sub-page to another; never for the one that is reached first.
  private arrived(): void {
    const page = this.page();
    const moved = !!this.before && !!page && page !== this.before;
    this.before = page;
    const wish = this.wish;
    this.wish = null;
    // For "Back" and "Forward" the router has put the page where it was.
    if (moved && this.leftAt !== null) {
      keepBelowPlaces(this.host.nativeElement, this.viewport, this.leftAt);
    }
    if (wish && wish.page === page) wish.act();
    // Without scrolling: the page is where it belongs. A refusal that was answered on the way
    // keeps the focus it was given.
    else if (moved && !document.activeElement?.matches('.blocks')) {
      this.host.nativeElement
        .querySelector<HTMLElement>('.page-title')
        ?.focus({ preventScroll: true });
    }
  }
}
