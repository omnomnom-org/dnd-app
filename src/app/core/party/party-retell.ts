// Asks for the fights of a result once more, to be told round by round. Loads
// with the panel that shows them.

import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { Counted, ToldFight, readFights } from './party-fights';
import { PartyResult } from './party-result';
import { SIMULATE_URL, readProblem } from './party.service';
import { fightsRequest, laterEnemies } from './party-steps';
import { Example, heroNode } from './party-story';
import { Fight, Hero } from './party.model';

/**
 * The fights that can be shown, none where it refuses or tells others; or `absent`
 * where the simulator does not know the question, `changed` where its rules have
 * moved on, so that playing again helps, and `failed` where asking again may.
 */
export type Retold = ToldFight[] | 'absent' | 'changed' | 'failed';

/** What was played then, and the fights of its result to tell. */
export interface Retelling {
  heroes: readonly Hero[];
  fight: Fight;
  result: PartyResult;
  picks: readonly Example[];
}

// Refusals of the field itself, by the simulator and by this site's server.
const UNKNOWN = new Set<unknown>(['unknown-field', 'not-a-field']);

function refusal(error: unknown): Retold {
  const code = (error as { error?: { code?: unknown } | null }).error?.code;
  if (UNKNOWN.has(code)) return 'absent';
  return readProblem(error).kind === 'refused' ? [] : 'failed';
}

@Injectable({ providedIn: 'root' })
export class RetellService {
  private readonly http = inject(HttpClient);
  // By result, so that a panel shown again does not ask again.
  private readonly kept = new WeakMap<PartyResult, Retold>();

  retell({ heroes, fight, result, picks }: Retelling): Observable<Retold> {
    const known = this.kept.get(result);
    if (known) return of(known);
    const counted: Counted = {
      heroes: heroes.map((_, i) => heroNode(i)),
      enemies: laterEnemies(fight, result) ?? [],
      rules: result.rules,
    };
    return this.http.post<unknown>(SIMULATE_URL, fightsRequest(heroes, fight, result, picks)).pipe(
      map((answer) => readFights(answer, picks, counted)),
      catchError((error: unknown) => of(refusal(error))),
      tap((told) => {
        if (told !== 'failed') this.kept.set(result, told);
      }),
    );
  }
}
