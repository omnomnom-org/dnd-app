import { PartyPageSwitch } from '../app/core/party/party-switch';
import { partyRoute } from '../app/party-builder/party-builder.route';

export const environment = {
  production: false,
  // Dev serves the local sample catalog via the mock interceptor.
  useMockApi: true,
  envConfig: {} as Record<string, unknown>,
};

/** The Party Builder, played against the mock here. See environment.prod.ts. */
export const partyPage: PartyPageSwitch | null = {
  route: partyRoute,
  fixture: () => import('../dev/party.fixture'),
};
