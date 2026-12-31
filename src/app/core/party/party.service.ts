import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';
import {
  Observable,
  catchError,
  combineLatest,
  concat,
  concatMap,
  map,
  of,
  startWith,
  takeWhile,
  timer,
} from 'rxjs';
import { FieldError } from './party-errors';
import { buildRequest } from './party-request';
import { PartyResult, readAnswer } from './party-result';
import { STEPS, hasNextStep, laterEnemies, mergeResults } from './party-steps';
import { Enemy, Fight, Hero, MonsterInfo, SimulateRequest } from './party.model';

export const SIMULATE_URL = '/api/party/simulate';
export const WAKING_AFTER_MS = 3000;
/** However long the answer asks, the page waits no longer than this. */
export const MAX_WAIT_SECONDS = 60;

export interface Failure {
  message: string;
  /** `refused`: the simulator will not play this. `unreachable`: trying again may help. */
  kind: 'refused' | 'unreachable';
  errors: FieldError[];
}

export interface PlayState {
  playing: boolean;
  waking: boolean;
  /** Set while the page waits to ask once more. */
  wait: { seconds: number; message: string } | null;
  result: PartyResult | null;
  failure: Failure | null;
  /** Set by the page when the person stops the play. */
  cancelled?: boolean;
}

interface Refusal extends Failure {
  /** Seconds to wait before asking once more, or `null` to give up at once. */
  retryAfter: number | null;
}

interface Progress {
  result: PartyResult;
  enemies: Enemy[];
  firstAnswerAt: number;
}

const idle: PlayState = {
  playing: true,
  waking: false,
  wait: null,
  result: null,
  failure: null,
};

// What this site's own server refuses (functions/_lib/party-proxy.ts). The page
// does not send such requests, unless the two come from different releases.
const MISMATCH = 'This page is out of date. Reload it and try again.';

const SENTENCES: Record<string, string> = {
  // One code for two limits: the visitor's own, and the one all visitors share.
  'rate-limited':
    'Too many fights in a short time, from your connection or from everybody together. Try again in a minute.',
  busy: 'The simulator is busy with other people’s fights. Try again in a moment.',
  closed: 'The encounter simulator is switched off for now. Nothing is lost.',
  restarting: 'The simulator is restarting. Try again in a minute.',
  'payload-too-large': 'This fight is too large to send.',
  'not-an-object': MISMATCH,
  'not-a-field': MISMATCH,
  'runs-out-of-range': MISMATCH,
  'not-json': MISMATCH,
  'method-not-allowed': MISMATCH,
  'unknown-query': MISMATCH,
  'other-site': 'The server only takes fights from this site. Reload the page and try again.',
  'no-address': 'The server cannot tell where this request comes from. Try again later.',
};

const NO_ANSWER = 'The simulator did not answer. Nothing is lost.';
const UNREADABLE = 'The simulator sent an answer this page cannot read.';
// A refusal that names a choice by its word in the request, in the words of the page.
const inWords = (message: string) => message.replace('on "main"', '“Main weapon”');
// Left out while the countdown says the same.
const ADVICE = / Try again[^.]*\.$/;

export function readProblem(error: unknown): Refusal {
  const response = error instanceof HttpErrorResponse ? error : null;
  const status = response?.status ?? 0;
  const body = (response?.error ?? {}) as { code?: unknown; detail?: unknown; errors?: unknown };
  const code = typeof body.code === 'string' ? body.code : '';
  const refused = status === 400 || status === 413 || status === 422;
  const errors =
    refused && Array.isArray(body.errors)
      ? body.errors
          .map((e: { field?: unknown; message?: unknown } | null) => ({
            field: typeof e?.field === 'string' ? e.field : '',
            message: typeof e?.message === 'string' ? inWords(e.message) : '',
          }))
          .filter((e) => e.message)
      : [];

  let message = SENTENCES[code];
  if (!message && refused) {
    message =
      typeof body.detail === 'string' && body.detail
        ? body.detail
        : 'The simulator cannot play this fight.';
  }
  if (!message && status === 429) message = 'Too many fights at once. Try again in a moment.';

  let retryAfter: number | null = null;
  if (code !== 'closed' && [429, 502, 503].includes(status)) {
    const header = Number.parseInt(response?.headers.get('Retry-After') ?? '', 10);
    retryAfter = Math.min(MAX_WAIT_SECONDS, header > 0 ? header : status === 429 ? 60 : 5);
  }
  return {
    message: message ?? NO_ANSWER,
    kind: refused ? 'refused' : 'unreachable',
    errors,
    retryAfter,
  };
}

