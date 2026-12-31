import { methodNotAllowed, spells } from '../../_lib/party-proxy';

// GET /api/party/spells -> the simulator's spell list of one class and level.
export const onRequestGet = spells;
// HEAD too: it would only wake the simulator for nothing.
export const onRequest = (): Response => methodNotAllowed('GET');
