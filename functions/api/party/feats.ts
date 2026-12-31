import { feats, methodNotAllowed } from '../../_lib/party-proxy';

// GET /api/party/feats -> the simulator's feats and backgrounds for one class and level.
export const onRequestGet = feats;
// HEAD too: it would only wake the simulator for nothing.
export const onRequest = (): Response => methodNotAllowed('GET');
