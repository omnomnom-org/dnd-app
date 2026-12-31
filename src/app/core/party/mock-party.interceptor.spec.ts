import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { MONSTERS, simulate } from '../../../dev/party.fixture';
import { partyPage as production } from '../../../environments/environment.prod';
import { encounterSimulatorRoutes } from '../../party-builder/encounter-simulator.route';
import { mockPartyInterceptor } from './mock-party.interceptor';
import { buildRequest } from './party-request';
import { readAnswer } from './party-result';
import { readFeatList } from './party-feats';
import { findItem, readItemList } from './party-items';
import { readSpeciesList } from './party-species';
import { readSpellList } from './party-spells';
import { CHALLENGE_RATINGS, Hero, SHAPES, Shape } from './party.model';

describe('mockPartyInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([mockPartyInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('serves monsters by name without a network call', async () => {
    const list = await firstValueFrom(
      http.get<{ items: { name: string }[] }>('/api/party/monsters', { params: { q: 'wol' } }),
    );
    expect(list.items.map((m) => m.name)).toEqual(['Dire Wolf', 'Wolf']);
  });

  it('serves the spell list of a class, with the level that was asked', async () => {
    const list = await firstValueFrom(
      http.get('/api/party/spells', { params: { class: 'wizard', level: 3 } }),
    );
    expect(readSpellList(list)).toMatchObject({ classSlug: 'wizard', level: 3 });
  });

  it('serves the feats of a class, with what fits the level that was asked', async () => {
    const list = await firstValueFrom(
      http.get('/api/party/feats', { params: { class: 'fighter', level: 6 } }),
    );
    const feats = readFeatList(list)!;
    expect(feats).toMatchObject({ classSlug: 'fighter', level: 6, slots: [4, 6] });
    expect(feats.feats.filter((f) => f.fits).map((f) => f.slug)).toContain('archery');
    expect(feats.feats.find((f) => f.slug === 'boon-of-fate')!.fits).toBe(false);
  });

  it('serves the magic items of a class, as they are for that class', async () => {
    const list = await firstValueFrom(
      http.get('/api/party/items', { params: { class: 'wizard', level: 1 } }),
    );
    const items = readItemList(list)!;
    expect(items).toMatchObject({ classSlug: 'wizard', level: 1, attunement: 3 });
    expect(findItem(items, 'belt-of-giant-strength-hill')!.item.grade).toBe('partial');
    expect(findItem(items, 'shield')!.item.fits).toBe(false);
  });

  it('serves the species with what they choose between', async () => {
    const list = await firstValueFrom(
      http.get('/api/party/species', { params: { class: 'druid', level: 3 } }),
    );
    const species = readSpeciesList(list)!;
    expect(species).toMatchObject({ classSlug: 'druid', level: 3 });
    expect(species.species).toHaveLength(9);
  });

  it('passes other requests through to the network', () => {
    http.get('/api/party/simulate').subscribe();
    httpMock.expectOne('/api/party/simulate').flush({});
  });

  const heroes: Hero[] = [{ id: 1, name: 'R', classSlug: 'ranger', role: 'tank', level: 3 }];

  it.each(SHAPES.map((s) => s.value))('answers a %s challenge the page can read', (shape) => {
    const body = buildRequest(
      heroes,
      { kind: 'difficulty', difficulty: 'high', percent: 100, shape },
      { runs: 50, seed: 1 },
    );
    const result = readAnswer(simulate(body))!;
    expect(result.members).toHaveLength(1);
    expect(result.fight.enemies.length).toBeGreaterThan(0);
    expect(MONSTERS.map((m) => m.slug)).toContain(result.fight.enemies[0].slug);
  });
});

describe('the made-up answers', () => {
  const party = (...levels: number[]) =>
    levels.map((level, i): Hero => ({
      id: i,
      name: `H ${i}`,
      classSlug: 'rogue',
      role: 'burst',
      level,
    }));
  const challenged = (heroes: Hero[], percent: number) =>
    simulate(
      buildRequest(
        heroes,
        { kind: 'difficulty', difficulty: 'moderate', percent, shape: 'mixed' },
        { runs: 50, seed: 1 },
      ),
    );

  it('say what a challenge reached, against the plain budget', () => {
    const { challenge } = challenged(party(5, 5, 5, 5, 5, 5), 100);
    // 6 x 750 = 4500 plain; twice that buys 20 ogres of 450 XP.
    expect(challenge).toMatchObject({
      budget: 4500,
      xp: 9000,
      shape: 'mixed',
      percent: 100,
      reachedPercent: 100,
      sameAsUnchanged: false,
    });
  });

  it('say when the percentage changed no monster', () => {
    // 900 XP buys two ogres, and so does 1125.
    expect(challenged(party(1, 1, 1, 1, 1, 1), 25).challenge!.sameAsUnchanged).toBe(true);
  });

  const rated = (cr: number, shape: Shape) =>
    simulate(buildRequest(party(5, 5, 5, 5), { kind: 'cr', cr, shape }, { runs: 50, seed: 1 }))
      .challenge!;

  it.each(CHALLENGE_RATINGS)('give one monster of exactly rating %s', (cr) => {
    const challenge = rated(cr, 'single');
    expect(challenge.enemies).toEqual([expect.objectContaining({ cr, count: 1 })]);
    expect(challenge).toMatchObject({ percent: 0, reachedPercent: 0, xp: challenge.budget });
  });

  it('measure a group against the XP of one monster of the rating', () => {
    // CR 3 is 700 XP, and only one ogre of 450 fits.
    expect(rated(3, 'mixed')).toMatchObject({
      budget: 700,
      xp: 450,
      shape: 'mixed',
      reachedPercent: -36,
    });
  });

  it('warn about a monster above the lowest level and about too many', () => {
    const codes = (heroes: Hero[], slug: string, count: number) =>
      simulate(
        buildRequest(
          heroes,
          { kind: 'monsters', picks: [{ slug, name: slug, cr: 0, count }] },
          { runs: 50, seed: 1 },
        ),
      ).difficulty.warnings.map((warning) => warning.code);
    expect(codes(party(9, 4), 'troll', 1)).toEqual(['creature-above-party-level']);
    expect(codes(party(9, 5), 'troll', 1)).toEqual([]);
    expect(codes(party(9, 9), 'wolf', 4)).toEqual([]);
    expect(codes(party(9, 9), 'wolf', 5)).toEqual(['many-creatures']);
  });
});

describe('the partyPage switch', () => {
  it('is on in production, without sample answers', () => {
    expect(production).toEqual({ routes: encounterSimulatorRoutes, fixture: null });
  });
});
