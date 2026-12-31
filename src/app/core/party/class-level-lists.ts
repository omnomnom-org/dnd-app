import { HttpClient } from '@angular/common/http';
import { inject, signal, untracked } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { listProblem } from './party.service';
import { Hero } from './party.model';

export type ListState<T> =
  { status: 'loading' } | { status: 'failed'; message: string } | { status: 'ready'; list: T };

const keyOf = (classSlug: string, level: number) => `${classSlug}/${level}`;

/**
 * Lists of the simulator, one read for each class and level and kept for the
 * visit: the reads are limited per visitor. Each answer is stored under what was
 * asked, so a late one cannot stand for another level.
 */
export abstract class ClassLevelLists<T> {
  private readonly http = inject(HttpClient);
  private readonly states = signal<ReadonlyMap<string, ListState<T>>>(new Map());

  protected abstract readonly url: string;
  /** `null` for a body that is no list this page can show. */
  protected abstract read(body: unknown): T | null;

  /** Why the list could not be read, in words. */
  protected problem(error: unknown): string {
    return listProblem(error);
  }

  state(classSlug: string, level: number): ListState<T> | undefined {
    return this.states().get(keyOf(classSlug, level));
  }

  list(classSlug: string, level: number): T | null {
    const state = this.state(classSlug, level);
    return state?.status === 'ready' ? state.list : null;
  }

  readonly listOf = (hero: Hero): T | null => this.list(hero.classSlug, hero.level);

  /** Asks unless it was asked before; a failed read waits for `retry`. */
  want(classSlug: string, level: number): void {
    if (!untracked(this.states).has(keyOf(classSlug, level))) this.ask(classSlug, level);
  }

  retry(classSlug: string, level: number): void {
    if (this.state(classSlug, level)?.status === 'failed') this.ask(classSlug, level);
  }

  /** Every list that has been loaded. */
  protected *loaded(): Iterable<T> {
    for (const state of this.states().values()) {
      if (state.status === 'ready') yield state.list;
    }
  }

  private ask(classSlug: string, level: number): void {
    const key = keyOf(classSlug, level);
    const set = (state: ListState<T>) =>
      this.states.update((states) => new Map(states).set(key, state));
    set({ status: 'loading' });
    this.http
      .get<unknown>(this.url, { params: { class: classSlug, level } })
      .pipe(
        map((body): ListState<T> => {
          const list = this.read(body);
          return list ? { status: 'ready', list } : { status: 'failed', message: listProblem() };
        }),
        catchError((error: unknown) =>
          of<ListState<T>>({ status: 'failed', message: this.problem(error) }),
        ),
      )
      .subscribe(set);
  }
}
