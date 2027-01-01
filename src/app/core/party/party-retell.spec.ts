import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIGHT_62, exampleFor, toldFight } from './party-fights.fixture';
import { PartyResult } from './party-result';
import { RetellService, Retelling, Retold } from './party-retell';
import { SIMULATE_URL } from './party.service';
import { Fight, Hero, SimulateRequest } from './party.model';

const heroes: Hero[] = ['fighter', 'cleric', 'wizard', 'rogue'].map((classSlug, i) => ({
  id: i + 1,
  name: '',
  classSlug,
  role: 'tank',
  level: 5,
}));
const fight: Fight = { kind: 'difficulty', difficulty: 'moderate', percent: 0, shape: 'mixed' };
const told = toldFight(FIGHT_62, 3, 62, 0);

const resultOf = () =>
  ({
    rules: 7,
    fight: {
      enemies: [
        { slug: 'young-black-dragon', count: 1 },
        { slug: 'wyvern', count: 1 },
      ],
    },
  }) as unknown as PartyResult;

describe('RetellService', () => {
  let service: RetellService;
  let http: HttpTestingController;
  let answers: Retold[];
  let asked: Retelling;

  const ask = (retelling = asked) =>
    service.retell(retelling).subscribe((answer) => answers.push(answer));
  const answer = { engine: { rulesVersion: 7 }, storyFights: [told] };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RetellService);
    http = TestBed.inject(HttpTestingController);
    answers = [];
    asked = { heroes, fight, result: resultOf(), picks: [exampleFor(told)] };
  });

  afterEach(() => http.verify());

  it('asks for one run of what was played, with the fights to tell', () => {
    ask();
    const req = http.expectOne(SIMULATE_URL);
    const body = req.request.body as SimulateRequest;

    expect(req.request.method).toBe('POST');
    expect([body.runs, body.story, body.storyFights]).toEqual([1, false, [{ seed: 3, run: 62 }]]);
    expect(body.enemies).toEqual([
      { monsterSlug: 'young-black-dragon', count: 1 },
      { monsterSlug: 'wyvern', count: 1 },
    ]);
    req.flush(answer);
    expect(answers).toEqual([[expect.objectContaining({ example: asked.picks[0] })]]);
  });

  it('asks once for a result, and again for another one', () => {
    ask();
    http.expectOne(SIMULATE_URL).flush(answer);
    ask();
    expect(answers[1]).toBe(answers[0]);

    ask({ ...asked, result: resultOf() });
    http.expectOne(SIMULATE_URL).flush(answer);
    expect(answers).toHaveLength(3);
  });

  it('asks nothing once nobody waits for the answer', () => {
    ask().unsubscribe();

    expect(http.expectOne(SIMULATE_URL).cancelled).toBe(true);
    expect(answers).toEqual([]);
  });

  it.each<[number, object, Retold]>([
    [422, { code: 'unknown-field' }, 'absent'],
    [400, { code: 'not-a-field' }, 'absent'],
    [422, { code: 'limit-exceeded' }, 'changed'],
    [400, { code: 'invalid-request' }, 'changed'],
    [429, { code: 'busy' }, 'failed'],
    [503, { code: 'closed' }, 'failed'],
    [502, {}, 'failed'],
    [0, {}, 'failed'],
  ])('reads a refusal with %i %j as %s', (status, body, said) => {
    ask();
    http.expectOne(SIMULATE_URL).flush(body, { status, statusText: 'No' });

    expect(answers).toEqual([said]);
  });

  it('asks again after a failure, and not after an answer that cannot be shown', () => {
    ask();
    http.expectOne(SIMULATE_URL).flush('', { status: 502, statusText: 'No' });
    ask();
    http.expectOne(SIMULATE_URL).flush({ engine: { rulesVersion: 8 }, storyFights: [told] });
    ask();

    expect(answers).toEqual(['failed', 'changed', 'changed']);
  });
});
