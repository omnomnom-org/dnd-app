import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
    expect(clean(find('.result-old'))).toBe('This fight was played before you changed Wren.');
    expect(places()).toContain(`${won} won, before your changes`);
    expect(places()).not.toContain('No fight yet');
  });
});
