import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulate } from '../../dev/party.fixture';
import { chanceOf } from '../core/party/party-result';
import { addHero } from '../core/party/party-roster';
import { DEFAULT_FIGHT, Hero, SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL, WAKING_AFTER_MS } from '../core/party/party.service';
import { PartyEditing } from './party-editing';
import { PartyPlay, PlayNews } from './party-play';

describe('PartyPlay', () => {
  let plays: PartyPlay;
  let editing: PartyEditing;
  let http: HttpTestingController;
  let news: PlayNews[];

  const hero = (place: number) => editing.heroes()[place];
  const party = (...classes: string[]) => {
    const heroes = classes.reduce<Hero[]>((all, slug) => addHero(all, slug, 3), []);
    editing.change('a party', { heroes });
  };
  const set = (place: number, change: Partial<Hero>) => {
    const heroes = editing.heroes().map((h, i) => (i === place ? { ...h, ...change } : h));
    editing.change('a change', { heroes });
  };
  const anotherFight = () => {
    editing.change('another fight', { fight: { ...editing.fight(), difficulty: 'high' } });
  };
  const request = () => http.expectOne(SIMULATE_URL);
  const answer = () => {
    const sent = request();
    sent.flush(simulate(sent.request.body as SimulateRequest));
    return sent.request.body as SimulateRequest;
  };
  // The mock says nothing of items: one is put into each character's answer.
  const answerWithItems = () => {
    for (let step = 0; step < 3; step++) {
      const sent = request();
      const body = simulate(sent.request.body as SimulateRequest);
      const entry = { of: 'item', name: 'cloak-of-protection', grade: 'full', text: 'Played.' };
      const members = body.members.map((member) => ({
        ...member,
        hero: { ...member.hero, fidelity: { entries: [entry] } },
      }));
      sent.flush({ ...body, members });
    }
  };
  const answerAll = () => {
    for (let step = 0; step < 3; step++) answer();
  };
  const fail = (status: number, body: object = {}, headers: Record<string, string> = {}) => {
    request().flush(body, { status, statusText: 'No', headers });
  };
  const refuse = (...errors: { field: string; message: string }[]) => {
    expect(plays.play()).toBe(true);
    fail(422, { errors });
  };
  const messages = () => plays.partyReasons().map((reason) => reason.message);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), PartyEditing, PartyPlay],
    });
    editing = TestBed.inject(PartyEditing);
    plays = TestBed.inject(PartyPlay);
    http = TestBed.inject(HttpTestingController);
    news = [];
    plays.news.subscribe((word) => news.push(word));
  });

  afterEach(() => {
    vi.useRealTimers();
    http.match((r) => r.method === 'GET');
    http.verify({ ignoreCancelled: true });
  });

  it('plays the party, and keeps what was said of each character', () => {
    party('rogue', 'wizard');
    expect(plays.playLabel()).toBe('Play');
    expect(plays.unfought()).toBe(true);
    expect(plays.shown()).toBeNull();

    expect(plays.play()).toBe(true);
    // The first word is said before the call returns.
    expect(news).toHaveLength(1);
    expect(plays.playing()).toBe(true);
    const sent = answer();
    expect(sent.party.map((member) => member.name)).toEqual(['Rogue 1', 'Wizard 1']);
    // Progress: the first step is on the page while the next ones are played.
    expect(plays.shown()?.result).toBeTruthy();
    expect(plays.playing()).toBe(true);
    answer();
    answer();

    expect(plays.playing()).toBe(false);
    expect(plays.played()?.heroes.map((h) => h.name)).toEqual(['Rogue 1', 'Wizard 1']);
    expect(plays.numbersOf(hero(1))?.hp).toBeGreaterThan(0);
    expect(plays.summaryOf(hero(1))).toBe(plays.shown()!.result!.members[1].summary);
    expect(plays.toldOf(hero(0))).toBe(true);
    expect(plays.unfought()).toBe(false);
    expect(plays.playLabel()).toBe('Play again');
    expect(news.map((word) => word.arrived)).toEqual([false, true, false, false]);
  });

  it('says that the simulator is waking up', () => {
    vi.useFakeTimers();
    party('rogue');
    plays.play();
    vi.advanceTimersByTime(WAKING_AFTER_MS - 1);
    expect(plays.shown()?.waking).toBe(false);
    vi.advanceTimersByTime(1);
    expect(plays.shown()?.waking).toBe(true);
    answerAll();
    expect(plays.shown()?.waking).toBe(false);
  });

  it('counts down before it asks once more, and can be cancelled meanwhile', () => {
    vi.useFakeTimers();
    party('rogue');
    plays.play();
    fail(429, { code: 'rate-limited' }, { 'Retry-After': '2' });
    vi.advanceTimersByTime(0);
    expect(plays.shown()?.wait?.seconds).toBe(2);
    expect(plays.playing()).toBe(true);

    plays.cancel();
    expect(plays.shown()).toMatchObject({ playing: false, wait: null, cancelled: true });
    vi.advanceTimersByTime(10_000);
    http.expectNone(SIMULATE_URL);
  });

  it('stops asking on cancel, and keeps what had arrived', () => {
    vi.useFakeTimers();
    party('rogue');
    plays.play();
    answer();
    const pending = request();
    vi.advanceTimersByTime(WAKING_AFTER_MS);
    const result = plays.shown()!.result;

    plays.cancel();
    // No answer can arrive any more.
    expect(pending.cancelled).toBe(true);
    expect(plays.shown()).toMatchObject({ playing: false, waking: false, cancelled: true });
    expect(plays.shown()!.result).toBe(result);
    expect(plays.playLabel()).toBe('Play again');
  });

  it('wakes nobody after a cancel before the first answer', () => {
    vi.useFakeTimers();
    party('rogue');
    plays.play();
    const pending = request();
    vi.advanceTimersByTime(WAKING_AFTER_MS);
    expect(plays.shown()?.waking).toBe(true);

    plays.cancel();
    expect(pending.cancelled).toBe(true);
    expect(plays.shown()).toMatchObject({ waking: false, wait: null, result: null });
  });

  it('forgets what held a fight back once one is asked for', () => {
    party('rogue');
    set(0, { name: '' });
    expect(plays.play()).toBe(false);
    set(0, { name: 'Ash' });
    refuse({ field: 'party[0].level', message: 'Bad level.' });
    expect(messages()).toEqual(['Ash, name, class, level and role: Bad level.']);
  });

  it('drops the request of a fight that another one replaces', () => {
    party('rogue');
    plays.play();
    const first = request();
    plays.play();
    expect(first.cancelled).toBe(true);
    answerAll();
    expect(plays.playing()).toBe(false);
  });

  it('stops asking when it is destroyed', () => {
    party('rogue');
    plays.play();
    const pending = request();
    TestBed.resetTestingModule();
    expect(pending.cancelled).toBe(true);
  });

  it('keeps a refusal about a character for as long as they stay as they were', () => {
    party('rogue', 'wizard');
    refuse({ field: 'party[1].level', message: 'Bad level.' });
    const [reason] = plays.partyReasons();
    expect(reason.at).toMatchObject({ id: hero(1).id, part: 'basics' });
    expect(plays.reasonsAt(hero(1))).toHaveLength(1);
    expect(plays.reasonsAt(hero(0))).toEqual([]);
    expect(plays.reportedAt(hero(1), { part: 'basics' }).map((e) => e.field)).toEqual([
      'party[1].level',
    ]);
    expect(plays.reportedAt(hero(1), { part: 'weapon' })).toEqual([]);

    // The other character and the fight have nothing to do with it.
    set(0, { level: 4 });
    anotherFight();
    expect(messages()).toHaveLength(1);
    set(1, { level: 4 });
    expect(messages()).toEqual([]);
    // With the reason gone there is nothing left to say about that fight.
    expect(plays.shown()).toBeNull();
  });

  it('keeps a refusal about the fight until the fight changes', () => {
    party('rogue');
    refuse({ field: 'enemies', message: 'Too many monsters.' });
    expect(plays.fightErrors()).toEqual(['Too many monsters.']);
    expect(messages()).toEqual([]);

    set(0, { level: 4 });
    expect(plays.fightErrors()).toEqual(['Too many monsters.']);
    anotherFight();
    expect(plays.fightErrors()).toEqual([]);
    expect(plays.shown()).toBeNull();
  });

  it('keeps a refusal about the party until the party changes', () => {
    party('rogue');
    refuse({ field: 'party', message: 'Not this party.' });
    anotherFight();
    expect(messages()).toEqual(['Not this party.']);
    expect(plays.fightErrors()).toEqual([]);
    set(0, { level: 4 });
    expect(messages()).toEqual([]);
  });

  it('keeps a refusal that says no field until anything changes', () => {
    party('rogue');
    plays.play();
    fail(422, { detail: 'Not this fight.' });
    expect(messages()).toEqual(['Not this fight.']);
    anotherFight();
    expect(messages()).toEqual([]);
  });

  it('holds the fight back where there is nobody, and asks for nothing', () => {
    expect(plays.play()).toBe(false);
    expect(messages()).toEqual(['Add a character first.']);
    http.expectNone(SIMULATE_URL);
    party('rogue');
    expect(messages()).toEqual([]);
  });

  it('holds the fight back for a character, and for the fight itself', () => {
    party('rogue', 'wizard');
    set(1, { name: ' ' });
    editing.change('no monsters', { fight: { ...DEFAULT_FIGHT, mode: 'monsters', picks: [] } });
    expect(plays.play()).toBe(false);
    expect(messages()).toEqual([
      'No name, name, class, level and role: Every character needs a name.',
    ]);
    expect(plays.reasonsAt(hero(1))).toEqual([
      { part: 'basics', field: 'hero-name', text: 'Every character needs a name.' },
    ]);
    expect(plays.fightErrors()).toEqual(['Pick at least one monster.']);
    expect(news).toEqual([]);

    set(1, { name: 'Vex' });
    expect(messages()).toEqual([]);
    expect(plays.fightErrors()).toEqual(['Pick at least one monster.']);
    editing.change('another fight', { fight: DEFAULT_FIGHT });
    expect(plays.fightErrors()).toEqual([]);
  });

  it('judges the scores of a character it held back, and of one sent to them', () => {
    party('rogue');
    set(0, { scores: { way: 'sheet', sheet: ['', '', '', '', '', ''] } });
    const scores = (stuck?: Hero) => plays.reportedAt(hero(0), { part: 'scores', stuck });
    expect(scores()).toEqual([]);
    expect(scores(hero(0))).toHaveLength(1);
    plays.play();
    expect(scores()).toHaveLength(1);
    set(0, { level: 4 });
    expect(scores()).toEqual([]);
  });

  it('tries again with the party as it was then', () => {
    expect(plays.retry()).toBe(false);
    party('rogue');
    plays.play();
    fail(500);
    set(0, { name: 'Vex' });

    expect(plays.retry()).toBe(true);
    expect(answer().party[0].name).toBe('Rogue 1');
    answer();
    answer();
    // The result is of the party as it was sent, and says so.
    expect(plays.old()).toBe('');
    set(0, { level: 4 });
    expect(plays.old()).toBe('This fight was played before you changed Vex.');
  });

  it('says that a result is from before a change, until the change is taken back', () => {
    party('rogue', 'wizard');
    plays.play();
    answerWithItems();
    expect(plays.itemsSaidOf(hero(1))).toHaveLength(1);
    expect(plays.old()).toBe('');
    expect(plays.before()).toBeNull();
    const first = plays.shown()!.result!;

    set(1, { level: 4 });
    expect(plays.old()).toBe('This fight was played before you changed Wizard 1.');
    expect(plays.isOld(hero(1))).toBe(true);
    expect(plays.isOld(hero(0))).toBe(false);
    expect(plays.itemsSaidOf(hero(1))).toEqual([]);
    editing.undo();
    expect(plays.old()).toBe('');
    expect(plays.isOld(hero(1))).toBe(false);

    plays.play();
    expect(plays.before()).toBeCloseTo((100 * first.wins) / first.runs, 0);
    answerAll();
  });

  it('gives no id twice that the numbers or the result know', () => {
    party('rogue', 'wizard');
    const last = hero(1).id;
    expect(plays.takenId()).toBe(0);
    plays.play();
    editing.change('one leaves', { heroes: [hero(0)] });
    // Known by what was asked for, before any answer.
    expect(plays.takenId()).toBe(last);
    answerAll();
    // And by the numbers, after a fight that was asked without them.
    plays.play();
    expect(plays.takenId()).toBe(last);
    request();
  });

  describe('what is kept', () => {
    const percent = ({ wins, runs }: { wins: number; runs: number }) => chanceOf(wins, runs).point;
    const played = () => {
      plays.play();
      answerAll();
      return plays.standing()!;
    };
    const before = () => plays.previous()?.result ?? null;

    beforeEach(() => party('rogue', 'wizard'));

    it('brings back the last result after a cancel before the first answer, old or not', () => {
      const first = played();
      set(0, { level: 4 });
      plays.play();
      // While nothing has come, the fight before is the one that stands.
      expect(before()).toBe(first.result);
      expect(plays.before()).toBe(percent(first.result));
      plays.look();

      plays.cancel();
      expect(plays.shown()).toMatchObject({ cancelled: true, result: null });
      expect(plays.standing()).toBe(first);
      expect(plays.stands()).toMatchObject({ cancelled: true, result: first.result });
      expect(plays.old()).toBe('This fight was played before you changed Rogue 1.');
      expect(plays.playLabel()).toBe('Play again');
      expect(plays.toldOf(hero(0))).toBe(true);
      expect(plays.lastFight()).toBe(first);
      expect(before()).toBeNull();
      // Nothing new has arrived.
      expect(plays.unseen()).toBe(false);
      editing.undo();
      expect(plays.old()).toBe('');
      request();
    });

    it('shows the fights played up to a cancel, beside the one before', () => {
      const first = played();
      anotherFight();
      plays.play();
      answer();
      answer();
      plays.cancel();
      expect(plays.standing()!.result).toBe(plays.shown()!.result);
      expect(plays.standing()!.result.runs).toBe(200);
      expect(plays.standing()!.asked.fight.difficulty).toBe('high');
      expect(before()).toBe(first.result);
      expect(plays.old()).toBe('');
      expect(plays.unseen()).toBe(true);
      request();
    });

    it('moves on only with the first answer of the next fight', () => {
      const first = played();
      anotherFight();
      plays.play();
      expect(plays.standing()).toBe(first);
      answer();
      expect(plays.standing()).not.toBe(first);
      expect(before()).toBe(first.result);
      // The one under way has not ended, so it is not the last one that did.
      expect(plays.lastFight()).toBe(first);
      answer();
      answer();
      expect(before()).toBe(first.result);
      expect(plays.lastFight()).toBe(plays.standing());
    });

    it('loses nothing to a refusal, a server that does not answer, or "Try again"', () => {
      const first = played();
      anotherFight();
      const second = played();
      set(0, { level: 4 });
      const kept = () => {
        expect(plays.standing()).toBe(second);
        expect(before()).toBe(first.result);
        expect(plays.old()).toBe('This fight was played before you changed Rogue 1.');
      };

      refuse({ field: 'party[0].level', message: 'Bad level.' });
      kept();
      plays.play();
      fail(500);
      kept();
      // The places say that this one was not played.
      expect(plays.stands()?.result).toBeNull();
      plays.retry();
      fail(500);
      kept();
      plays.retry();
      answerAll();
      expect(before()).toBe(second.result);
      expect(plays.old()).toBe('');
    });

    it('keeps the last and the one before it over ten fights in a row', () => {
      let last = played();
      for (let round = 1; round < 10; round++) {
        set(0, { level: 3 + (round % 2) });
        const next = played();
        expect(next).not.toBe(last);
        expect(before()).toBe(last.result);
        expect(plays.before()).toBe(percent(last.result));
        expect(plays.old()).toBe('');
        last = next;
      }
    });

    it('gives no id of a character again that the fight before knows', () => {
      const gone = hero(1).id;
      played();
      editing.change('one leaves', { heroes: [hero(0)] });
      played();
      expect(plays.takenId()).toBe(gone);
    });
  });
});
