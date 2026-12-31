import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Subscription } from 'rxjs';
import { PartyService, PlayState, SIMULATE_URL, readProblem } from './party.service';
import { Fight, Hero, SimulateRequest } from './party.model';

const heroes: Hero[] = [{ id: 1, name: 'Rogue 1', classSlug: 'rogue', role: 'burst', level: 5 }];
const fight: Fight = { kind: 'difficulty', difficulty: 'moderate', percent: 0, shape: 'mixed' };

const answer = (runs: number) => ({
  runs,
  winRate: { point: 0.8 },
  members: [{ side: 'party', avgDamageDealt: 10, standingRate: 1, survivalRate: 1 }],
  challenge: { enemies: [{ monsterSlug: 'ogre', name: 'Ogre', cr: 2, count: 2 }] },
});

describe('PartyService', () => {
  let service: PartyService;
  let http: HttpTestingController;
  let states: PlayState[];
  let done: boolean;
  let run: Subscription;

  const last = () => states.at(-1)!;
  const request = () => http.expectOne(SIMULATE_URL);
  const answerStep = (runs: number) => {
    const req = request();
    req.flush(answer(runs));
    return req.request.body as SimulateRequest;
  };
  const fail = (status: number, body: object = {}, headers: Record<string, string> = {}) => {
    request().flush(body, { status, statusText: 'No', headers });
    vi.advanceTimersByTime(0); // the first tick of a countdown
  };
  const play = () => {
    states = [];
    done = false;
    run = service.play(heroes, fight).subscribe({
      next: (state) => states.push(state),
      complete: () => (done = true),
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PartyService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    run?.unsubscribe();
    http.verify();
    vi.useRealTimers();
  });

  it('plays 50, 150 and 300 fights and shows the result after each', () => {
    play();
    const first = answerStep(50);
    expect([first.runs, first.seed]).toEqual([50, 1]);
    expect(first.challenge).toBeDefined();
    expect(last()).toMatchObject({ playing: true, result: { runs: 50, wins: 40 } });

    const second = answerStep(150);
    expect([second.runs, second.seed]).toEqual([150, 2]);
    expect(second.challenge).toBeUndefined();
    expect(second.enemies).toEqual([{ monsterSlug: 'ogre', count: 2 }]);

    expect(answerStep(300).seed).toBe(3);
    expect(last()).toMatchObject({ playing: false, result: { runs: 500, wins: 400 } });
    expect(done).toBe(true);
  });

  it('says after 3 seconds that the simulator is waking up', () => {
    play();
    vi.advanceTimersByTime(2999);
    expect(last().waking).toBe(false);
    vi.advanceTimersByTime(1);
    expect(last().waking).toBe(true);
    answerStep(50);
    expect(last().waking).toBe(false);
    run.unsubscribe();
    request();
  });

  it('stops 45 seconds after the first answer, not counting the waking', () => {
    play();
    vi.advanceTimersByTime(100_000);
    answerStep(50);
    vi.advanceTimersByTime(30_000);
    answerStep(150);
    // 30 s since the first answer: the third step is still started.
    vi.advanceTimersByTime(20_000);
    answerStep(300);
    expect(last().result?.runs).toBe(500);

    play();
    answerStep(50);
    vi.advanceTimersByTime(45_000);
    answerStep(150);
    expect(last()).toMatchObject({ playing: false, result: { runs: 200 } });
    expect(done).toBe(true);
  });

  it('asks once more after a 502 and counts the step only once', () => {
    play();
    answerStep(50);
    fail(502, {}, { 'Retry-After': '7' });
    expect(last().wait?.seconds).toBe(7);
    vi.advanceTimersByTime(6999);
    http.expectNone(SIMULATE_URL);
    vi.advanceTimersByTime(1);
    expect(answerStep(150).seed).toBe(2);
    answerStep(300);
    expect(last().result).toMatchObject({ runs: 500, wins: 400 });
  });

  it('waits 5 seconds after a 503 without Retry-After, and gives up the second time', () => {
    play();
    fail(503);
    vi.advanceTimersByTime(5000);
    fail(503);
    expect(last()).toMatchObject({
      playing: false,
      result: null,
      failure: { kind: 'unreachable', message: 'The simulator did not answer. Nothing is lost.' },
    });
    expect(done).toBe(true);
  });

  it('counts down after a 429, with the sentence for its code', () => {
    play();
    fail(429, { code: 'rate-limited' }, { 'Retry-After': '60' });
    expect(last().wait).toEqual({
      seconds: 60,
      // Without its advice: the countdown says when.
      message: 'Too many fights in a short time, from your connection or from everybody together.',
    });
    expect(last().waking).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(last().wait?.seconds).toBe(59);
    // Longer than the simulator would take to wake: waiting is not waking.
    vi.advanceTimersByTime(3000);
    expect(last().waking).toBe(false);
    vi.advanceTimersByTime(56_000);
    answerStep(50);
    run.unsubscribe();
    request();
  });

  it.each([
    [
      'rate-limited',
      429,
      'Too many fights in a short time, from your connection or from everybody together.',
      'Too many fights in a short time, from your connection or from everybody together. Try again in a minute.',
    ],
    [
      'busy',
      429,
      'The simulator is busy with other people’s fights.',
      'The simulator is busy with other people’s fights. Try again in a moment.',
    ],
    [
      'restarting',
      503,
      'The simulator is restarting.',
      'The simulator is restarting. Try again in a minute.',
    ],
    ['', 429, 'Too many fights at once.', 'Too many fights at once. Try again in a moment.'],
  ])('has its own sentence for "%s"', (code, status, waiting, message) => {
    play();
    fail(status, { code }, { 'Retry-After': '1' });
    // The countdown says when, so the wait does not say "try again" too.
    expect(last().wait?.message).toBe(waiting);
    vi.advanceTimersByTime(1000);
    fail(status, { code }, { 'Retry-After': '1' });
    expect(last().failure?.message).toBe(message);
  });

  it('waits a minute after a 429 without Retry-After', () => {
    play();
    fail(429);
    expect(last().wait?.seconds).toBe(60);
    vi.advanceTimersByTime(60_000);
    answerStep(50);
    run.unsubscribe();
    request();
  });

  it('never waits longer than a minute', () => {
    play();
    fail(429, {}, { 'Retry-After': '3600' });
    expect(last().wait?.seconds).toBe(60);
    vi.advanceTimersByTime(60_000);
    answerStep(50);
    run.unsubscribe();
    request();
  });

  it('counts a wait against the 45 seconds', () => {
    play();
    answerStep(50);
    fail(429, {}, { 'Retry-After': '60' });
    vi.advanceTimersByTime(60_000);
    answerStep(150);
    expect(last()).toMatchObject({ playing: false, result: { runs: 200 } });
    http.expectNone(SIMULATE_URL);
  });

  it.each([400, 413, 422])('takes a %i as a refusal of the fight', (status) => {
    play();
    fail(status);
    expect(last()).toMatchObject({
      playing: false,
      failure: { kind: 'refused', message: 'The simulator cannot play this fight.' },
    });
  });

  it('does not ask a closed page again', () => {
    play();
    fail(503, { code: 'closed' }, { 'Retry-After': '1' });
    expect(last()).toMatchObject({
      playing: false,
      failure: { message: 'The encounter simulator is switched off for now. Nothing is lost.' },
    });
  });

  it('shows what is there when a later step is too expensive', () => {
    play();
    answerStep(50);
    fail(422, { code: 'too-expensive', detail: '120 seconds were not enough.' });
    expect(last()).toMatchObject({
      playing: false,
      result: { runs: 50 },
      failure: { kind: 'refused', message: '120 seconds were not enough.' },
    });
  });

  it('shows what is there on a time-out, without asking again', () => {
    play();
    answerStep(50);
    fail(504);
    expect(last()).toMatchObject({ playing: false, result: { runs: 50 } });
  });

  it('says a choice of the request in the words of the page', () => {
    const said = 'a single Javelin is thrown once and then lies there: choose on "main"';
    const problem = readProblem(
      new HttpErrorResponse({
        status: 422,
        error: { errors: [{ field: 'party', message: said }] },
      }),
    );
    expect(problem.errors[0].message).toBe(
      'a single Javelin is thrown once and then lies there: choose “Main weapon”',
    );
  });

  it('passes on the errors of a refused fight', () => {
    play();
    fail(422, {
      success: false,
      errors: [{ field: 'party[0].name', message: 'No such letters.' }, { nonsense: 1 }],
    });
    expect(last().failure?.errors).toEqual([
      { field: 'party[0].name', message: 'No such letters.' },
    ]);
  });

  it('does not take a page for an answer', () => {
    play();
    request().flush('<html></html>');
    expect(last()).toMatchObject({
      playing: false,
      result: null,
      failure: { kind: 'unreachable' },
    });
  });

  it('stops after one step when the answer names no monsters to go on with', () => {
    play();
    request().flush({ ...answer(50), challenge: undefined });
    expect(last()).toMatchObject({ playing: false, result: { runs: 50 } });
  });

  it('drops the request under way when the play is left', () => {
    play();
    const req = request();
    run.unsubscribe();
    expect(req.cancelled).toBe(true);
  });

  it('asks for one monster, once, to wake the simulator, whatever it answers', () => {
    service.warmUp();
    service.warmUp();
    const req = http.expectOne('/api/party/monsters?limit=1');
    expect(req.request.method).toBe('GET');
    // An answer from the browser's cache would leave the simulator asleep.
    expect(req.request.cache).toBe('no-store');
    req.flush({}, { status: 502, statusText: 'No' });
  });
});
