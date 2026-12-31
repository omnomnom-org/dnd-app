import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { simulate } from '../../dev/party.fixture';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';
import { STORAGE_KEY } from '../core/party/party-draft';
import { Hero, SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';

const KEPT =
  '{"v":1,"level":5,"heroes":[{"id":1,"name":"Wren","classSlug":"fighter","role":"tank","level":5},' +
  '{"id":2,"name":"Ash","classSlug":"wizard","role":"controller","level":5}],' +
  '"fight":{"mode":"difficulty","difficulty":"moderate","percent":0,"shape":"mixed","cr":5,' +
  '"crShape":"single","picks":[]}}';

describe('the results page', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element | null | undefined) =>
    element?.textContent!.replace(/\s+/g, ' ').trim() ?? '';
  const find = <T extends Element = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector);
  const press = async (selector: string) => {
    find(selector)!.click();
    await fixture.settle();
  };
  const play = () => press('.bar__play');
  const cancel = () => press('.progress__cancel');
  const request = () => http.expectOne(SIMULATE_URL);
  const answer = async () => {
    const sent = request();
    sent.flush(simulate(sent.request.body as SimulateRequest));
    await fixture.settle();
  };
  const answerAll = async () => {
    for (let step = 0; step < 3; step++) await answer();
  };
  const played = async () => {
    await play();
    await answerAll();
  };
  const change = async (text: string, heroes: (all: Hero[]) => Hero[]) => {
    fixture.editing.change(text, { heroes: heroes(fixture.editing.heroes()) });
    await fixture.settle();
  };
  const level = (place: number, to: number) =>
    change(`Level ${to}.`, (all) => all.map((h, i) => (i === place ? { ...h, level: to } : h)));
  const places = () => clean(find('nav[aria-label="Encounter Simulator"]'));
  const all = (selector: string) => [...page.querySelectorAll<HTMLElement>(selector)];
  const headings = () => all('app-fight-result h3').map(clean);
  const rows = () => all('.members > li');
  const changeButtons = () => rows().map((row) => clean(row.querySelector('.member__change')));
  const title = () => clean(find('.result-title'));

  beforeEach(async () => {
    localStorage.setItem(STORAGE_KEY, KEPT);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = await mountSimulator('results');
    page = fixture.nativeElement;
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  it('keeps the result, and what the places say of it, after a cancel with nothing new', async () => {
    await played();
    const won = clean(find('.chance'));
    await level(0, 6);
    await play();
    await cancel();
    request();
    expect(clean(find('.chance'))).toBe(won);
    expect(clean(find('.result-old'))).toBe(
      'This result is from before your changes. Level 6. Play again to see what they do.',
    );
    expect(places()).toContain(`${won} won, before your changes`);
    expect(places()).not.toContain('No fight yet');
  });

  it('says before the first fight what is ready to play', () => {
    expect(title()).toBe('No fight yet');
    expect(clean(find('app-fight-result'))).toContain(
      '2 characters against a moderate fight. Press Play to see how often they walk away.',
    );
    expect(clean(find('app-fight-result'))).toContain(
      'A result is gone when the page is loaded again.',
    );
    expect(find('.how__gather')).toBeNull();
    expect(find('app-page-links')).toBeNull();
  });

  it('leads to the party while there is nobody to play', async () => {
    await change('The party is cleared.', () => []);
    expect(clean(find('app-fight-result'))).toContain(
      'Gather a party first, then press Play to see how often they walk away.',
    );
    expect(find('.how__gather')!.getAttribute('href')).toBe('/encounter-simulator/party');
  });

  it('shows the parts of a result in the order of the questions', async () => {
    await played();
    expect(headings()).toEqual([
      'How it went',
      'What now?',
      expect.stringMatching(/^Against \d/),
      'What each one did, per fight',
      'Before you trust this number',
    ]);
    expect(all('app-page-links a').map(clean)).toEqual([
      'Against whom',
      'Each character',
      'Can I trust it?',
    ]);
    expect(clean(find('app-xp-bar'))).toMatch(/^[\d,]+ XP, .+\. For this party: Low up to /);
    expect(find('.range__was')).toBeNull();
    expect(find('.member__was')).toBeNull();
  });

  it('jumps to a heading from the links, and gives it the focus', async () => {
    await played();
    const links = all('app-page-links a') as HTMLAnchorElement[];
    // A bare "#results-each" would lead away, to the first page of the site.
    expect(links[1].getAttribute('href')).toBe('/encounter-simulator/results#results-each');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    links[1].dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(find('#results-each'));
  });

  it('leaves a click with a key held to the browser', async () => {
    await played();
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    // Read after the link had its say, then kept from leaving the test's page.
    let taken: boolean | undefined;
    const end = (event: Event) => {
      taken = event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener('click', end);
    find('app-page-links a')!.dispatchEvent(click);
    document.removeEventListener('click', end);
    expect(taken).toBe(false);
  });

  it('gives way to the progress while a fight is played', async () => {
    await played();
    const won = clean(find('.chance'));
    await level(0, 6);
    await play();
    expect(title()).toBe('The fight is being played');
    expect(clean(find('app-fight-result'))).toContain(
      'You can keep building meanwhile; the fight goes on.',
    );
    expect(clean(find('.result-before'))).toBe(`The fight before this one: ${won} won.`);
    await answer();
    // Nor does a card lead to what the character did: there is nothing to lead to.
    expect(fixture.plays.toldOf(fixture.editing.heroes()[0])).toBe(false);
    // The first answer is in, and still no number and no character of either fight.
    expect(find('progress')!.getAttribute('value')).toBe('50');
    expect(clean(find('.result-before'))).toBe(`The fight before this one: ${won} won.`);
    expect(find('.chance')).toBeNull();
    expect(find('.result-old')).toBeNull();
    expect(find('app-page-links')).toBeNull();
    expect(rows()).toEqual([]);
    expect(headings()).toEqual(['The fight is being played']);
    await answer();
    await answer();
    expect(title()).toBe('How it went');
    expect(rows()).toHaveLength(2);
    expect(fixture.plays.toldOf(fixture.editing.heroes()[0])).toBe(true);
  });

  it('compares with the fight before, with what was changed between the two', async () => {
    await played();
    const first = clean(find('.chance'));
    const did = clean(rows()[0].querySelector('p'));
    await level(0, 6);
    await play();
    await answerAll();
    expect(headings()[1]).toBe('Since the fight before');
    expect(clean(find('.since__sum'))).toContain(`: ${first} then, ${clean(find('.chance'))} now.`);
    expect(all('.since__changes li').map(clean)).toEqual(['Level 6.']);
    expect(find('.range__was')!.style.left).toBe(first);
    expect(clean(find('app-fight-result'))).toContain('The dotted line is the fight before.');
    const [damage, standing] = did.match(/^\d+|(?<=standing in )\d+%/g)!;
    expect(clean(find('.member__was'))).toBe(
      `The fight before: ${damage} damage, standing in ${standing}.`,
    );
  });

  it('tells each character what they did before, whatever their place was', async () => {
    await played();
    const ash = rows()[1].querySelector('p')!;
    const [damage, standing] = clean(ash).match(/^\d+|(?<=standing in )\d+%/g)!;
    const [wren, other] = fixture.editing.heroes();
    // Ash moves to the first place, and somebody new takes the second.
    await change('Wren is replaced.', () => [other, { ...wren, id: 7 }]);
    await played();
    expect(rows().map((row) => clean(row.querySelector('.member__was')))).toEqual([
      `The fight before: ${damage} damage, standing in ${standing}.`,
      '',
    ]);
  });

  it('says that nothing was changed between two fights of one party', async () => {
    await played();
    await played();
    expect(clean(find('.since__otherwise'))).toBe('You changed nothing in between.');
    expect(clean(find('.since__sum'))).toMatch(/^The same: /);
  });

  it('says the changes with the names of then, and none before a text that names them', async () => {
    const edit = async (text: string, heroId: number, to: Partial<Hero>) => {
      const heroes = fixture.editing.heroes();
      const next = heroes.map((hero) => (hero.id === heroId ? { ...hero, ...to } : hero));
      fixture.editing.change(text, { heroes: next }, { heroId });
      await fixture.settle();
    };
    await played();
    await edit('Wren is level 6.', 1, { level: 6 });
    await edit('A healer.', 2, { role: 'healer' });
    await edit('The name is changed.', 1, { name: 'Cassia' });
    await played();
    const said = () => all('.since__changes li').map(clean);
    const then = ['Wren is level 6.', 'Ash: A healer.', 'Cassia: The name is changed.'];
    expect(said()).toEqual(then);
    // What happens to them afterwards is no part of this comparison.
    await edit('The name is changed.', 2, { name: 'Odile' });
    await change('Cassia is removed.', (all) => all.filter((hero) => hero.id !== 1));
    expect(said()).toEqual(then);
  });

  it('gives no cause of its own after another tab changed the party', async () => {
    await played();
    localStorage.setItem(STORAGE_KEY, KEPT.replaceAll('"level":5', '"level":10'));
    fixture.editing.reread(fixture.plays.takenId());
    await fixture.settle();
    await level(0, 11);
    expect(clean(find('.result-old'))).toContain('. You changed the party or the encounter. ');
    await played();
    expect(all('.since__changes li')).toHaveLength(0);
    expect(clean(find('.since__otherwise'))).toBe(
      'The fight before was played before you changed the party or the encounter.',
    );
  });

  it('offers a change of who is still there, and again after "Undo"', async () => {
    const [wren] = fixture.editing.heroes();
    await change('Wren is copied.', (all) => [...all, { ...wren, id: 7 }]);
    await played();
    // Two of one character: each row is about its own.
    expect(changeButtons()).toEqual(['Change Wren', 'Change Ash', 'Change Wren']);
    await change('Wren is removed.', (all) => all.filter((h) => h.id !== 7));
    expect(changeButtons()).toEqual(['Change Wren', 'Change Ash', '']);
    fixture.editing.undo();
    await fixture.settle();
    expect(changeButtons()).toEqual(['Change Wren', 'Change Ash', 'Change Wren']);
  });

  it('opens the card of a character on Party, with the focus on it', async () => {
    await played();
    await press('.members > li:nth-child(2) .member__change');
    await fixture.settle();
    expect(TestBed.inject(Router).url).toBe('/encounter-simulator/party');
    expect(fixture.editing.openId()).toBe(2);
    expect(document.activeElement).toBe(find('[data-hero="2"] .card__toggle'));
  });
});
