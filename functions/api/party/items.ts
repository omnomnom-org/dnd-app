import { methodNotAllowed } from '../../_lib/party-proxy';

// GET /api/party/items -> the simulator's magic items for one class and level.
export { items as onRequestGet } from '../../_lib/party-proxy';
// HEAD too: it would only wake the simulator for nothing.
export const onRequest = (): Response => methodNotAllowed('GET');
