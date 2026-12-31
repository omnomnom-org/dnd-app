import { ApplicationRef, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameDataService, SpellListRow } from './game-data.service';

const spell = { spellID: 1, spellName: 'Fireball', active: 1 } as SpellListRow;
const LISTS = ['/api/spells', '/api/monsters', '/api/equipment'];

describe('GameDataService', () => {
  let service: GameDataService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GameDataService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  // Reads the list of `url`, which asks for it, and answers.
  async function flushList(
    name: 'spells' | 'monsters' | 'equipment',
    body: object,
    init?: { status: number; statusText: string },
  ) {
    const list = service[name];
    TestBed.tick();
    httpMock.expectOne(`/api/${name}`).flush(body, init);
    await settle();
    return list;
  }

  it('asks for no list until one is read', () => {
    TestBed.tick();
    httpMock.expectNone((r) => LISTS.includes(r.url));
  });

  it('asks for the list that is read, once for all who read it', () => {
    expect(service.monsters).toBe(service.monsters);
    TestBed.tick();
    // `verify` finds any request for the other two.
    httpMock.expectOne('/api/monsters').flush({ success: true, results: [] });
  });

  it('can be read for the first time inside a computed', async () => {
    const rows = computed(() => service.equipment.value());
    expect(rows()).toEqual([]);
    TestBed.tick();
    httpMock
      .expectOne('/api/equipment')
      .flush({ success: true, results: [{ equipmentID: 1, active: 1 }] });
    await settle();
    expect(rows()).toHaveLength(1);
  });

  it('exposes an empty default list before the request resolves', async () => {
    expect(service.spells.value()).toEqual([]);
    await flushList('spells', { success: true, results: [] });
  });

  it('parses the results array of a list endpoint', async () => {
    await flushList('spells', { success: true, results: [spell] });
    expect(service.spells.value()).toEqual([spell]);
  });

  it('drops retired rows even if the API sends them', async () => {
    await flushList('spells', {
      success: true,
      results: [spell, { ...spell, spellID: 2, active: 0 }, { spellID: 3 }],
    });
    expect(service.spells.value().map((s) => s.spellID)).toEqual([1, 3]);
  });

  it('falls back to an empty list when results is missing', async () => {
    await flushList('spells', { success: true });
    expect(service.spells.value()).toEqual([]);
  });

  it('reports an error on a failed request and can reload', async () => {
    await flushList('monsters', { success: false }, { status: 502, statusText: 'Bad Gateway' });
    expect(service.monsters.error()).toBeTruthy();

    service.monsters.reload();
    TestBed.tick();
    httpMock
      .expectOne('/api/monsters')
      .flush({ success: true, results: [{ monsterID: 1, active: 1 }] });
    await settle();
    expect(service.monsters.error()).toBeUndefined();
    expect(service.monsters.value()).toHaveLength(1);
  });

  it('requests no detail until an id is set, then fetches that id', async () => {
    const id = signal<number | null>(null);
    const detail = TestBed.runInInjectionContext(() => service.spellDetail(() => id()));
    TestBed.tick();
    httpMock.expectNone('/api/spells/1');
    expect(detail.status()).toBe('idle');
    expect(detail.value()).toBeUndefined();

    id.set(1);
    TestBed.tick();
    httpMock
      .expectOne('/api/spells/1')
      .flush({ success: true, results: [{ spellID: 1, spellDescription: 'Boom' }] });
    await settle();
    expect(detail.value()).toMatchObject({ spellID: 1, spellDescription: 'Boom' });
  });

  it('gives an undefined detail when the row is not found', async () => {
    const id = signal<number | null>(5);
    const detail = TestBed.runInInjectionContext(() => service.monsterDetail(() => id()));
    TestBed.tick();
    httpMock.expectOne('/api/monsters/5').flush({ success: true, results: [] });
    await settle();
    expect(detail.value()).toBeUndefined();
  });
});
