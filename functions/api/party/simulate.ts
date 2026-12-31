import { methodNotAllowed, simulate } from '../../_lib/party-proxy';

// POST /api/party/simulate -> the simulator's encounter endpoint.
export const onRequestPost = simulate;
export const onRequest = (): Response => methodNotAllowed('POST');
