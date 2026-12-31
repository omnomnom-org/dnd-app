import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { equipment, monsters, spells } from '../../../dev/game-data.fixture';
import { environment } from '../../../environments/environment';
import { mockGameDataInterceptor } from './mock-game-data.interceptor';

describe('mockGameDataInterceptor', () => {
  let http: HttpClient;
  let network: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([mockGameDataInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    network = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    environment.useMockApi = true;
    network.verify();
  });

  it.each([
    ['spells', spells],
    ['monsters', monsters],
    ['equipment', equipment],
  ])('serves the sample %s without a network call', async (kind, rows) => {
    expect(rows.length).toBeGreaterThan(0);
    expect(await firstValueFrom(http.get(`/api/${kind}`))).toEqual({
      success: true,
      results: rows,
    });
  });

  it('serves one row by its ID, and none for an ID it does not have', async () => {
    const monster = monsters[1];
    expect(await firstValueFrom(http.get(`/api/monsters/${monster.monsterID}`))).toEqual({
      success: true,
      results: [monster],
    });
    expect(await firstValueFrom(http.get('/api/monsters/999999'))).toEqual({
      success: true,
      results: [],
    });
  });

  it('lets everything else through to the network', () => {
    http.get('/api/items').subscribe();
    http.get('/api/monsters/goblin').subscribe();
    http.post('/api/monsters', {}).subscribe();
    for (const url of ['/api/items', '/api/monsters/goblin', '/api/monsters']) {
      network.expectOne(url).flush({});
    }
  });

  it('stays out of the way where the mock is off', () => {
    environment.useMockApi = false;
    http.get('/api/monsters').subscribe();
    network.expectOne('/api/monsters').flush({});
  });
});
