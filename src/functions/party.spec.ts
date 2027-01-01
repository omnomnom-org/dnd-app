// @vitest-environment node
// A Function runs in a Worker: the streams and requests here are not a browser’s.
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  onRequest as onOtherItems,
  onRequestGet as onItems,
} from '../../functions/api/party/items';
import {
  onRequest as onOtherFeats,
  onRequestGet as onFeats,
} from '../../functions/api/party/feats';
import { onRequest as onOtherList, onRequestGet } from '../../functions/api/party/monsters';
import {
  onRequest as onOtherSpecies,
  onRequestGet as onSpecies,
} from '../../functions/api/party/species';
import { onRequest as onOtherFight, onRequestPost } from '../../functions/api/party/simulate';
import {
  onRequest as onOtherSpells,
  onRequestGet as onSpells,
} from '../../functions/api/party/spells';
import { readProblem } from '../app/core/party/party.service';
import { buildRequest } from '../app/core/party/party-request';
import { Fight, Hero } from '../app/core/party/party.model';

type Upstream = () => Promise<Response> | Response;
type Stub = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;
type Json = Record<string, unknown>;

// Addresses from the ranges kept for documentation.
const ADDRESS = '203.0.113.7';
const FIGHT = { party: [], enemies: [], runs: 50, seed: 1 };
const BASE = 'https://dnd.example/api/party';

const bytesOf = (text: string) => new TextEncoder().encode(text).byteLength;
const sha256 = async (text: string) => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
};
const answer = () => Response.json({ winRate: 0.5 });
const stub = (upstream: Upstream = answer): Stub => vi.fn(async () => upstream());

interface Options {
  upstream?: Upstream;
  /** Without the service binding. */
  unbound?: boolean;
  /** `null` leaves the header out. */
  headers?: Record<string, string | null>;
}

function headersOf(base: Record<string, string>, more: Options['headers']): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries({ ...base, ...more })) {
    if (value !== null) headers.set(name, value);
  }
  return headers;
}

async function run(
  handler: typeof onRequestPost,
  url: string,
  init: RequestInit,
  options: Options,
) {
  const fetchStub = stub(options.upstream);
  const env = options.unbound ? {} : { SIM_PARTY: { fetch: fetchStub } };
  const res = await handler({ request: new Request(url, init), env });
  return { res, fetchStub };
}

function post(body: BodyInit | object = FIGHT, options: Options = {}) {
  const raw = typeof body === 'string' || body instanceof ReadableStream;
  const headers = headersOf(
    { 'Content-Type': 'application/json', 'CF-Connecting-IP': ADDRESS },
    options.headers,
  );
  const init = {
    method: 'POST',
    headers,
    body: raw ? (body as BodyInit) : JSON.stringify(body),
    duplex: 'half',
  };
  return run(onRequestPost, `${BASE}/simulate`, init, options);
}

function list(query: string, options: Options = {}) {
  const headers = headersOf({ 'CF-Connecting-IP': ADDRESS }, options.headers);
  return run(onRequestGet, `${BASE}/monsters${query}`, { headers }, options);
}

function spellList(query: string, options: Options = {}) {
  const headers = headersOf({ 'CF-Connecting-IP': ADDRESS }, options.headers);
  return run(onSpells, `${BASE}/spells${query}`, { headers }, options);
}

function itemList(query: string, options: Options = {}) {
  const headers = headersOf({ 'CF-Connecting-IP': ADDRESS }, options.headers);
  return run(onItems, `${BASE}/items${query}`, { headers }, options);
}

function featList(query: string, options: Options = {}) {
  const headers = headersOf({ 'CF-Connecting-IP': ADDRESS }, options.headers);
  return run(onFeats, `${BASE}/feats${query}`, { headers }, options);
}

function speciesList(query: string, options: Options = {}) {
  const headers = headersOf({ 'CF-Connecting-IP': ADDRESS }, options.headers);
  return run(onSpecies, `${BASE}/species${query}`, { headers }, options);
}

/** What went on to the simulator. */
function sent(fetchStub: Stub) {
  expect(fetchStub).toHaveBeenCalledTimes(1);
  const [url, init] = fetchStub.mock.calls[0];
  return {
    url,
    method: init?.method ?? 'GET',
    headers: init?.headers as Record<string, string>,
    body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Json) : init?.body,
  };
}

