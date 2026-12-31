import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spellList } from '../../../dev/party.fixture';
import { SpellLists } from './spell-lists';

describe('SpellLists', () => {
  let lists: SpellLists;
  let http: HttpTestingController;
  const asked = () => http.match(() => true);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    lists = TestBed.inject(SpellLists);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks once for each class and level, however often it is wanted', () => {
    lists.want('wizard', 5);
    lists.want('wizard', 5);
    lists.want('wizard', 6);
    expect(asked().map((r) => r.request.urlWithParams)).toEqual([
      '/api/party/spells?class=wizard&level=5',
      '/api/party/spells?class=wizard&level=6',
    ]);
  });

  it('keeps each answer under what was asked, in whatever order they come', () => {
    lists.want('wizard', 1);
    lists.want('wizard', 5);
    const [first, second] = asked();
    second.flush(spellList('wizard', 5));
    first.flush(spellList('wizard', 1));

    expect(lists.list('wizard', 5)!.level).toBe(5);
    expect(lists.list('wizard', 1)!.level).toBe(1);
    lists.want('wizard', 5);
  });

  it('knows a spell of any list it has', () => {
    expect(lists.spell('fire-bolt')).toBeUndefined();
    lists.want('wizard', 5);
    asked()[0].flush(spellList('wizard', 5));
    expect(lists.spell('fire-bolt')!.name).toBe('Fire Bolt');
    expect(lists.spell('nothing')).toBeUndefined();
  });

  it('asks a failed list again only when told to', () => {
    lists.want('wizard', 5);
    asked()[0].flush('', { status: 503, statusText: 'No' });
    expect(lists.state('wizard', 5)).toEqual({ status: 'failed' });
    expect(lists.list('wizard', 5)).toBeNull();
    lists.want('wizard', 5);
    expect(asked()).toEqual([]);

    lists.retry('wizard', 5);
    lists.retry('wizard', 5);
    const again = asked();
    expect(again).toHaveLength(1);
    again[0].flush(spellList('wizard', 5));
    expect(lists.state('wizard', 5)!.status).toBe('ready');
    lists.retry('wizard', 5);
  });

  it('takes an answer that is no spell list for a failure', () => {
    lists.want('wizard', 5);
    asked()[0].flush({ anything: true });
    expect(lists.state('wizard', 5)).toEqual({ status: 'failed' });
  });
});
