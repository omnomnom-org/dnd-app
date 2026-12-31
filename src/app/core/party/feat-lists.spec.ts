import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { featList } from '../../../dev/party.fixture';
import { FeatLists } from './feat-lists';

// What it shares with the spell lists (failures, asking again) is tested there.
describe('FeatLists', () => {
  let lists: FeatLists;
  let http: HttpTestingController;
  const asked = () => http.match(() => true);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    lists = TestBed.inject(FeatLists);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks once for each class and level and keeps each answer under what was asked', () => {
    lists.want('fighter', 8);
    lists.want('fighter', 8);
    lists.want('wizard', 1);
    const [first, second] = asked();
    expect([first, second].map((r) => r.request.urlWithParams)).toEqual([
      '/api/party/feats?class=fighter&level=8',
      '/api/party/feats?class=wizard&level=1',
    ]);

    second.flush(featList('wizard', 1));
    expect(lists.list('fighter', 8)).toBeNull();
    first.flush(featList('fighter', 8));
    expect(lists.list('fighter', 8)!.slots).toEqual([4, 6, 8]);
    expect(lists.list('wizard', 1)!.slots).toEqual([]);
    lists.want('fighter', 8);
  });

  it('knows a feat and a background of any list it has', () => {
    expect(lists.feat('alert')).toBeUndefined();
    lists.want('fighter', 8);
    asked()[0].flush(featList('fighter', 8));

    expect(lists.feat('great-weapon-fighting')!.name).toBe('Great Weapon Fighting');
    expect(lists.background('sage')!.feat).toBe('magic-initiate');
    expect(lists.feat('nothing')).toBeUndefined();
    expect(lists.background('nothing')).toBeUndefined();
  });

  it('does not speak of fights when the list is refused for being asked too often', () => {
    lists.want('fighter', 8);
    asked()[0].flush(null, { status: 429, statusText: 'Too Many Requests' });
    expect(lists.state('fighter', 8)).toEqual({
      status: 'failed',
      message: 'The list could not be read just now. Try again in a minute.',
    });
    lists.retry('fighter', 8);
    asked()[0].flush(null, { status: 500, statusText: 'Bad' });
    expect(lists.state('fighter', 8)).not.toMatchObject({
      message: 'The list could not be read just now. Try again in a minute.',
    });
  });

  it('takes an answer that is no list of feats for a failure', () => {
    lists.want('fighter', 8);
    asked()[0].flush({ spells: [] });
    expect(lists.state('fighter', 8)!.status).toBe('failed');
  });
});
