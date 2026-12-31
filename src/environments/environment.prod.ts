import { PartyPageSwitch } from '../app/core/party/party-switch';
import { encounterSimulatorRoutes } from '../app/party-builder/encounter-simulator.route';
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
 * The Encounter Simulator. To take it out of the site, routes and menu entry, set `null`;
 * that alone does not close the way to the simulator, see README.md.
 */
export const partyPage: PartyPageSwitch | null = {
  routes: encounterSimulatorRoutes,
  fixture: null,
};
