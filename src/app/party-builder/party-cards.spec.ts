import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { simulate } from '../../dev/party.fixture';
import { SimulateRequest } from '../core/party/party.model';
import { SIMULATE_URL } from '../core/party/party.service';
import { Simulator, mountSimulator, simulatorRoutes } from '../../dev/simulator.harness';

describe('the closed cards of the party', () => {
  let fixture: Simulator;
  let http: HttpTestingController;
  let page: HTMLElement;

  const clean = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const all = <T extends HTMLElement = HTMLElement>(selector: string) => [
    ...page.querySelectorAll<T>(selector),
  ];
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    page.querySelector<T>(selector)!;
  const redraw = async () => {
    fixture.detectChanges();
    TestBed.tick();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const click = async (element: HTMLElement | string) => {
    (typeof element === 'string' ? find(element) : element).click();
    await redraw();
  };
  const tap = async (label: string) =>
    click(all('button').find((button) => clean(button) === label)!);
  const card = (index: number) => all('app-hero-card')[index];
  const names = () => all('.hero__name').map(clean);
  const said = () => clean(find('[role="status"]'));
  const openCard = async (index: number) => {
    const toggle = card(index).querySelector<HTMLButtonElement>('.card__toggle')!;
    if (toggle.getAttribute('aria-expanded') !== 'true') await click(toggle);
  };
  const act = async (index: number, selector: string) => {
    await openCard(index);
    await click(card(index).querySelector<HTMLElement>(selector)!);
  };
  const add = async (name: string) => {
    if (!page.querySelector('.class-choice')) await tap('Add a character');
    await tap(name);
    http.match((r) => r.method === 'GET');
  };
  const hp = (index: number) => card(index).querySelector('.nums dd')?.textContent!.trim();
  const isOld = (index: number) => !!card(index).querySelector('.nums--old');
  const setLevel = async (level: number) => {
    const field = find<HTMLInputElement>('.party__level input');
    field.value = String(level);
    field.dispatchEvent(new Event('input'));
    await redraw();
  };
  const request = () => http.expectOne(SIMULATE_URL);
  const answer = async (name?: (i: number) => string) => {
    const asked = request();
    const body = simulate(asked.request.body as SimulateRequest);
    if (name) {
      const members = body.members as { hero: { fidelity?: object } }[];
      members.forEach((member, i) => (member.hero.fidelity = { text: name(i) }));
    }
    asked.flush(body);
    await redraw();
  };
  const answerAll = async () => {
    for (let step = 0; step < 3; step++) await answer((i) => `Sentence ${i + 1}.`);
  };
  // "Play" leads to the results; the cards are looked at from their own sub-page.
  const play = async () => {
    await click('.bar__play');
    await fixture.go('party');
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(simulatorRoutes()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = await mountSimulator();
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    await redraw();
    await add('Fighter');
    await add('Rogue');
  });

  afterEach(() => fixture.destroy());

  it('says once that numbers come with the first fight, and then shows them', async () => {
    const hint = 'Hit Points, Armor Class and scores stand on each card after the first fight.';
    expect(all('.party__unfought').map(clean)).toEqual([hint]);
    expect(all('.nums')).toEqual([]);
    await play();
    await answerAll();
    expect(all('.party__unfought')).toEqual([]);
    expect([hp(0), hp(1)]).toEqual(['52', '52']);
    expect(isOld(0) || isOld(1)).toBe(false);
  });

  it('marks the numbers of a changed character as old until it is undone', async () => {
    await play();
    await answerAll();
    await setLevel(8);
    expect([isOld(0), isOld(1)]).toEqual([true, true]);
    expect(hp(0)).toBe('52');
    await tap('Undo');
    expect([isOld(0), isOld(1)]).toEqual([false, false]);
  });

  it('keeps each character’s numbers when they change places', async () => {
    await setLevel(5);
    await openCard(1);
    await click(card(1).querySelector<HTMLElement>('.row')!);
    const level = find<HTMLSelectElement>('.editor .hero-level');
    level.value = '9';
    level.dispatchEvent(new Event('change'));
    await redraw();
    await click('.editor__done');
    await play();
    await answerAll();
    expect([names(), hp(0), hp(1)]).toEqual([['Fighter 1', 'Rogue 1'], '52', '84']);

    await act(1, '.card__up');
    expect([names(), hp(0), hp(1)]).toEqual([['Rogue 1', 'Fighter 1'], '84', '52']);
    expect(said()).toBe('Rogue 1 is now number 1 of 2.');
    expect(document.activeElement).toBe(card(0).querySelector('.card__up'));
    expect(isOld(0) || isOld(1)).toBe(false);

    await click(card(0).querySelector<HTMLElement>('.card__up')!);
    expect(said()).toBe('Rogue 1 is first already.');
    expect(names()).toEqual(['Rogue 1', 'Fighter 1']);
    await click(card(0).querySelector<HTMLElement>('.card__down')!);
    expect(names()).toEqual(['Fighter 1', 'Rogue 1']);
    expect(document.activeElement).toBe(card(1).querySelector('.card__down'));
    await click(card(1).querySelector<HTMLElement>('.card__down')!);
    expect(said()).toBe('Rogue 1 is last already.');
    // A press that moved nothing is nothing to undo.
    await tap('Undo');
    expect(names()).toEqual(['Rogue 1', 'Fighter 1']);
  });

  it('gives a new character none of the numbers of one who left', async () => {
    await play();
    await answerAll();
    await act(1, '.card__remove');
    await add('Rogue');
    expect(names()).toEqual(['Fighter 1', 'Rogue 1']);
    expect(card(1).querySelector('.nums')).toBeNull();
    await act(1, '.card__remove');
    await act(0, '.card__copy');
    expect(card(1).querySelector('.nums')).toBeNull();
  });

  it('nor to one added while the fight is still on its way', async () => {
    await play();
    await act(1, '.card__remove');
    await add('Rogue');
    await answerAll();
    expect(card(1).querySelector('.nums')).toBeNull();
    expect(card(0).querySelector('.nums')).not.toBeNull();
  });

  it('nor after a later fight that failed, asked without them', async () => {
    await play();
    await answerAll();
    await act(1, '.card__remove');
    await play();
    request().flush({}, { status: 500, statusText: 'No' });
    await redraw();
    await add('Rogue');
    expect(card(1).querySelector('.nums')).toBeNull();
  });

  it('leads from the card to what the character did in the fight', async () => {
    await openCard(1);
    expect(page.querySelector('.after')).toBeNull();
    await play();
    await answerAll();
    expect(clean(card(1).querySelector('.after__summary')!)).toBe('Sentence 2.');
    await click(card(1).querySelector<HTMLElement>('.after__story')!);
    expect(clean(document.activeElement!)).toBe('Rogue 1');
    expect(document.activeElement!.id).toMatch(/^did-/);
  });

  it('brings their name there to the middle, with what is said of them below it', async () => {
    const own = Element.prototype.scrollIntoView;
    const scrolled: [string, unknown][] = [];
    Element.prototype.scrollIntoView = function (this: Element, how?: unknown) {
      scrolled.push([this.textContent!.trim(), how]);
    };
    try {
      await openCard(1);
      await play();
      await answerAll();
      scrolled.length = 0;

      await click(card(1).querySelector<HTMLElement>('.after__story')!);
      expect(scrolled).toContainEqual(['Rogue 1', { block: 'center' }]);
    } finally {
      Element.prototype.scrollIntoView = own;
    }
  });

  it('keeps the numbers while the next fight is asked for, and when it fails', async () => {
    await openCard(1);
    await play();
    await answerAll();
    await setLevel(8);
    await play();
    expect([hp(0), isOld(0)]).toEqual(['52', true]);
    request().flush({}, { status: 500, statusText: 'No' });
    await redraw();
    expect([hp(0), isOld(0)]).toEqual(['52', true]);
    // The result stays, and with it the place the link leads to.
    expect(page.querySelector('.after__story')).not.toBeNull();
    expect(page.querySelector('.after__summary')).not.toBeNull();
  });
});
