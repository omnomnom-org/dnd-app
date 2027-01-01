import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { FightFacts, PartyResult, readAnswer } from '../core/party/party-result';
import { Fight, Hero, Shape } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { FightResult, announced } from './fight-result';
import { CLOSE_50 } from '../core/party/party-story.fixture';
import {
  CLOSE_SIDES,
  CLOSE_STEPS,
  LOST_SIDES,
  LOST_STEPS,
} from '../core/party/party-facts.fixture';
import { CLOSE_500 } from '../core/party/party-flows.fixture';
import { FEAT_HERO } from '../../dev/party.fixture';
import { ITEM_HEROES } from '../../dev/party-items.fixture';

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
  let shown: PlayState;
  const show = (change: Partial<PlayState> = {}, fight = byDifficulty(0), party = heroes) => {
    shown = state(change);
    const { result } = shown;
    fixture.componentRef.setInput('state', shown);
    const standing = result && { played: { heroes: party, fight }, result };
    fixture.componentRef.setInput('standing', standing);
    fixture.detectChanges();
  };
  const text = () => page.textContent!.replace(/\s+/g, ' ');
  // The page's one live region says it; this is the sentence it is given.
  const said = () => announced(shown);
  const row = (i: number) =>
    page.querySelectorAll('.members li')[i].textContent!.replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FightResult],
      providers: [provideRouter([])],
    }).compileComponents();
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
      'For this party: Low up to 2,000 Moderate up to 3,000 High up to 4,400',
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
    expect(text()).toContain('1,720 XP, within Low.');
    expect(text()).toContain('For this party: Low up to 2,000');
    expect(text()).not.toContain('This is the same fight.');
    expect(text()).not.toContain('plain');
  });

  it.each([
    ['one monster', byRating('single'), -4],
    ['a group worth exactly as much', byRating('pack'), 0],
    ['an answer without the figure', byRating('pack'), null],
  ])('says nothing of the kind for %s', (_, fight, reached) => {
    show({ result: result({ xp: 1800, budget, reachedPercent: reached }) }, fight);
    expect(text()).toContain('1,800 XP, within Low.');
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

  const headings = () =>
    [...page.querySelectorAll('.members__name')].map((e) => e.parentElement!.textContent!.trim());

  it('gives each row the name of its character, with their class and level beside it', () => {
    show();
    expect([...page.querySelectorAll('.members__name')].map((e) => e.textContent)).toEqual([
      'Ash',
      'Bo',
    ]);
    expect(headings()).toEqual(['Ash, Wizard 5', 'Bo, Rogue 5']);
  });

  it('gives a character without a name their class alone, and nothing where none is known', () => {
    show({}, byDifficulty(0), [{ ...heroes[0], name: ' ' }]);
    expect(headings()).toEqual(['Wizard 5', '']);
  });

  it('says once to compare with the sheet, and gives each the numbers', () => {
    const hero = {
      maxHp: 52,
      ac: 15,
      scores: null,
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

  const above =
    'The standard list has no spell above level 3, so this character is weaker here than at your table. You can pick stronger spells yourself.';

  it('says from level 7 on that the standard list stops at level 3, not before', () => {
    for (const level of [5, 6]) {
      show({}, byDifficulty(0), [{ ...heroes[0], level }, heroes[1]]);
      expect(text(), `level ${level}`).not.toContain(above);
    }
    show({}, byDifficulty(0), [{ ...heroes[0], level: 7 }, heroes[1]]);
    expect(row(0)).toContain(above);
    expect(row(1)).not.toContain(above);
  });

  it('does not say it of a character whose spells are picked', () => {
    const picked = { ...heroes[0], level: 7, spells: { cantrips: [], prepared: [] } };
    show({}, byDifficulty(0), [picked, heroes[1]]);
    expect(row(0)).not.toContain(above);
  });

  const spell = (name: string, grade: string, text: string) => ({
    of: 'spell',
    name,
    grade,
    text,
  });
  // The blocks say which spells are always there, as the simulator's answer does.
  const played = (entries: object[], text?: string) => ({
    spells: [{ alwaysPrepared: ['aid'] }],
    fidelity: { text, entries },
  });
  const groups = (i: number) =>
    [...page.querySelectorAll('.members > li')[i].querySelectorAll('details')].map((details) => ({
      open: details.open,
      title: details.querySelector('summary')!.textContent!.replace(/\s+/g, ' ').trim(),
      shared: details.querySelector('p')?.textContent!.trim(),
      rows: [...details.querySelectorAll('li')].map((li) => li.textContent!.trim()),
    }));

  it('keeps the spells played in part apart from those not played', () => {
    const picked = { ...heroes[0], spells: { cantrips: [], prepared: ['shield', 'sleep'] } };
    const entries = [
      spell('spells', 'partial', '3 of these 4 are played.'),
      spell('fireball', 'full', 'Played by its rules.'),
      spell('shield', 'partial', 'Only the bonus to Armor Class.'),
      spell('sleep', 'not-played', 'The simulator does not play this spell yet.'),
      spell('aid', 'no-effect', 'It changes nothing in a fight.'),
    ];
    show({ result: result({}, { members: [member(played(entries)), member()] }) }, undefined, [
      picked,
      heroes[1],
    ]);
    expect(groups(0)).toEqual([
      {
        open: false,
        title: '1 spell played only in part',
        shared: undefined,
        rows: ['Shield: Only the bonus to Armor Class.'],
      },
      {
        open: false,
        title: '2 spells not played',
        shared: undefined,
        rows: ['Sleep: Not played yet.', 'Aid (always prepared): It changes nothing in a fight.'],
      },
    ]);
    expect(groups(1)).toEqual([]);
  });

  it('says a note that is the same for all of a group once', () => {
    const entries = ['hunters-mark', 'goodberry'].map((name) =>
      spell(name, 'partial', 'the ranger’s slots are not played'),
    );
    show({ result: result({}, { members: [member(played(entries)), member()] }) });
    expect(groups(0)).toEqual([
      {
        open: false,
        title: '2 spells played only in part',
        shared: 'The ranger’s slots are not played.',
        rows: ['Hunters Mark', 'Goodberry'],
      },
    ]);
  });

  const summary = 'Weaker than at the table. Missing most: Second Wind.';
  const gap = (name: string, text: string) => ({ of: 'feature', name, grade: 'partial', text });

  it('shows the simulator’s sentence on a character and folds the features away', () => {
    const entries = [
      gap('Second Wind', 'Second Wind is used only once.'),
      { of: 'feature', name: 'Rage', grade: 'full', text: 'Rage is played.' },
      gap('Action Surge', 'Action Surge is not used.'),
    ];
    const members = [
      member(played(entries, summary)),
      member(played(entries.slice(0, 2), summary)),
    ];
    show({ result: result({}, { members }) }, undefined, [{ ...heroes[0], level: 9 }, heroes[1]]);
    expect(row(0)).toContain(summary);
    expect(text()).not.toContain('Not fully played');
    expect(text()).not.toContain(above);
    expect(groups(0)).toEqual([
      {
        open: false,
        title: '2 class features not played, or only in part',
        shared: undefined,
        rows: ['Second Wind is used only once.', 'Action Surge is not used.'],
      },
    ]);
    expect(groups(1)[0].title).toBe('1 class feature not played, or only in part');
  });

  it('says what the rules took at a level, and folds the character’s feats away', () => {
    const hero = { ...FEAT_HERO, notes: [] };
    show({ result: result({}, { members: [member(hero), member()] }) });
    expect(row(0)).toContain('Level 6, by the rules: +2 Strength');
    expect(row(0)).toContain('Level 8, by the rules: +2 Strength');
    // What somebody chose is not said as "by the rules".
    expect(row(0)).not.toContain('Level 4');
    // A feat is no class feature.
    expect(row(0)).toContain('1 class feature not played, or only in part');
    const feats = FEAT_HERO.fidelity.entries.filter((entry) => entry.of === 'feat');
    expect(groups(0)).toContainEqual({
      open: false,
      title: `Their ${feats.length} feats, as the simulator plays them`,
      shared: undefined,
      rows: feats.map((entry) => entry.text),
    });
    expect(row(1)).not.toContain('by the rules');
    expect(row(1)).not.toContain('as the simulator plays');
  });

  it('names a feat that the rules took without raising, and speaks of one feat as one', () => {
    const feats = [{ feat: 'archery', name: 'Archery', level: 4, chosenBy: 'standard' }];
    const entries = [{ of: 'feat', name: 'alert', grade: 'full', text: 'Alert is played.' }];
    const hero = { feats, fidelity: { entries } };
    show({ result: result({}, { members: [member(hero), member()] }) });
    expect(row(0)).toContain('Level 4, by the rules: Archery');
    expect(groups(0)[0].title).toBe('Their feat, as the simulator plays it');
  });

  it('gives the attacks of a character with items, and folds what they do away', () => {
    show({ result: result({}, { members: [member(ITEM_HEROES.ranger), member()] }) });
    expect(row(0)).toContain('Attacks: Longbow +11, 1d8+7; Shortsword +11, 1d6+7.');
    expect(groups(0)).toContainEqual({
      open: false,
      title: 'Their 4 magic items, as the simulator plays them',
      shared: undefined,
      rows: ITEM_HEROES.ranger.fidelity.entries
        .filter((entry) => entry.of === 'item')
        .map((entry) => entry.text),
    });
    // Under the simulator's sentence on the character, not among the class features.
    const list = page.querySelector('.members > li')!;
    const summary = list.textContent!.indexOf(ITEM_HEROES.ranger.fidelity.text);
    expect(summary).toBeGreaterThan(-1);
    expect(list.textContent!.indexOf('magic items')).toBeGreaterThan(summary);
    // Nobody else gets either.
    expect(row(1)).not.toContain('Attacks:');
    expect(row(1)).not.toContain('magic item');
  });

  it('speaks of one item as one, and names no attacks for a character without items', () => {
    const entries = [{ of: 'item', name: 'bag-of-holding', grade: 'no-effect', text: 'A bag.' }];
    const attacks = [{ weapon: 'Dagger', toHit: 5, damage: '1d4+1' }];
    show({ result: result({}, { members: [member({ attacks, fidelity: { entries } })] }) });
    expect(groups(0)[0].title).toBe('Their magic item, as the simulator plays it');
    show({ result: result({}, { members: [member({ attacks })] }) });
    expect(row(0)).not.toContain('Attacks:');
  });

  const incomplete = (text: string) => ({ notes: [{ code: 'role-incomplete', text }] });
  const none = 'Feats, items and species of the role are not chosen yet.';
  const some = 'Items and species of the role are not chosen yet.';

  it.each([
    [[incomplete(none), incomplete(none)], none],
    // Somebody named feats: the sentence about whoever did not is the one that holds.
    [[incomplete(some), incomplete(none)], none],
    [[incomplete(some), {}], some],
  ])('says once what is missing for the party', (heroNotes, sentence) => {
    show({ result: result({}, { members: heroNotes.map((hero) => member(hero)) }) });
    expect(text().split(sentence)).toHaveLength(2);
    expect(text().split('are not chosen yet')).toHaveLength(2);
  });

  it('adds no sentence of its own about what is missing', () => {
    show({ result: result({}, { members: [member(), member()] }) });
    expect(text()).toContain('Before you trust this number');
    expect(text()).not.toContain('not chosen yet');
    expect(text()).not.toContain('Species are not played');
  });

  it('folds the species’ traits of a character under their own line', () => {
    const trait = (name: string, text: string) => ({ of: 'trait', name, grade: 'partial', text });
    const two = [trait('Lucky', 'A 1 is rolled again.'), trait('Brave', 'Not easily frightened.')];
    const one = [trait('Lucky', 'On.')];
    const both = [member({ fidelity: { entries: two } }), member({ fidelity: { entries: one } })];
    show({ result: result({}, { members: both }) });
    const fold = (at: number) => page.querySelectorAll('.member__traits')[at];
    expect(fold(0).tagName).toBe('DETAILS');
    expect((fold(0) as HTMLDetailsElement).open).toBe(false);
    expect(fold(0).querySelector('summary')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Their 2 species traits, as the simulator plays them',
    );
    expect([...fold(0).querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Lucky: A 1 is rolled again.',
      'Brave: Not easily frightened.',
    ]);
    expect(fold(1).querySelector('summary')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Their species trait, as the simulator plays it',
    );
  });

  it('gives no word of its own for the tier', () => {
    const fidelity = { tier: 'rough-only', text: summary, entries: [] };
    show({ result: result({}, { members: [member({ fidelity }), member()] }) });
    expect(row(0)).toContain(summary);
    expect(row(0)).not.toContain('rough');
    expect(groups(0)).toEqual([]);
  });

  it('leaves the ranger’s sentence to the simulator once that says it', () => {
    const sentence = 'The simulator does not play the ranger’s spell slots yet.';
    const rangers = [{ ...heroes[0], classSlug: 'ranger' as const }, heroes[1]];
    show({}, byDifficulty(0), rangers);
    expect(row(0)).toContain(sentence);
    show(
      { result: result({}, { members: [member(played([], summary)), member()] }) },
      byDifficulty(0),
      rangers,
    );
    expect(row(0)).not.toContain(sentence);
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
    expect(page.querySelector('.result-title')!.textContent).toBe('The simulator is waking up');
    expect(page.querySelector('.flavor')!.textContent).toBe('This can take up to two minutes.');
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
      '100%. The party won all 200 fights. With this many fights the true number is most likely above 98%.',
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
    expect(text()).toContain('You cancelled the fight. Nothing was changed.');
    expect(page.querySelector('.result-title')!.textContent).toBe('No fight yet');
    expect(text()).toContain('then press Play to see how often they walk away.');
  });

  it('keeps the result of the fight before where the newest brought none', () => {
    const news = (change: Partial<PlayState> | null) => {
      fixture.componentRef.setInput('state', change && state(change));
      fixture.detectChanges();
    };
    const cancelled = 'You cancelled the last fight. This is the one before it.';
    const below = 'The result below is of the fight before.';
    show();
    news({ cancelled: true, result: null });
    expect(text()).toContain(cancelled);
    expect(text()).not.toContain('Play a fight');
    expect(page.querySelector('.chance')).not.toBeNull();

    news({ result: null, failure });
    expect(text()).toContain('No answer.');
    expect(text()).toContain(below);
    expect(page.querySelector('.chance')).not.toBeNull();

    news({ result: null, failure: { message: 'No.', kind: 'refused', errors: [] } });
    expect(text()).toContain('The fight was not played. The reason stands above.');
    expect(text()).toContain(below);

    // A refusal whose reason is gone says nothing more of its fight.
    news(null);
    expect(page.querySelector('.chance')).not.toBeNull();
    expect(text()).not.toContain('Play a fight');
    expect(text()).not.toContain(below);
  });

  describe('the story of the fights', () => {
    const enemies = [
      { slug: 'young-black-dragon', name: 'Young Black Dragon', count: 1, cr: 7 },
      { slug: 'wyvern', name: 'Wyvern', count: 1, cr: 6 },
    ];
    const told = (story: unknown = CLOSE_50) => {
      const read = readAnswer({
        runs: 50,
        winRate: { point: 0.6 },
        members: [member(), member()],
        story,
      })!;
      return { ...read, fight: { ...read.fight, enemies } };
    };
    const hint = 'A character who is neither standing nor killed is down at 0 Hit Points.';
    const headings = () => [...page.querySelectorAll('h3, h4')].map((h) => h.textContent);
    const links = () => [...page.querySelectorAll('app-page-links a')].map((a) => a.textContent);
    const all = (selector: string) =>
      [...page.querySelectorAll(selector)].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    const unchanged = () => {
      expect(headings()).toEqual([
        'How it went',
        'What now?',
        expect.stringMatching(/^Against/),
        'What each one did, per fight',
        'Before you trust this number',
      ]);
      expect(page.querySelectorAll('.chip, .mark, dl.tiles, app-story-turns')).toHaveLength(0);
      expect(text().split(hint)).toHaveLength(2);
    };

    it('stands between whom they fought and what each one did', () => {
      show({ result: told() });
      expect(headings()).toEqual([
        'How it went',
        'What now?',
        expect.stringMatching(/^Against/),
        'How the 50 fights ended',
        'The usual course of a fight',
        'What each one did, per fight',
        'The monsters',
        'Before you trust this number',
      ]);
      expect(links().map((link) => link!.trim())).toEqual([
        'Against whom',
        'How they ended',
        'The usual course',
        'Each character',
        'Can I trust it?',
      ]);
      for (const id of ['results-ended', 'results-course']) {
        expect(page.querySelector(`#${id}`)!.getAttribute('tabindex')).toBe('-1');
      }
      // What each part was counted over: the ladder, the tiles, the turns.
      expect(all('.chip')).toEqual([
        'Counted over all 50 fights',
        'Average of 50 fights',
        'Average of 50 fights',
      ]);
    });

    it('gives every ending a row, and says the down-at-0 hint once, with them', () => {
      show({ result: told() });
      expect(all('.ladder li')).toEqual([
        'Won, everybody standing best 14 of 50 · 28%',
        'Won, somebody down, nobody killed 11 of 50 · 22%',
        'Won, somebody killed 5 of 50 · 10%',
        'Undecided after 50 rounds 0 of 50',
        'Lost, somebody still alive worst most common 20 of 50 · 40%',
        'Lost, everybody killed 0 of 50',
      ]);
      expect(text()).toContain('The worst ending was also the most common.');
      expect(text().split(hint)).toHaveLength(2);
      expect(page.querySelector('app-story-ladder')!.textContent).toContain('neither standing');
      // The bar has a stretch for each ending that happened, as wide as its fights.
      const stretches = [...page.querySelectorAll<HTMLElement>('app-story-ladder .stack .mark')];
      expect(stretches.map((s) => [s.className, s.style.flexGrow])).toEqual([
        ['mark mark--won', '14'],
        ['mark mark--down', '11'],
        ['mark mark--killed', '5'],
        ['mark mark--lost', '20'],
      ]);
    });

    it('gives each number of the course its tile', () => {
      show({ result: told() });
      expect(all('.tile dt')).toEqual([
        'Rounds in a fight',
        'Turns in which the party acted',
        'Monsters brought down',
        'Party turns for each monster brought down',
      ]);
      expect(all('.tile')[0]).toBe('Rounds in a fight 6.2 shortest 2, longest 10');
    });

    it('gives each character their turns, and each kind of monster its part', () => {
      show({ result: told() });
      expect(all('app-story-turns-key .key li')).toEqual([
        'Attacked',
        'Only helped a companion',
        'Did something else',
        'Lost the turn',
        'Down at 0 Hit Points',
        'Dead',
      ]);
      const hint = all('app-story-turns-key .hint').join(' ');
      expect(hint).toContain(
        'Lost the turn: held by a condition or a command, or the turn after Haste ends.',
      );
      expect(hint).toContain(
        'The numbers are rounded, so the parts can differ a little from the whole.',
      );
      const marks = (root: Element, selector: string) =>
        [...root.querySelectorAll<HTMLElement>(selector)].map((m) => [
          m.className,
          m.style.flexGrow,
        ]);
      expect(marks(page, 'app-story-turns-key .key .mark').map(([name]) => name)).toEqual(
        ['attacked', 'helped', 'other', 'lost', 'down', 'dead'].map((kind) => `mark mark--${kind}`),
      );
      // A hero's bar: the kinds that happened, each as wide as its turns.
      const { attacked, helpedOnly, other, down, dead } = CLOSE_50.nodes['hero'];
      expect(marks(page.querySelector('app-story-turns')!, '.turnbar .mark')).toEqual(
        Object.entries({ attacked, helped: helpedOnly, other, down, dead })
          .filter(([, turns]) => turns)
          .map(([kind, turns]) => [`mark mark--${kind}`, `${turns}`]),
      );
      expect(row(0)).toContain('5.8 turns came to them in a fight: 4.5 attacked');
      expect(row(1)).toContain('5.6 turns came to them in a fight: 4.5 attacked');
      expect(row(1)).toContain('They went down in 27 of 50 fights');
      expect(all('app-story-monsters li strong')).toEqual(['1 × Young Black Dragon', '1 × Wyvern']);
      expect(all('app-story-monsters li p')[1]).toContain(
        'It was brought down in 38 of 50 fights.',
      );
    });

    it('takes the monsters that were picked where the answer names none', () => {
      const answer = told();
      answer.fight.enemies = [];
      show({ result: answer }, { kind: 'monsters', picks: enemies });
      expect(all('app-story-monsters li strong')).toEqual(['1 × Young Black Dragon', '1 × Wyvern']);
    });

    it('hides every picture from a screen reader, beside its words', () => {
      show({ result: told() });
      const marks = [...page.querySelectorAll('.mark')];
      expect(marks.length).toBeGreaterThan(20);
      expect(marks.filter((mark) => !mark.closest('[aria-hidden="true"]'))).toEqual([]);
    });

    describe('who did what to whom', () => {
      const four: Hero[] = ['Ash', 'Bo', 'Cy', 'Di'].map((name, i) => ({
        id: i + 1,
        name,
        classSlug: 'fighter',
        role: 'tank',
        level: 5,
      }));
      const flowing = (story: unknown = CLOSE_500) => {
        const read = readAnswer({
          runs: 500,
          winRate: { point: 273 / 500 },
          members: four.map(() => member()),
          story,
        })!;
        return { ...read, fight: { ...read.fight, enemies } };
      };
      const cards = () => [...page.querySelectorAll<HTMLButtonElement>('app-story-graph .card')];
      const press = (element: HTMLElement) => {
        element.click();
        fixture.detectChanges();
      };

      it('has a part of its own after the usual course, and a link to it', () => {
        show({ result: flowing() }, byDifficulty(0), four);
        expect(headings().slice(3, 8)).toEqual([
          'How the 500 fights ended',
          'The usual course of a fight',
          'Hit Points left, round by round',
          'Who did what to whom',
          'The widest bands',
        ]);
        expect(links().map((link) => link!.trim())).toEqual([
          'Against whom',
          'How they ended',
          'The usual course',
          'Who did what to whom',
          'Each character',
          'Can I trust it?',
        ]);
        expect(page.querySelector('#results-who')!.getAttribute('tabindex')).toBe('-1');
        expect(all('app-story-who .chip')).toEqual(['Average of 500 fights']);
        expect(cards().map((card) => card.getAttribute('aria-label')!.split('.')[0])).toEqual([
          'Ash, Fighter 5',
          'Bo, Fighter 5',
          'Cy, Fighter 5',
          'Di, Fighter 5',
          '1 × Young Black Dragon',
          '1 × Wyvern',
        ]);
      });

      const beyond = 'Damage here also counts what went beyond the Hit Points a target had left;';

      it('says above the list why its damage is more, only where the graph stands', () => {
        show({ result: flowing() }, byDifficulty(0), four);
        expect(text().split(beyond)).toHaveLength(2);
        expect(text().indexOf(beyond)).toBeLessThan(text().indexOf(row(0)));
        show({ result: flowing({ ...CLOSE_500, links: undefined }) }, byDifficulty(0), four);
        expect(page.querySelector('app-story-who')).toBeNull();
        expect(text()).not.toContain(beyond);
      });

      it('says of a card who died from who did not live, not from who did not stand', () => {
        const result = flowing();
        const members = result.members.map((each) => ({ ...each, standing: 0.5, alive: 0.9 }));
        show({ result: { ...result, members } }, byDifficulty(0), four);
        expect(cards()[0].getAttribute('aria-label')).toBe(
          'Ash, Fighter 5. At the end standing in 50% of fights, down at 0 Hit Points in 40%, killed in 10%.',
        );
      });

      it.each([
        ['fewer', four.slice(0, 3)],
        ['more', [...four, { ...four[0], id: 5, name: 'Ed' }]],
      ])('draws no graph where the fight had %s heroes than were answered', (_, party) => {
        show({ result: flowing() }, byDifficulty(0), party);
        expect(page.querySelector('app-story-who')).toBeNull();
        expect(page.querySelectorAll('.members li')).toHaveLength(4);
      });

      it('hides the drawing from a screen reader, and leaves the cards to be pressed', () => {
        show({ result: flowing() }, byDifficulty(0), four);
        expect(page.querySelector('app-story-graph svg')!.getAttribute('aria-hidden')).toBe('true');
        expect(cards().every((card) => !card.closest('[aria-hidden]'))).toBe(true);
        // What a card shows stands in its name, so the two words of it do not run into one.
        expect(cards()[0].textContent).toMatch(/Ash\s+Fighter 5/);
        const marks = [...page.querySelectorAll('.mark')];
        expect(marks.filter((mark) => !mark.closest('[aria-hidden="true"]'))).toEqual([]);
      });

      it('tells the story of the card that is pressed, until it is pressed again', () => {
        show({ result: flowing() }, byDifficulty(0), four);
        const detail = () => all('app-story-who .detail h4')[0];
        // One heading stays and is announced, not the story below it.
        const live = () => [...page.querySelectorAll('app-story-who [aria-live]')];
        const [heading] = live();
        press(cards()[1]);
        expect(live()).toEqual([heading]);
        expect(heading.textContent).toBe('Bo, Fighter 5');
        expect(detail()).toBe('Bo, Fighter 5');
        expect(cards().map((card) => card.getAttribute('aria-pressed'))).toEqual([
          'false',
          'true',
          'false',
          'false',
          'false',
          'false',
        ]);
        expect(all('.detail .lines li')[0]).toMatch(/^Bo dealt [\d.]+ damage per fight/);
        expect(all('.detail h5')).toEqual(['What did the most damage, per fight']);
        expect(page.querySelectorAll('.deeds li').length).toBeGreaterThan(0);
        const chosen = [...page.querySelectorAll('app-story-graph .flow--on')];
        expect(chosen.length).toBeGreaterThan(0);
        expect(chosen.every((g) => g.getAttribute('data-flow')!.includes('hero-2'))).toBe(true);
        press(cards()[4]);
        expect(detail()).toBe('1 × Young Black Dragon');
        press(cards()[4]);
        expect(detail()).toBe('The widest bands');
        expect(page.querySelectorAll('.flow--on')).toHaveLength(0);
      });

      it('draws one side’s doing on request', () => {
        show({ result: flowing() }, byDifficulty(0), four);
        const flows = () =>
          [...page.querySelectorAll('app-story-graph .flow')].map((g) =>
            g.classList.contains('flow--party') ? 'party' : 'foe',
          );
        const radios = [...page.querySelectorAll<HTMLInputElement>('app-story-who input')];
        expect(all('app-story-who .show label')).toEqual([
          'Everything',
          'What the party did',
          'What the monsters did',
        ]);
        expect(new Set(flows())).toEqual(new Set(['party', 'foe']));
        press(radios[1]);
        expect(new Set(flows())).toEqual(new Set(['party']));
        press(radios[2]);
        expect(new Set(flows())).toEqual(new Set(['foe']));
        expect(all('.detail .lines li')[0]).toMatch(/^The /);
      });

      it('repeats everything in a table, and says what the picture leaves out', () => {
        show({ result: flowing() }, byDifficulty(0), four);
        expect(all('app-story-who th[scope="col"]')).toEqual([
          'Who',
          'To whom',
          'Damage',
          'Brought to 0 Hit Points',
          'Hit Points given back',
          'Brought back up from 0',
          'Turns the other side lost to them',
        ]);
        const read = flowing().story!.flows!;
        const rows = read.links.filter(
          (l) => l.damage || l.toZero || l.healing || l.raised || l.turnsTaken,
        );
        expect(page.querySelectorAll('app-story-who tbody tr')).toHaveLength(rows.length);
        const table = [...page.querySelectorAll('app-story-who tbody tr')].map((row) =>
          [...row.children].map((cell) => cell.textContent!.trim()),
        );
        // Card by card: what a hero did to themselves stands first, then to the monsters.
        expect(table.slice(0, 2)).toEqual([
          ['Ash', 'Ash', '0', '0', 'under 0.1', 'under 0.1', '0'],
          ['Ash', '1 × Young Black Dragon', '21.9', '0.1', '0', '0', '0'],
        ]);
        expect(all('app-story-graph .hint')[0]).toContain('Not in the picture');
      });

      it('names the heroes as they fought, whoever is in the party now', () => {
        fixture.componentRef.setInput('party', []);
        show({ result: flowing() }, byDifficulty(0), four);
        expect(cards()[3].textContent).toContain('Di');
      });

      it('adds the Hit Points of both sides to the usual course', () => {
        show({ result: flowing() }, byDifficulty(0), four);
        expect(all('.tile dt').slice(4)).toEqual([
          'Hit Points the party lost',
          'Hit Points the monsters lost',
        ]);
        expect(all('.tile')[4]).toBe(
          'Hit Points the party lost 127 84% of the 152 they have together',
        );
        expect(all('app-story-course app-story-hp h5')).toEqual([
          'Fights won (273)',
          'Fights lost (227)',
        ]);
      });

      it('leaves the part out where the story does not say who did what', () => {
        show({ result: flowing({ ...CLOSE_500, links: undefined }) }, byDifficulty(0), four);
        expect(headings()).toContain('The usual course of a fight');
        expect(page.querySelector('app-story-who, app-story-hp')).toBeNull();
        expect(all('.tile dt')).toHaveLength(4);
        expect(links().join()).not.toContain('Who did what');
      });
    });

    describe('the better and the worse fights, and what happened most often', () => {
      const party = (sides: typeof CLOSE_SIDES): Hero[] =>
        sides.party.map(([name, classSlug, level], i) => ({
          id: i + 1,
          name: String(name),
          classSlug: String(classSlug),
          role: 'burst',
          level: Number(level),
        }));
      const names: Record<string, string> = {
        'young-black-dragon': 'Young Black Dragon',
        wyvern: 'Wyvern',
        'ancient-gold-dragon': 'Ancient Gold Dragon',
        balor: 'Balor',
      };
      const answered = (
        story: object = CLOSE_STEPS[2],
        sides: typeof CLOSE_SIDES = CLOSE_SIDES,
      ) => {
        const [won, down, killed] = (story as (typeof CLOSE_STEPS)[number]).ladder;
        const read = readAnswer({
          runs: 300,
          winRate: { point: (won + down + killed) / 300 },
          members: sides.party.map(() => member()),
          story,
        })!;
        const enemies = sides.enemies.map(([slug, count]) => ({
          slug: String(slug),
          name: names[slug],
          count: Number(count),
          cr: 7,
        }));
        return { ...read, fight: { ...read.fight, enemies } };
      };
      const see = (story?: object, sides = CLOSE_SIDES, heroes = party(sides)) =>
        show({ result: answered(story, sides) }, byDifficulty(0), heroes);
      const compared = () => page.querySelector('app-story-compare');
      const events = () => page.querySelector('app-story-events');

      it('puts the comparison in a panel of its own, and the events into the usual course', () => {
        see();
        expect(headings().slice(3, 6)).toEqual([
          'How the 300 fights ended',
          'Better and worse fights compared',
          'Who acted first',
        ]);
        expect(compared()!.closest('.panel')!.children).toHaveLength(1);
        expect(events()!.closest('app-story-course')).not.toBeNull();
        expect(page.querySelector('#results-compared')!.getAttribute('tabindex')).toBe('-1');
        expect(links().map((link) => link!.trim())).toContain('Better and worse fights');
        const order = links().map((link) => link!.trim());
        expect(order.indexOf('Better and worse fights')).toBe(order.indexOf('How they ended') + 1);
      });

      it('keeps a round open that somebody opened, across a look at another step', () => {
        const result = answered();
        const look = (of: PartyResult | null) =>
          show({ result: of }, byDifficulty(0), party(CLOSE_SIDES));
        const rounds = () => [...events()!.querySelectorAll<HTMLDetailsElement>('details.round')];

        look(result);
        const closed = rounds().findIndex((round) => !round.open);
        rounds()[closed].open = true;
        rounds()[closed].dispatchEvent(new Event('toggle'));
        look(null);
        expect(events()).toBeNull();
        look(result);
        expect(rounds()[closed].open).toBe(true);
      });

      it('names the two groups, and gives each sentence two bars with their counts', () => {
        see();
        expect(compared()!.textContent).toContain(
          'The 164 fights the party won, set against the 136 fights it lost.',
        );
        const line = compared()!.querySelector('li')!;
        expect(line.querySelector('p')!.textContent).toMatch(
          / was ahead of the Young Black Dragon in the turn order\.$/,
        );
        expect(line.querySelectorAll('.pair')).toHaveLength(2);
        const pairs = all('app-story-compare li:first-child .pair').slice(0, 2);
        expect(pairs[0]).toMatch(/^Fights won \d+% · \d+ of 164$/);
        expect(pairs[1]).toMatch(/^Fights lost \d+% · \d+ of 136$/);
        const marks = [...line.querySelectorAll('.pair')].map((pair) =>
          pair.querySelector('.mark')!.classList.contains('mark--better'),
        );
        expect(marks).toEqual([true, false]);
        // Each bar is as long as the share its count makes.
        const bars = [...line.querySelectorAll('.pair')];
        expect(bars).toHaveLength(2);
        for (const pair of bars) {
          const [, n, of] = /(\d+) of (\d+)$/.exec(pair.textContent!.trim())!;
          const mark = pair.querySelector<HTMLElement>('.mark')!;
          expect(parseFloat(mark.style.width)).toBeCloseTo((100 * Number(n)) / Number(of), 3);
          expect(mark.closest('[aria-hidden="true"]')).not.toBeNull();
        }
      });

      it('says in view that of an opening only whether it worked is compared, and why', () => {
        see();
        const why =
          'An opening is the first thing somebody aimed at the other side, in the first turn they could act in. What they pick depends on how the fight stands, so only whether it worked is compared. It does not say that another opening would do worse.';
        const parts = all('app-story-compare h4, app-story-compare h4 + p');
        expect(parts[parts.indexOf('Whether their opening worked') + 1]).toBe(why);
        expect(compared()!.querySelector('details')).toBeNull();
        // Nowhere is it said how often somebody chose to open with anything.
        const openings = all('app-story-compare li p').filter((line) => line!.includes('opened'));
        expect(openings.length).toBeGreaterThan(0);
        for (const line of openings) expect(line).toMatch(/^When .+ opened with .+, it /);
        const text = compared()!.textContent!;
        expect(text).toContain('counting cannot say why.');
        // What is left out is said, with the reason.
        expect(text.replace(/\s+/g, ' ')).toContain(
          'Openings that worked more often when their own side did worse are left out: that says more about how the fight stood than about the opening.',
        );
        expect(text).not.toMatch(/should|better to|advice|recommend|mistake/i);
      });

      it('unfolds the first round and folds the later ones', () => {
        see();
        const rounds = [...events()!.querySelectorAll<HTMLDetailsElement>('details.round')];
        expect(rounds[0].querySelector('summary')!.textContent).toBe('At the start');
        expect(rounds.map((round) => round.open).slice(0, 3)).toEqual([true, true, false]);
        expect(all('app-story-events li')[0]).toMatch(/ took the first turn\. \d+ of 300$/);
      });

      it('says for a lost cause that there is nothing to set against each other', () => {
        see(LOST_STEPS[2], LOST_SIDES as unknown as typeof CLOSE_SIDES);
        expect(compared()!.textContent).toContain('What happened most often is told below.');
        expect(compared()!.querySelector('h4, li')).toBeNull();
        expect(events()!.textContent).toContain('went down to 0 Hit Points.');
        const folded = [...events()!.querySelectorAll('details.round details')];
        expect(folded.length).toBeGreaterThan(0);
        for (const more of folded) {
          expect(more.querySelector('summary')!.textContent).toMatch(
            /\d+ more that happened in at least one fight/,
          );
          const said = parseInt(more.querySelector('summary')!.textContent!, 10);
          expect(said).toBe(more.querySelectorAll('li').length);
        }
        see({ ...LOST_STEPS[2], course: undefined }, LOST_SIDES as unknown as typeof CLOSE_SIDES);
        expect(compared()!.textContent).toContain(
          'fights ended the same way, and a comparison needs at least 30 fights on each side.',
        );
        expect(compared()!.textContent).not.toContain('told below');
      });

      it('leaves each part out where the story has nothing for it', () => {
        see({ ...CLOSE_STEPS[2], facts: undefined });
        expect([compared(), events() !== null]).toEqual([null, true]);
        expect(links().join()).not.toContain('Better and worse');
        see({ ...CLOSE_STEPS[2], course: undefined });
        expect([compared() !== null, events()]).toEqual([true, null]);
      });

      it('leaves both out where the story counts a creature that was not among those fought', () => {
        see(CLOSE_STEPS[2], { ...CLOSE_SIDES, enemies: CLOSE_SIDES.enemies.slice(0, 1) });
        expect([compared(), events()]).toEqual([null, null]);
        expect(links().join()).not.toContain('Better and worse');
      });

      it('leaves both out where the heroes are not those of the answer', () => {
        see(undefined, CLOSE_SIDES, party(CLOSE_SIDES).slice(1));
        expect([compared(), events()]).toEqual([null, null]);
        expect(links().join()).not.toContain('Better and worse');
      });
    });

    it('shows the results as before where the simulator tells no story', () => {
      for (const story of [null, { ...CLOSE_50, ladder: [1] }, { ...CLOSE_50, nodes: {} }]) {
        show({ result: told(story) });
        unchanged();
        expect(links().map((link) => link!.trim())).toEqual([
          'Against whom',
          'Each character',
          'Can I trust it?',
        ]);
      }
    });
  });
});
