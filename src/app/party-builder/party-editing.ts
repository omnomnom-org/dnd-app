import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import {
  PartyDraft,
  ReadDraft,
  STORAGE_KEY,
  readDraft,
  writeDraft,
} from '../core/party/party-draft';
import { DEFAULT_FIGHT, DEFAULT_LEVEL, FightSettings, Hero } from '../core/party/party.model';

/** How long the page waits after a change before it writes the party down. */
export const WRITE_DELAY_MS = 250;
const MAX_STEPS = 100;
const UNREADABLE = 'The saved party could not be read. Start a new one.';

/** One change of the party, in a sentence, and whose it was. */
export interface Change {
  text: string;
  heroId?: number;
  part?: string;
}

/** Whose change it is, and which changes belong to it. */
export interface ChangeAt {
  heroId?: number;
  part?: string;
  key?: string;
}

interface Step extends Change {
  before: PartyDraft;
  key?: string;
}

const same = (a: PartyDraft, b: PartyDraft) => JSON.stringify(a) === JSON.stringify(b);

const savedCharacters = (count: number) =>
  count === 1 ? '1 saved character' : `${count} saved characters`;

/** What became of the stored characters that are not in the party. */
function lostText({ lost, over }: ReadDraft): string {
  const broken = lost - over;
  return [
    broken &&
      `${savedCharacters(broken)} could not be read and ${broken === 1 ? 'is' : 'are'} left out.`,
    over &&
      `${savedCharacters(over)} ${over === 1 ? 'is' : 'are'} left out: only six characters fit.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * The party as it is being edited. Every change of the page goes through `change`,
 * so that it can be undone and is kept in the browser.
 */
@Injectable()
export class PartyEditing {
  readonly heroes = signal<Hero[]>([]);
  readonly fight = signal<FightSettings>(DEFAULT_FIGHT);
  /** The level of the whole party, for the next character. */
  readonly level = signal(DEFAULT_LEVEL);
  /** The id of the character whose card is open: not part of the draft, nor kept. */
  readonly openId = signal<number | null>(null);

  private readonly steps = signal<Step[]>([]);
  readonly last = computed<Change | null>(() => this.steps().at(-1) ?? null);
  /** The steps of "Undo", the newest last: the very objects `last` has been. */
  readonly changes: Signal<readonly Change[]> = this.steps.asReadonly();
  readonly canUndo = computed(() => this.steps().length > 0);

  /** False once the browser refused to read or write the party. */
  readonly kept = signal(true);
  /** What was wrong with the stored party; gone with the first change. */
  readonly notice = signal('');

  private writing: ReturnType<typeof setTimeout> | null = null;
  /** A browser that cannot read the party back does not keep it, whatever it takes. */
  private readable = true;

  constructor() {
    this.restore();
    const flush = () => this.flush();
    window.addEventListener('pagehide', flush);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('pagehide', flush);
      flush();
    });
  }

  /** Changes with the same `key` in a row are one step to undo: somebody is typing. */
  change(text: string, next: Partial<PartyDraft>, at: ChangeAt = {}): boolean {
    const before = this.draft();
    const after = { ...before, ...next };
    if (same(after, before)) return false;
    const top = this.steps().at(-1);
    const typing = at.key && top?.key === at.key ? top : null;
    if (typing && same(after, typing.before)) {
      // Back where the typing began: nothing is left to undo, and these are the same objects.
      this.put(typing.before);
      this.steps.update((steps) => steps.slice(0, -1));
    } else {
      this.put(after);
      const { heroId, part, key } = at;
      const step: Step = { text, heroId, part, key, before: typing?.before ?? before };
      this.steps.update((steps) =>
        [...(typing ? steps.slice(0, -1) : steps), step].slice(-MAX_STEPS),
      );
    }
    this.changed();
    return true;
  }

  /** Puts back what was there before the last change: the very same objects. */
  undo(): void {
    const step = this.steps().at(-1);
    if (!step) return;
    this.steps.update((steps) => steps.slice(0, -1));
    this.put(step.before);
    this.changed();
  }

  private draft(): PartyDraft {
    return { heroes: this.heroes(), fight: this.fight(), level: this.level() };
  }

  private put({ heroes, fight, level }: PartyDraft): void {
    this.heroes.set(heroes);
    this.fight.set(fight);
    this.level.set(level);
  }

  private changed(): void {
    this.notice.set('');
    if (this.writing !== null) clearTimeout(this.writing);
    this.writing = setTimeout(() => this.flush(), WRITE_DELAY_MS);
  }

  /** Writes now what is waiting to be written; the page that is left asks for it. */
  flush(): void {
    if (this.writing === null) return;
    clearTimeout(this.writing);
    this.writing = null;
    try {
      localStorage.setItem(STORAGE_KEY, writeDraft(this.draft()));
      this.kept.set(this.readable);
    } catch {
      this.kept.set(false);
    }
  }

  /**
   * Reads the kept party again: another tab may have changed it. Not while this page has
   * something the browser does not have yet. There is no way from another party back to
   * this one, so "Undo" then starts anew.
   */
  reread(): void {
    if (this.writing !== null || !this.kept()) return;
    let stored: string | null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      return;
    }
    const mine = writeDraft(this.draft());
    if (stored === mine) return;
    const theirs = readDraft(stored);
    if (!theirs || theirs === 'unreadable') return;
    // Both as they would be read, so that only what they hold can differ.
    const ours = readDraft(mine) as ReadDraft;
    if (same(theirs.draft, ours.draft)) return;
    this.put(theirs.draft);
    this.steps.set([]);
    // The ids are given anew.
    this.openId.set(null);
    this.notice.set(theirs.lost ? lostText(theirs) : '');
  }

  private restore(): void {
    let stored: string | null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      this.readable = false;
      this.kept.set(false);
      return;
    }
    const read = readDraft(stored);
    if (read === 'unreadable') this.notice.set(UNREADABLE);
    else if (read) {
      this.put(read.draft);
      if (read.lost) this.notice.set(lostText(read));
    }
  }
}
