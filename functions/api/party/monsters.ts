import { methodNotAllowed, monsters } from '../../_lib/party-proxy';

// GET /api/party/monsters -> the simulator's monster list, for the page's search.
export const onRequestGet = monsters;
// HEAD too: it would only wake the simulator for nothing.
export const onRequest = (): Response => methodNotAllowed('GET');