async function visitorOf(address: string): Promise<string> {
  const { fetchStub } = await post(FIGHT, { headers: { 'CF-Connecting-IP': address } });
  return sent(fetchStub).headers['X-Visitor-Key'];
}

async function refusal(result: ReturnType<typeof post>, status: number, code: string) {
  const { res, fetchStub } = await result;
  expect(res.status).toBe(status);
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  const body = (await res.json()) as Json;
  expect(body).toMatchObject({ success: false, code, errors: [], status });
  expect(fetchStub).not.toHaveBeenCalled();
  return body;
}

const problem = (status: number, body: Json, headers: Record<string, string> = {}): Upstream => {
  return () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/problem+json', ...headers },
    });
};

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('POST /api/party/simulate', () => {
  it('sends the fight on with the visitor key and nothing else of the visitor', async () => {
    const { res, fetchStub } = await post(FIGHT, {
      headers: {
        Cookie: 'a=b',
        Authorization: 'Bearer x',
        'User-Agent': 'some browser',
        'Sec-Fetch-Site': 'same-origin',
      },
    });

    expect(res.status).toBe(200);
    expect(sent(fetchStub)).toEqual({
      url: 'https://dnd-app-sim/api/v1/simulate/encounter',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Visitor-Key': await sha256(ADDRESS) },
      body: { ...FIGHT, includeLog: false },
    });
  });

  const heroes: Hero[] = [
    { id: 4, name: '  Ånn ', classSlug: 'fighter', role: 'tank', level: 5 },
    { id: 9, name: 'Bo', classSlug: 'cleric', role: 'healer', level: 3 },
  ];
  const challenge: Fight = {
    kind: 'difficulty',
    difficulty: 'moderate',
    percent: 100,
    shape: 'pack',
  };
  const picked: Fight = {
    kind: 'monsters',
    picks: [{ slug: 'goblin-warrior', name: 'Goblin Warrior', cr: 0.25, count: 4 }],
  };

  for (const [name, fight] of [
    ['a challenge', challenge],
    ['picked monsters', picked],
  ] as const) {
    it(`takes what the page builds for ${name} unchanged`, async () => {
      const request = buildRequest(heroes, fight, { runs: 300, seed: 3 });
      const { res, fetchStub } = await post(request);

      expect(res.status).toBe(200);
      expect(sent(fetchStub).body).toEqual({ ...request, includeLog: false });
    });
  }

  it('passes the answer on without the simulator’s headers', async () => {
    const { res } = await post(FIGHT, {
      upstream: () =>
        Response.json({ winRate: 0.5 }, { headers: { 'Set-Cookie': 'a=b', 'X-Inside': '1' } }),
    });

    expect(await res.json()).toEqual({ winRate: 0.5 });
    expect([...res.headers]).toEqual([
      ['cache-control', 'no-store'],
      ['content-type', 'application/json'],
    ]);
  });

  it('refuses other sites', async () => {
    for (const site of ['cross-site', 'same-site', 'none']) {
      await refusal(post(FIGHT, { headers: { 'Sec-Fetch-Site': site } }), 403, 'other-site');
    }
  });

  it('refuses every content type but JSON', async () => {
    for (const type of ['text/plain', 'application/jsonx', 'multipart/form-data', null]) {
      // A string body would set a type of its own when there is none.
      const body = new Blob([JSON.stringify(FIGHT)]).stream();
      await refusal(post(body, { headers: { 'Content-Type': type } }), 415, 'not-json');
    }
    const { res } = await post(FIGHT, {
      headers: { 'Content-Type': 'Application/JSON; charset=utf-8' },
    });
    expect(res.status).toBe(200);
  });

  // A fight whose JSON is `bytes` long, mostly in letters of two bytes.
  const sized = (bytes: number) => {
    const empty = JSON.stringify({ ...FIGHT, seed: '' });
    const rest = bytes - bytesOf(empty);
    return JSON.stringify({
      ...FIGHT,
      seed: 'é'.repeat(Math.floor(rest / 2)) + 'x'.repeat(rest % 2),
    });
  };

  it('takes 64 KB and not one byte more, counted in bytes', async () => {
    expect(bytesOf(sized(65536))).toBe(65536);
    expect((await post(sized(65536))).res.status).toBe(200);
    await refusal(post(sized(65537)), 413, 'payload-too-large');
  });

  it('counts while it reads, whatever the length header says, and stops reading', async () => {
    // 1 MB, which ends all the same: a Function that read on would fail, not hang.
    let chunks = 0;
    let cancelled = false;
    const long = new ReadableStream({
      pull: (controller) => {
        if (++chunks > 1024) controller.close();
        else controller.enqueue(new Uint8Array(1024).fill(32));
      },
      cancel: () => {
        cancelled = true;
      },
    });

    await refusal(post(long, { headers: { 'Content-Length': '2' } }), 413, 'payload-too-large');
    expect(chunks).toBeLessThan(100);
    expect(cancelled).toBe(true);
  });

  it('keeps a letter that is split between two chunks', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ ...FIGHT, seed: 'Ånn' }));
    // The first byte of the two that write "Å".
    const cut = bytes.indexOf(0xc3) + 1;
    const body = new ReadableStream({
      start: (controller) => {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    });
    const { fetchStub } = await post(body);

    expect(sent(fetchStub).body).toMatchObject({ seed: 'Ånn' });
  });

  it('refuses what is not a JSON object', async () => {
    const deep = `{"runs":1,"party":${'['.repeat(30000)}${']'.repeat(30000)}}`;
    for (const body of ['', 'nonsense', '[]', '1', 'null', '"x"', deep]) {
      await refusal(post(body), 400, 'not-an-object');
    }
  });

  it('passes on the question for the story', async () => {
    const { res, fetchStub } = await post({ ...FIGHT, story: true });

    expect(res.status).toBe(200);
    expect(sent(fetchStub).body).toMatchObject({ story: true });
  });

  it('passes on the fights asked for round by round, and adds nothing without them', async () => {
    const storyFights = [
      { seed: 0, run: 0 },
      { seed: 4_294_967_295, run: 1999 },
      { seed: 3, run: 62 },
    ];
    const asked = await post({ ...FIGHT, storyFights });

    expect(asked.res.status).toBe(200);
    expect(sent(asked.fetchStub).body).toEqual({ ...FIGHT, storyFights, includeLog: false });

    const plain = await post(FIGHT);
    expect(sent(plain.fetchStub).body).not.toHaveProperty('storyFights');
  });

  it.each([
    ['none', []],
    ['four', [0, 1, 2, 3].map((run) => ({ seed: 1, run }))],
    ['no list', { seed: 1, run: 0 }],
    ['nothing', null],
    ['a pick that is no object', [7]],
    ['a pick without a run', [{ seed: 1 }]],
    ['a pick without a seed', [{ run: 1 }]],
    ['a pick with another field', [{ seed: 1, run: 0, log: true }]],
    ['a run in words', [{ seed: 1, run: '0' }]],
    ['a run that is not whole', [{ seed: 1, run: 0.5 }]],
    ['a negative run', [{ seed: 1, run: -1 }]],
    ['a run beyond the simulator’s', [{ seed: 1, run: 2000 }]],
    ['a negative seed', [{ seed: -1, run: 0 }]],
    ['a seed beyond the simulator’s', [{ seed: 4_294_967_296, run: 0 }]],
  ])('refuses fights round by round that are %s', async (_, storyFights) => {
    const answer = post({ ...FIGHT, storyFights });
    await refusal(answer, 400, 'story-fights-out-of-range');
  });

  it('refuses and names every other field at the top', async () => {
    for (const name of ['level', 'includeLog', '__proto__']) {
      const body = `{"runs":50,${JSON.stringify(name)}:1}`;
      const { detail } = await refusal(post(body), 400, 'not-a-field');
      expect(detail).toBe(`Not part of a fight request: ${name}.`);
    }
    const { detail } = await refusal(post(`{"${'n'.repeat(500)}":1}`), 400, 'not-a-field');
    expect(String(detail).length).toBeLessThan(100);
  });

  it('takes 1 to 300 runs', async () => {
    for (const runs of [1, 300]) {
      expect((await post({ ...FIGHT, runs })).res.status).toBe(200);
    }
    for (const runs of [0, -1, 301, 1.5, '50', null, undefined]) {
      await refusal(post({ ...FIGHT, runs }), 400, 'runs-out-of-range');
    }
  });

  it('answers other methods with 405', async () => {
    const res = onOtherFight();

    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('POST');
  });
});

