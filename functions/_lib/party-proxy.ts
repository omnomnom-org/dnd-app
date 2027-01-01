// The Party Builder's way to the simulator: the PartyPage entrypoint of the
// dnd-app-sim Worker, over a service binding. The simulator adds its own key and
// keeps the limits per visitor; here only what the page sends is let through.
// Nothing is logged but a label and a status.

import { errorResponse } from './error-response';

// Structural types so the handlers can be type-checked and unit-tested from src/.
export interface Env {
  // Optional: without the binding the page is told that it is closed.
  SIM_PARTY?: { fetch(input: string, init?: RequestInit): Promise<Response> };
}
export interface Context {
  request: Request;
  env: Env;
}

// Service bindings ignore the hostname, but the URL has to be absolute.
const UPSTREAM = 'https://dnd-app-sim/api/v1';
const BODY_LIMIT = 64 * 1024;
const MAX_RUNS = 300;
/** What a fight request may hold at the top. The body that goes on is built from these. */
const FIGHT_FIELDS = ['party', 'enemies', 'challenge', 'runs', 'seed', 'story', 'storyFights'];
/** The fights that one request may ask for round by round. */
const MAX_PICKS = 3;
/** The simulator's largest seed, and its last run of one. */
const PICK_MOST = { seed: 4_294_967_295, run: 1999 };
const LIST_KEYS = ['q', 'limit'];
/** The page asks for this many monsters at most. */
const LIST_LIMIT = 20;
const SEARCH_MAX = 100;
/** Passed on with their reason; every other failure gets a fixed text. */
const PASSED_STATUS = [400, 413, 422, 429];
const PASSED_UNAVAILABLE = ['closed', 'restarting'];

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

