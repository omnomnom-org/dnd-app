import { methodNotAllowed } from '../../_lib/party-proxy';

// GET /api/party/species -> the simulator's species for one class and level.
export { species as onRequestGet } from '../../_lib/party-proxy';
// HEAD too: it would only wake the simulator for nothing.
export const onRequest = (): Response => methodNotAllowed('GET');