describe('the visitor key', () => {
  it('is the hash of an IPv4 address', async () => {
    expect(await visitorOf(ADDRESS)).toBe(await sha256(ADDRESS));
    expect(await visitorOf(ADDRESS)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is the hash of the first four groups of an IPv6 address, written out in full', async () => {
    const key = await sha256('2001:0db8:0001:0002');

    for (const address of ['2001:db8:1:2:3:4:5:6', '2001:DB8:1:2::9', '2001:0db8:0001:0002::']) {
      expect(await visitorOf(address), address).toBe(key);
    }
    expect(await visitorOf('2001:db8::1')).toBe(await sha256('2001:0db8:0000:0000'));
    expect(await visitorOf('::1')).toBe(await sha256('0000:0000:0000:0000'));
    expect(await visitorOf('2001:db8:1:3::9')).not.toBe(key);
  });

  it('counts an IPv4 address inside IPv6 as that address', async () => {
    for (const address of [`::ffff:${ADDRESS}`, '::FFFF:cb00:7107', '0:0:0:0:0:ffff:cb00:7107']) {
      expect(await visitorOf(address), address).toBe(await sha256(ADDRESS));
    }
  });

  it('counts an IPv6 address that only ends like an IPv4 inside IPv6 as IPv6', async () => {
    const address = '2001:db8:1:2:0:ffff:cb00:7107';

    expect(await visitorOf(address)).toBe(await sha256('2001:0db8:0001:0002'));
  });

  it('is never what the browser says about itself', async () => {
    const headers = { 'X-Visitor-Key': 'a'.repeat(64), 'X-Forwarded-For': '198.51.100.9' };
    for (const result of [post(FIGHT, { headers }), list('?limit=1', { headers })]) {
      const { fetchStub } = await result;

      expect(sent(fetchStub).headers['X-Visitor-Key']).toBe(await sha256(ADDRESS));
    }
  });

  it('takes no address from X-Forwarded-For', async () => {
    const headers = { 'CF-Connecting-IP': null, 'X-Forwarded-For': ADDRESS };

    await refusal(post(FIGHT, { headers }), 400, 'no-address');
    await refusal(list('?limit=1', { headers }), 400, 'no-address');
  });

  it('refuses a request without an address', async () => {
    for (const address of [null, '', 'not:an:address']) {
      const headers = { 'CF-Connecting-IP': address };
      await refusal(post(FIGHT, { headers }), 400, 'no-address');
      await refusal(list('?limit=1', { headers }), 400, 'no-address');
    }
  });
});

describe('GET /api/party/monsters', () => {
  it('sends the page’s search and its warm-up on, with the visitor key alone', async () => {
    for (const [query, sentOn] of [
      ['?q=gob&limit=20', '?q=gob&limit=20'],
      ['?limit=1', '?limit=1'],
      ['?q=a%26level%3D5', '?q=a%26level%3D5&limit=20'],
      ['', '?limit=20'],
    ]) {
      const { res, fetchStub } = await list(query, { headers: { Cookie: 'a=b' } });

      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
      expect(sent(fetchStub)).toEqual({
        url: `https://dnd-app-sim/api/v1/content/monsters${sentOn}`,
        method: 'GET',
        headers: { 'X-Visitor-Key': await sha256(ADDRESS) },
        body: undefined,
      });
    }
  });

  it('refuses other sites, and takes the page’s own', async () => {
    for (const site of ['cross-site', 'same-site', 'none']) {
      const headers = { 'Sec-Fetch-Site': site };
      await refusal(list('?limit=1', { headers }), 403, 'other-site');
    }
    const headers = { 'Sec-Fetch-Site': 'same-origin' };
    for (const query of ['?limit=1', '?q=gob&limit=20']) {
      expect((await list(query, { headers })).res.status).toBe(200);
    }
  });

  it('refuses every query the page does not send', async () => {
    for (const query of [
      'level=5',
      'cursor=x',
      'minCr=1',
      'q=a&q=b',
      'limit=1&limit=2',
      'limit=0',
      'limit=21',
      'limit=400',
      'limit=1.5',
      'limit=',
      `q=${'a'.repeat(101)}`,
    ]) {
      await refusal(list(`?${query}`), 400, 'unknown-query');
    }
    expect((await list(`?q=${'a'.repeat(100)}`)).res.status).toBe(200);
  });

  it('lets no failure be cached', async () => {
    const { res } = await list('?limit=1', { upstream: problem(503, { code: 'unavailable' }) });

    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('answers other methods with 405', async () => {
    const res = onOtherList();

    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET');
  });
});

describe('GET /api/party/spells', () => {
  it('sends class and level on, with the visitor key alone', async () => {
    for (const [query, sentOn] of [
      ['?class=wizard&level=1', '?class=wizard&level=1'],
      ['?level=20&class=bard', '?class=bard&level=20'],
    ]) {
      const { res, fetchStub } = await spellList(query, { headers: { Cookie: 'a=b' } });

      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
      expect(sent(fetchStub)).toEqual({
        url: `https://dnd-app-sim/api/v1/content/spells${sentOn}`,
        method: 'GET',
        headers: { 'X-Visitor-Key': await sha256(ADDRESS) },
        body: undefined,
      });
    }
  });

  it('asks nothing unless class and level both stand, once each and well formed', async () => {
    for (const query of [
      '',
      'class=wizard',
      'level=5',
      'class=wizard&level=5&q=a',
      'class=wizard&class=bard',
      'level=5&level=6',
      'class=wizard&level=5&level=6',
      'class=&level=5',
      'class=Wizard&level=5',
      'class=wizard%26q%3D1&level=5',
      `class=${'a'.repeat(21)}&level=5`,
      'class=wizard&level=0',
      'class=wizard&level=21',
      'class=wizard&level=05',
      'class=wizard&level=5.5',
      'class=wizard&level=',
    ]) {
      await refusal(spellList(`?${query}`), 400, 'unknown-query');
    }
  });

  it('refuses another site before anything is asked', async () => {
    for (const site of ['cross-site', 'same-site', 'none']) {
      const headers = { 'Sec-Fetch-Site': site };
      await refusal(spellList('?class=wizard&level=5', { headers }), 403, 'other-site');
    }
  });

  it('asks nothing for a visitor without an address', async () => {
    const headers = { 'CF-Connecting-IP': null };
    await refusal(spellList('?class=wizard&level=5', { headers }), 400, 'no-address');
  });

  it('lets no failure be cached', async () => {
    const upstream = problem(503, { code: 'unavailable' });
    const { res } = await spellList('?class=wizard&level=5', { upstream });

    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('answers other methods with 405', () => {
    const res = onOtherSpells();

    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET');
  });
});

describe('GET /api/party/feats', () => {
  it('sends class and level on, with the visitor key alone', async () => {
    const headers = { Cookie: 'a=b' };
    const { res, fetchStub } = await featList('?level=20&class=fighter', { headers });

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(sent(fetchStub)).toEqual({
      url: 'https://dnd-app-sim/api/v1/content/feats?class=fighter&level=20',
      method: 'GET',
      headers: { 'X-Visitor-Key': await sha256(ADDRESS) },
      body: undefined,
    });
  });

  it('asks nothing unless class and level both stand, once each and well formed', async () => {
    for (const query of [
      'class=wizard',
      'level=5',
      'class=wizard&level=5&q=a',
      'class=Wizard&level=5',
      'class=wizard&level=21',
    ]) {
      await refusal(featList(`?${query}`), 400, 'unknown-query');
    }
  });

  it('refuses another site before anything is asked', async () => {
    const headers = { 'Sec-Fetch-Site': 'cross-site' };
    await refusal(featList('?class=wizard&level=5', { headers }), 403, 'other-site');
  });

  it('answers other methods with 405', () => {
    const res = onOtherFeats();

    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET');
  });
});

describe('GET /api/party/items', () => {
  it('sends class and level on, with the visitor key alone', async () => {
    const headers = { Cookie: 'a=b' };
    const { res, fetchStub } = await itemList('?level=5&class=monk', { headers });

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(sent(fetchStub)).toEqual({
      url: 'https://dnd-app-sim/api/v1/content/items?class=monk&level=5',
      method: 'GET',
      headers: { 'X-Visitor-Key': await sha256(ADDRESS) },
      body: undefined,
    });
  });

  it('takes no search of its own: the page searches the whole list', async () => {
    await refusal(itemList('?class=monk&level=5&q=belt'), 400, 'unknown-query');
  });

  it('refuses another site before anything is asked', async () => {
    const headers = { 'Sec-Fetch-Site': 'cross-site' };
    await refusal(itemList('?class=monk&level=5', { headers }), 403, 'other-site');
  });

  it('answers other methods with 405', () => {
    const res = onOtherItems();

    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET');
  });
});

describe('GET /api/party/species', () => {
  it('sends class and level on, with the visitor key alone', async () => {
    const headers = { Cookie: 'a=b' };
    const { res, fetchStub } = await speciesList('?level=5&class=druid', { headers });

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(sent(fetchStub)).toEqual({
      url: 'https://dnd-app-sim/api/v1/content/species?class=druid&level=5',
      method: 'GET',
      headers: { 'X-Visitor-Key': await sha256(ADDRESS) },
      body: undefined,
    });
  });

  it('takes class and level alone', async () => {
    await refusal(speciesList('?class=druid&level=5&species=elf'), 400, 'unknown-query');
  });

  it('refuses another site before anything is asked', async () => {
    const headers = { 'Sec-Fetch-Site': 'cross-site' };
    await refusal(speciesList('?class=druid&level=5', { headers }), 403, 'other-site');
  });

  it('answers other methods with 405', () => {
    const res = onOtherSpecies();

    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET');
  });
});

describe('what comes back from the simulator', () => {
  const reason = {
    type: 'https://example.invalid/errors/x',
    title: 'Title',
    detail: 'The reason.',
    code: 'some-code',
    instance: '/inside',
    errors: [{ field: 'party[0].level', message: 'Too high.', code: 'out-of-range', value: 9 }],
  };

  it('passes a refusal on with its reason, and only these fields', async () => {
    for (const status of [400, 413, 422, 429]) {
      const upstream = problem(status, reason, { 'Retry-After': '60', 'X-Inside': '1' });
      const { res } = await post(FIGHT, { upstream });

      expect(res.status).toBe(status);
      expect([...res.headers]).toEqual([
        ['cache-control', 'no-store'],
        ['content-type', 'application/json'],
        ['retry-after', '60'],
      ]);
      expect(await res.json()).toEqual({
        success: false,
        code: 'some-code',
        detail: 'The reason.',
        errors: [{ field: 'party[0].level', message: 'Too high.', code: 'out-of-range' }],
        status,
      });
    }
  });

  it('passes on no code, detail or message that is not a string', async () => {
    const inside = { address: '10.0.0.1' };
    const upstream = problem(422, {
      code: inside,
      detail: inside,
      errors: [{ field: inside, message: inside, code: inside }],
    });
    const { res } = await post(FIGHT, { upstream });

    expect(await res.json()).toEqual({
      success: false,
      code: '',
      detail: '',
      errors: [{ field: '', message: '', code: '' }],
      status: 422,
    });
  });

  it('passes on that it is closed or restarting', async () => {
    for (const code of ['closed', 'restarting']) {
      const upstream = problem(503, { code, detail: 'Later.' }, { 'Retry-After': '60' });
      const { res } = await list('?limit=1', { upstream });

      expect(res.status).toBe(503);
      expect(res.headers.get('Retry-After')).toBe('60');
      expect(await res.json()).toMatchObject({ code, detail: 'Later.' });
    }
  });

  it('passes on no Retry-After that is not a number of seconds', async () => {
    const upstream = problem(429, reason, { 'Retry-After': 'soon, from 10.0.0.1' });

    expect((await post(FIGHT, { upstream })).res.headers.has('Retry-After')).toBe(false);
  });

  const secret = { code: 'closed', detail: 'inside detail' };
  const hidden: [string, Upstream, number][] = [
    ['a 500', problem(500, secret), 502],
    ['a 502', problem(502, secret), 502],
    ['a 401', problem(401, secret), 502],
    ['a 404', problem(404, secret), 502],
    ['a 201', () => Response.json(secret, { status: 201 }), 502],
    ['another 503', problem(503, { ...secret, code: 'unavailable' }), 503],
    ['a 503 page', () => new Response('inside detail', { status: 503 }), 503],
    ['a 429 that is not JSON', () => new Response(JSON.stringify(secret), { status: 429 }), 502],
    [
      'a broken JSON body',
      () =>
        new Response('inside detail', {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      502,
    ],
    ['a JSON list', () => Response.json([secret], { status: 400 }), 502],
    ['a 200 that is not JSON', () => new Response('inside detail'), 502],
    [
      'a thrown fetch',
      () => {
        throw new Error('inside detail');
      },
      502,
    ],
  ];
  for (const [name, upstream, status] of hidden) {
    it(`answers ${name} with a fixed text`, async () => {
      const { res } = await post(FIGHT, { upstream });

      expect(res.status).toBe(status);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(res.headers.has('Retry-After')).toBe(false);
      expect(await res.json()).toEqual({ success: false, error: 'Upstream error' });
    });
  }

  it('says closed when the binding is missing', async () => {
    await refusal(post(FIGHT, { unbound: true }), 503, 'closed');
    await refusal(list('?limit=1', { unbound: true }), 503, 'closed');
  });

  it('logs a label and a status, and nothing of the request or the answer', async () => {
    await post(FIGHT, { upstream: problem(422, reason) });
    await list('?q=secretname', {
      upstream: () => {
        throw new Error('inside detail');
      },
    });
    await post(FIGHT, { unbound: true });
    await post(FIGHT);

    expect(logged.mock.calls).toEqual([
      ['party/simulate: upstream responded 422'],
      ['party/monsters: upstream fetch failed'],
      ['party/simulate: no binding, status 503'],
    ]);
  });
});

describe('the page reading what comes back', () => {
  async function read(result: ReturnType<typeof post> | Response) {
    const res = result instanceof Response ? result : (await result).res;
    const body = (await res.json()) as Json;
    const error = new HttpErrorResponse({
      status: res.status,
      error: body,
      headers: new HttpHeaders(Object.fromEntries(res.headers)),
    });
    return { body, problem: readProblem(error) };
  }

  const mismatch = 'This page is out of date. Reload it and try again.';
  const refusals: [string, () => ReturnType<typeof post> | Response, string][] = [
    ['not-json', () => post(FIGHT, { headers: { 'Content-Type': 'text/plain' } }), mismatch],
    ['not-an-object', () => post('[]'), mismatch],
    ['not-a-field', () => post({ ...FIGHT, level: 5 }), mismatch],
    ['runs-out-of-range', () => post({ ...FIGHT, runs: 301 }), mismatch],
    ['unknown-query', () => list('?level=5'), mismatch],
    ['method-not-allowed', () => onOtherFight(), mismatch],
    ['method-not-allowed', () => onOtherList(), mismatch],
    ['payload-too-large', () => post(' '.repeat(65537)), 'This fight is too large to send.'],
    [
      'other-site',
      () => post(FIGHT, { headers: { 'Sec-Fetch-Site': 'cross-site' } }),
      'The server only takes fights from this site. Reload the page and try again.',
    ],
    [
      'no-address',
      () => post(FIGHT, { headers: { 'CF-Connecting-IP': null } }),
      'The server cannot tell where this request comes from. Try again later.',
    ],
    [
      'closed',
      () => post(FIGHT, { unbound: true }),
      'The encounter simulator is switched off for now. Nothing is lost.',
    ],
  ];
  for (const [code, refused, sentence] of refusals) {
    it(`has its own sentence for ${code}`, async () => {
      const { body, problem: shown } = await read(refused());

      expect(body['code']).toBe(code);
      expect(shown.message).toBe(sentence);
      expect(shown.errors).toEqual([]);
    });
  }

  it('reads the simulator’s reasons through the Function', async () => {
    const upstream = problem(422, {
      code: 'unsupported-hero',
      detail: 'That hero cannot fight yet.',
      errors: [{ field: 'party[0]', message: 'No such class.', code: 'x' }],
    });
    const { problem: shown } = await read(post(FIGHT, { upstream }));

    expect(shown).toMatchObject({
      kind: 'refused',
      message: 'That hero cannot fight yet.',
      errors: [{ field: 'party[0]', message: 'No such class.' }],
    });
  });

  it('asks once more after a busy simulator, and not when it is closed', async () => {
    const busy = problem(429, { code: 'busy' }, { 'Retry-After': '5' });
    const closed = problem(503, { code: 'closed' }, { 'Retry-After': '60' });

    expect((await read(post(FIGHT, { upstream: busy }))).problem.retryAfter).toBe(5);
    expect((await read(post(FIGHT, { upstream: closed }))).problem.retryAfter).toBeNull();
  });

  it('says that nothing answered for a failure with a fixed text', async () => {
    const { problem: shown } = await read(post(FIGHT, { upstream: problem(500, {}) }));

    expect(shown.message).toBe('The simulator did not answer. Nothing is lost.');
    expect(shown.kind).toBe('unreachable');
  });
});
