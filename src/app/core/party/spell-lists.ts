import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal, untracked } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { Spell, SpellList, readSpellList } from './party-spells';
import { listProblem } from './party.service';
import { Hero } from './party.model';

export const SPELLS_URL = '/api/party/spells';

export type ListState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; list: SpellList };

const keyOf = (classSlug: string, level: number) => `${classSlug}/${level}`;

/**
 * The simulator's spell lists, one read for each class and level and kept for
 * the visit: the reads are limited per visitor. Each answer is stored under what
 * was asked, so a late one cannot stand for another level.
 */
@Injectable({ providedIn: 'root' })
export class SpellLists {
  private readonly http = inject(HttpClient);
  private readonly states = signal<ReadonlyMap<string, ListState>>(new Map());

  state(classSlug: string, level: number): ListState | undefined {
    return this.states().get(keyOf(classSlug, level));
  }

  list(classSlug: string, level: number): SpellList | null {
    const state = this.state(classSlug, level);
    return state?.status === 'ready' ? state.list : null;
  }

  readonly listOf = (hero: Hero): SpellList | null => this.list(hero.classSlug, hero.level);

  /** A spell of any list that has been loaded. */
  readonly spell = (slug: string): Spell | undefined => {
    for (const state of this.states().values()) {
      if (state.status !== 'ready') continue;
      const spell = state.list.spells.find((s) => s.slug === slug);
      if (spell) return spell;
    }
    return undefined;
  };

  /** Asks unless it was asked before; a failed read waits for `retry`. */
  want(classSlug: string, level: number): void {
    if (!untracked(this.states).has(keyOf(classSlug, level))) this.ask(classSlug, level);
  }

  retry(classSlug: string, level: number): void {
    if (this.state(classSlug, level)?.status === 'failed') this.ask(classSlug, level);
  }

  private ask(classSlug: string, level: number): void {
    const key = keyOf(classSlug, level);
    const set = (state: ListState) =>
      this.states.update((states) => new Map(states).set(key, state));
    set({ status: 'loading' });
    this.http
      .get<unknown>(SPELLS_URL, { params: { class: classSlug, level } })
      .pipe(
        map((body): ListState => {
          const list = readSpellList(body);
          return list ? { status: 'ready', list } : { status: 'failed', message: listProblem() };
        }),
        catchError((error: unknown) =>
          of<ListState>({ status: 'failed', message: listProblem(error) }),
        ),
      )
      .subscribe(set);
  }
}