/**
 * Why a list could not be read, for the spells and the monsters alike. No
 * `error`: the answer came, and it is not a list.
 */
export function listProblem(error?: unknown): string {
  // A resource hands an HTTP error on as the cause of its own.
  const given = (error as { cause?: unknown } | undefined)?.cause ?? error;
  const status = given instanceof HttpErrorResponse ? given.status : 0;
  if (given === undefined || (status >= 200 && status < 300)) return UNREADABLE;
  const { message } = readProblem(given);
  return message === NO_ANSWER
    ? 'The simulator did not answer. Your party and your picks stay.'
    : message;
}

@Injectable({ providedIn: 'root' })
export class PartyService {
  private readonly http = inject(HttpClient);
  private warm = false;

  /**
   * Wakes the simulator's container while the person fills in the party. The
   * answer is not used, and a failure does not matter.
   */
  warmUp(): void {
    if (this.warm) return;
    this.warm = true;
    // Not from the browser's cache, which would leave the simulator asleep.
    this.http
      .get('/api/party/monsters', { params: { limit: 1 }, cache: 'no-store' })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  /** Monsters by name; idle below two letters. Call in an injection context. */
  monsters(query: Signal<string>) {
    return httpResource<{ items: MonsterInfo[]; nextCursor: string | null }>(() => {
      const q = query().trim();
      return q.length < 2 ? undefined : { url: '/api/party/monsters', params: { q, limit: 20 } };
    });
  }

  /**
   * Plays the fight in steps and emits where it stands. Unsubscribing cancels
   * the request that is under way, so a late answer cannot arrive.
   */
  play(heroes: readonly Hero[], fight: Fight): Observable<PlayState> {
    const waking$ = timer(WAKING_AFTER_MS).pipe(
      map(() => true),
      startWith(false),
    );
    return combineLatest([this.step(heroes, fight, 0, null).pipe(startWith(idle)), waking$]).pipe(
      map(([state, late]) => ({
        ...state,
        waking: late && !state.result && !state.failure && !state.wait,
      })),
      takeWhile((state) => state.playing, true),
    );
  }

  private step(
    heroes: readonly Hero[],
    fight: Fight,
    index: number,
    before: Progress | null,
  ): Observable<PlayState> {
    const body = buildRequest(heroes, fight, STEPS[index], before?.enemies);
    const soFar = before?.result ?? null;
    return this.ask(body, soFar).pipe(
      concatMap((reply) => {
        if (!('body' in reply)) return of(reply);
        const answer = readAnswer(reply.body);
        if (!answer) {
          const failure: Failure = {
            message: UNREADABLE,
            kind: 'unreachable',
            errors: [],
          };
          return of({ ...idle, playing: false, result: soFar, failure });
        }
        const result = before ? mergeResults(before.result, answer) : answer;
        const firstAnswerAt = before?.firstAnswerAt ?? Date.now();
        const enemies = before?.enemies ?? laterEnemies(fight, answer);
        if (!enemies || !hasNextStep(index, Date.now() - firstAnswerAt)) {
          return of({ ...idle, playing: false, result });
        }
        return concat(
          of({ ...idle, result }),
          this.step(heroes, fight, index + 1, { result, enemies, firstAnswerAt }),
        );
      }),
    );
  }

  // One request, asked a second time when the answer says that waiting helps.
  private ask(
    body: SimulateRequest,
    soFar: PartyResult | null,
    again = false,
  ): Observable<{ body: unknown } | PlayState> {
    return this.http.post<unknown>(SIMULATE_URL, body).pipe(
      map((answer) => ({ body: answer })),
      catchError((error: unknown) => {
        const { retryAfter, ...failure } = readProblem(error);
        if (again || retryAfter === null) {
          return of({ ...idle, playing: false, result: soFar, failure });
        }
        const reason = failure.message.replace(ADVICE, '');
        const countdown = timer(0, 1000).pipe(
          takeWhile((tick) => tick < retryAfter),
          map((tick) => ({
            ...idle,
            result: soFar,
            wait: { seconds: retryAfter - tick, message: reason },
          })),
        );
        return concat(countdown, this.ask(body, soFar, true));
      }),
    );
  }
}
