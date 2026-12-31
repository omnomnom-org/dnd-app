import { PartyPageSwitch } from '../app/core/party/party-switch';

export const environment = {
  production: true,
  // Production always talks to the real /api/items Worker.
  useMockApi: false,
  envConfig: {} as Record<string, unknown>,
};

/**
 * The Party Builder: off until the way to the simulator is live. No route, no menu
 * entry. To switch it on: `{ route: partyRoute, fixture: null }`, with `partyRoute`
 * imported as in environment.ts.
 */
export const partyPage: PartyPageSwitch | null = null;
