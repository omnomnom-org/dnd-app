import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { FightFacts, PartyResult, readAnswer } from '../core/party/party-result';
import { Fight, Hero, Shape } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { FightResult } from './fight-result';

describe('FightResult', () => {
  let fixture: ComponentFixture<FightResult>;
  let page: HTMLElement;

  const heroes: Hero[] = [
    { id: 1, name: 'Ash', classSlug: 'wizard', role: 'controller', level: 5 },
    { id: 2, name: 'Bo', classSlug: 'rogue', role: 'burst', level: 5 },
  ];
  const byDifficulty = (percent: number): Fight => ({
    kind: 'difficulty',
    difficulty: 'moderate',
    percent,
    shape: 'mixed',
  });

  const member = (hero: object = {}) => ({ side: 'party', avgDamageDealt: 10, hero });
  function result(
    facts: Partial<FightFacts> = {},
    { runs = 200, wins = 156, members = [member(), member()] } = {},
  ): PartyResult {
    const read = readAnswer({ runs, winRate: { point: wins / runs }, members })!;
    return { ...read, fight: { ...read.fight, ...facts } };
  }

  const state = (change: Partial<PlayState> = {}): PlayState => ({
    playing: false,
    waking: false,
    wait: null,
    result: result(),
    failure: null,
    ...change,
  });
  const show = (change: Partial<PlayState> = {}, fight = byDifficulty(0), party = heroes) => {
    fixture.componentRef.setInput('state', state(change));
    fixture.componentRef.setInput('played', { heroes: party, fight });
    fixture.detectChanges();
  };
  const text = () => page.textContent!.replace(/\s+/g, ' ');
  const said = () => page.querySelector('[role="status"]')!.textContent!.trim();
  const row = (i: number) =>
    page.querySelectorAll('.members li')[i].textContent!.replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FightResult] }).compileComponents();
    fixture = TestBed.createComponent(FightResult);
    fixture.detectChanges();
    page = fixture.nativeElement;
  });

  const budget = { low: 2000, moderate: 3000, high: 4400 };

  it.each([
    [25, 0, 'Moderate, 25% more; these monsters come to the plain Moderate budget.'],
    [25, 20, 'Moderate, 25% more; these monsters come to 20% more than a plain Moderate fight.'],
    [-25, -4, 'Moderate, 25% less; these monsters come to 4% less than a plain Moderate fight.'],
    [0, 0, 'Moderate; these monsters come to the plain Moderate budget.'],
  ])('says what %i%% asked and %i%% reached are compared with', (asked, reached, sentence) => {
    // An XP that would give another figure: the simulator's own counts.
    show({ result: result({ xp: 100, budget, reachedPercent: reached }) }, byDifficulty(asked));
    expect(text()).toContain(`You asked for ${sentence}`);
  });

  it('works the figure out against the budget asked for when the answer names none', () => {
    show({ result: result({ xp: 3600, budget }) });
    expect(text()).toContain('come to 20% more than a plain Moderate fight.');
    expect(text()).toContain(
      'By the book a Low fight for this party is worth 2,000 XP, a Moderate one 3,000 and a High one 4,400.',
    );
  });

  it('says when a percentage changed nothing, and only then', () => {
    const same = 'No group fits the change. This is the same fight.';
    const unchanged = result({ sameAsUnchanged: true });
    show({ result: unchanged }, byDifficulty(25));
    expect(text()).toContain(same);
    show({ result: unchanged }, byDifficulty(0));
    expect(text()).not.toContain(same);
    show({}, byDifficulty(25));
    expect(text()).not.toContain(same);
  });

  const byRating = (shape: Shape, cr = 5): Fight => ({ kind: 'cr', cr, shape });

  it.each([
    [5, -4, 'Challenge Rating 5; these monsters come to 4% less XP than one such monster.'],
    [0.25, 20, 'Challenge Rating 1/4; these monsters come to 20% more XP than one such monster.'],
  ])('says for a group how far rating %s was reached', (cr, reached, sentence) => {
    const facts = { xp: 1720, budget, reachedPercent: reached, sameAsUnchanged: true };
    for (const shape of ['pack', 'swarm', 'mixed'] as const) {
      show({ result: result(facts) }, byRating(shape, cr));
      expect(text(), shape).toContain(`You asked for ${sentence}`);
    }
    expect(text()).toContain('1,720 XP.');
    expect(text()).toContain('a Low fight for this party is worth 2,000 XP');
    expect(text()).not.toContain('This is the same fight.');
    expect(text()).not.toContain('plain');
  });

  it.each([
    ['one monster', byRating('single'), -4],
    ['a group worth exactly as much', byRating('pack'), 0],
    ['an answer without the figure', byRating('pack'), null],
  ])('says nothing of the kind for %s', (_, fight, reached) => {
    show({ result: result({ xp: 1800, budget, reachedPercent: reached }) }, fight);
    expect(text()).toContain('1,800 XP.');
    expect(text()).not.toContain('You asked for');
  });

  it('shows the warnings and what is not fully played', () => {
    const fidelity = {
      entries: [{ name: 'Spellcasting', grade: 'not-played', text: 'No slots.' }],
    };
    show({
      result: result(
        { warnings: ['Careful with this one.'] },
        { members: [member(), member({ fidelity })] },
      ),
    });
    expect(page.querySelector('.warnings')!.textContent).toContain('Careful with this one.');
    expect(row(1)).toContain('Not fully played: Spellcasting: No slots.');
  });

  it('gives each row the name of its character', () => {
    show();
    expect([...page.querySelectorAll('.members__name')].map((e) => e.textContent)).toEqual([
      'Ash',
      'Bo',
    ]);
  });

  it('says once to compare with the sheet, and gives each the numbers', () => {
    const hero = {
      maxHp: 52,
      ac: 15,
      weaponName: 'Shortbow',
      armorName: 'Leather Armor',
      from: { weaponName: 'role', armorName: 'standard' },
    };
    show({ result: result({}, { members: [member(hero), member(hero)] }) });
    expect(text().split('they cannot be typed in yet')).toHaveLength(2);
    for (const i of [0, 1]) {
      expect(row(i)).toContain('52 Hit Points, Armor Class 15.');
      expect(row(i)).toContain('By role: Shortbow. Class standard: Leather Armor.');
      expect(row(i)).not.toContain('sheet');
    }
    show();
    expect(text()).not.toContain('sheet');
  });

  it('warns about spells above level 3 from level 6 on, not at 5', () => {
    const sentence = 'Spells above level 3 are not played yet';
    show();
    expect(text()).not.toContain(sentence);
    show({}, byDifficulty(0), [{ ...heroes[0], level: 6 }, heroes[1]]);
    expect(row(0)).toContain(sentence);
    expect(row(1)).not.toContain(sentence);
  });

  it('draws the range from its low to its high end', () => {
    show();
    const fill = page.querySelector<HTMLElement>('.range__fill')!;
    // 156 of 200 fights: 72% to 83%.
    expect([fill.style.left, fill.style.width]).toEqual(['72%', '11%']);
    expect(page.querySelector<HTMLElement>('.range__mark')!.style.left).toBe('78%');
  });

  it('shows the countdown and that the simulator is waking up', () => {
    show({ playing: true, result: null, wait: { seconds: 9, message: 'Busy.' } });
    expect(text()).toContain('Busy. Trying again in 9 s.');
    expect(said()).toBe('Busy. Trying again shortly.');
    const waking = 'The simulator is waking up. This can take up to two minutes.';
    show({ playing: true, result: null, waking: true });
    expect(page.querySelector('.flavor')!.textContent).toBe(waking);
    expect(said()).toBe(waking);
  });

  const range = 'With this many fights the true number lies most likely between 72% and 83%.';
  const failure = { message: 'No answer.', kind: 'unreachable' as const, errors: [] };

  it.each<[string, Partial<PlayState>, string]>([
    ['before the first answer', { playing: true, result: null }, 'Playing the fight.'],
    ['while playing', { playing: true }, `78% of 200 fights won. ${range} Still playing.`],
    ['at the end', {}, `78% of 200 fights won. ${range}`],
    [
      'when every fight was won',
      { result: result({}, { wins: 200 }) },
      'at least 98%. The party won all 200 fights.',
    ],
    [
      'when stopped early',
      { failure },
      `Stopped early. No answer. 78% of 200 fights won. ${range}`,
    ],
    ['when nothing came', { result: null, failure }, 'No answer.'],
    ['when cancelled', { cancelled: true }, `Cancelled. 78% of 200 fights won. ${range}`],
    ['when cancelled before an answer', { cancelled: true, result: null }, 'Cancelled.'],
  ])('tells a screen reader where it stands %s', (_, change, sentence) => {
    show(change);
    expect(said()).toBe(sentence);
  });

  it('shows how to begin again after a cancel without a result', () => {
    show({ cancelled: true, result: null });
    expect(text()).toContain('Play a fight to see how it goes.');
  });
});