// The shape of the simulator's refusals, so the page reads both alike.
function problem(status: number, code: string, detail: string, errors: unknown[] = []): Response {
  return Response.json(
    { success: false, code, detail, errors, status },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export function methodNotAllowed(allow: string): Response {
  const response = problem(405, 'method-not-allowed', `Only ${allow} is allowed here.`);
  response.headers.set('Allow', allow);
  return response;
}

// IPv6 as eight groups of four digits, or `null` for what is no address. The URL
// parser checks it and writes a dotted IPv4 tail in hex, so only "::" is left.
function ipv6Groups(address: string): string[] | null {
  let host: string;
  try {
    host = new URL(`http://[${address}]`).hostname.slice(1, -1);
  } catch {
    return null;
  }
  const [head, tail] = host.split('::').map((part) => part.split(':').filter(Boolean));
  const groups = tail
    ? [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail]
    : head;
  return groups.map((group) => group.padStart(4, '0'));
}

// What one visitor is counted by: an IPv4 address, also when it is written inside
// IPv6, or the first four groups of an IPv6 address, which one household shares.
function counted(address: string): string | null {
  if (!address.includes(':')) return address || null;
  const groups = ipv6Groups(address);
  if (!groups) return null;
  if (groups.slice(0, 6).join(':') !== '0000:0000:0000:0000:0000:ffff') {
    return groups.slice(0, 4).join(':');
  }
  return groups
    .slice(6)
    .flatMap((group) => [group.slice(0, 2), group.slice(2)])
    .map((byte) => Number.parseInt(byte, 16))
    .join('.');
}

// The visitor as the simulator gets it: a hash, never the address.
async function visitorKey(request: Request): Promise<string | null> {
  const address = counted(request.headers.get('CF-Connecting-IP') ?? '');
  if (!address) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// A browser names the site that asks. Another site must spend neither the
// visitor's fights nor the list reads, and must not wake the simulator.
function otherSite(request: Request): Response | null {
  const site = request.headers.get('Sec-Fetch-Site');
  if (site === null || site === 'same-origin') return null;
  return problem(403, 'other-site', 'Only this site may ask here.');
}

const noAddress = () => problem(400, 'no-address', 'The visitor’s address is missing.');

const isJson = (response: Response) =>
  /^application\/(problem\+)?json\s*(;|$)/i.test(response.headers.get('Content-Type') ?? '');

async function refusalOf(upstream: Response): Promise<Response> {
  const { status } = upstream;
  let body: unknown = null;
  if (isJson(upstream)) body = await upstream.json().catch(() => null);
  else await upstream.body?.cancel();

  const code = isObject(body) ? str(body['code']) : '';
  const passed =
    PASSED_STATUS.includes(status) || (status === 503 && PASSED_UNAVAILABLE.includes(code));
  if (!isObject(body) || !passed) {
    return errorResponse(status === 503 ? 503 : 502, 'Upstream error');
  }
  const errors = (Array.isArray(body['errors']) ? body['errors'] : [])
    .filter(isObject)
    .map((e) => ({ field: str(e['field']), message: str(e['message']), code: str(e['code']) }));
  const response = problem(status, code, str(body['detail']), errors);
  const retryAfter = upstream.headers.get('Retry-After');
  if (retryAfter && /^\d{1,6}$/.test(retryAfter)) response.headers.set('Retry-After', retryAfter);
  return response;
}

async function forward(
  env: Env,
  path: string,
  init: RequestInit,
  label: string,
): Promise<Response> {
  if (!env.SIM_PARTY) {
    console.error(`${label}: no binding, status 503`);
    return problem(503, 'closed', 'The Encounter Simulator is closed.');
  }
  try {
    const upstream = await env.SIM_PARTY.fetch(`${UPSTREAM}${path}`, init);
    if (upstream.status === 200 && isJson(upstream)) {
      // None of the simulator's headers go to the browser.
      return new Response(upstream.body, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    console.error(`${label}: upstream responded ${upstream.status}`);
    return await refusalOf(upstream);
  } catch {
    console.error(`${label}: upstream fetch failed`);
    return errorResponse(502, 'Upstream error');
  }
}

// The body as text, or `null` once it has grown past the limit: counted as it
// arrives, whatever a length header says.
async function textWithinLimit(request: Request): Promise<string | null> {
  const reader = (request.body as ReadableStream<Uint8Array> | null)?.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > BODY_LIMIT) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

const isCount = (value: unknown, most: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= most;

// A seed and a run and nothing else: see the simulator's `StoryFightPick`.
const isPick = (value: unknown) =>
  isObject(value) &&
  Object.keys(value).every((key) => Object.hasOwn(PICK_MOST, key)) &&
  Object.entries(PICK_MOST).every(([key, most]) => isCount(value[key], most));

const arePicks = (value: unknown) =>
  Array.isArray(value) && value.length > 0 && value.length <= MAX_PICKS && value.every(isPick);

// The body that goes on, or the refusal.
async function fightBody(request: Request): Promise<string | Response> {
  const notAnObject = () => problem(400, 'not-an-object', 'The body must be a JSON object.');
  try {
    const text = await textWithinLimit(request);
    if (text === null) return problem(413, 'payload-too-large', 'A fight may be 64 KB at most.');
    const body: unknown = JSON.parse(text);
    if (!isObject(body)) return notAnObject();

    const other = Object.keys(body).find((key) => !FIGHT_FIELDS.includes(key));
    if (other !== undefined) {
      const detail = `Not part of a fight request: ${other.slice(0, 64)}.`;
      return problem(400, 'not-a-field', detail);
    }
    const runs = body['runs'];
    if (typeof runs !== 'number' || !Number.isInteger(runs) || runs < 1 || runs > MAX_RUNS) {
      const detail = `runs must be a whole number from 1 to ${MAX_RUNS}.`;
      return problem(400, 'runs-out-of-range', detail);
    }
    if (body['storyFights'] !== undefined && !arePicks(body['storyFights'])) {
      const detail = `storyFights must be 1 to ${MAX_PICKS} fights, each a seed and a run.`;
      return problem(400, 'story-fights-out-of-range', detail);
    }
    // Writing it out again fails too, for a body nested very deeply.
    return JSON.stringify({ ...body, includeLog: false });
  } catch {
    return notAnObject();
  }
}

/** POST /api/party/simulate */
export async function simulate({ request, env }: Context): Promise<Response> {
  const refused = otherSite(request);
  if (refused) return refused;
  const type = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') {
    return problem(415, 'not-json', 'The body must be application/json.');
  }
  const body = await fightBody(request);
  if (typeof body !== 'string') return body;
  const visitor = await visitorKey(request);
  if (!visitor) return noAddress();

  const headers = { 'Content-Type': 'application/json', 'X-Visitor-Key': visitor };
  const init = { method: 'POST', headers, body };
  return forward(env, '/simulate/encounter', init, 'party/simulate');
}

// The query that goes on, or `null` for one the page does not send.
function listQuery(search: string): URLSearchParams | null {
  const sent = new URLSearchParams(search);
  const keys = [...sent.keys()];
  if (keys.some((key) => !LIST_KEYS.includes(key)) || new Set(keys).size < keys.length) return null;
  const limit = sent.get('limit') ?? String(LIST_LIMIT);
  if (!/^[1-9]\d?$/.test(limit) || Number(limit) > LIST_LIMIT) return null;
  const q = sent.get('q') ?? '';
  if (q.length > SEARCH_MAX) return null;
  return new URLSearchParams(q ? { q, limit } : { limit });
}

/**
 * How long a browser keeps a list, as the site's other lists. After a change of the
 * simulator's rules an old list would show what is no longer played, so not for long.
 */
const LIST_AGE = 'public, max-age=300';

/** GET /api/party/monsters */
export async function monsters({ request, env }: Context): Promise<Response> {
  const refused = otherSite(request);
  if (refused) return refused;
  const query = listQuery(new URL(request.url).search);
  if (!query) return problem(400, 'unknown-query', 'Unsupported query parameter.');
  const visitor = await visitorKey(request);
  if (!visitor) return noAddress();

  const headers = { 'X-Visitor-Key': visitor };
  const response = await forward(env, `/content/monsters?${query}`, { headers }, 'party/monsters');
  if (response.status === 200) response.headers.set('Cache-Control', LIST_AGE);
  return response;
}

// Both parameters, once each, and nothing else.
function classLevelQuery(search: string): URLSearchParams | null {
  const sent = new URLSearchParams(search);
  const [classSlug, level] = [sent.get('class'), sent.get('level')];
  if ([...sent.keys()].length !== 2 || classSlug === null || level === null) return null;
  if (!/^[a-z]{1,20}$/.test(classSlug) || !/^([1-9]|1\d|20)$/.test(level)) return null;
  return new URLSearchParams({ class: classSlug, level });
}

/** A list that the simulator keeps for one class and level. */
const classLevelList =
  (list: 'spells' | 'feats' | 'items' | 'species') =>
  async ({ request, env }: Context): Promise<Response> => {
    const refused = otherSite(request);
    if (refused) return refused;
    const query = classLevelQuery(new URL(request.url).search);
    if (!query) return problem(400, 'unknown-query', 'Unsupported query parameter.');
    const visitor = await visitorKey(request);
    if (!visitor) return noAddress();

    const headers = { 'X-Visitor-Key': visitor };
    const path = `/content/${list}?${query}`;
    const response = await forward(env, path, { headers }, `party/${list}`);
    if (response.status === 200) response.headers.set('Cache-Control', LIST_AGE);
    return response;
  };

/** GET /api/party/spells */
export const spells = classLevelList('spells');
/** GET /api/party/feats */
export const feats = classLevelList('feats');
/** GET /api/party/items */
export const items = classLevelList('items');
/** GET /api/party/species */
export const species = classLevelList('species');
