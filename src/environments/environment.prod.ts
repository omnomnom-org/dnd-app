import { PartyPageSwitch } from '../app/core/party/party-switch';
import { Fixtures } from '../dev/fixtures';

export const environment = {
  production: true,
  // Production always talks to the real /api/items Worker.
  useMockApi: false,
  envConfig: {} as Record<string, unknown>,
};

/** None: made-up items and game data stay out of the build. */
export const fixtures: Fixtures | null = null;

/**
 * The Party Builder: off until one real party was played over the deployed way to
 * the simulator (scripts/play-party.sh). No route, no menu entry. To switch it on:
 * `{ route: partyRoute, fixture: null }`, with `partyRoute` imported as in
 * environment.ts.
 */
export const partyPage: PartyPageSwitch | null = null;
