import { Route } from '@angular/router';

/**
 * What the `partyPage` switch in src/environments/ holds when the Party Builder
 * is on; `null` when it is off. The environment files import what goes in, so
 * that a build with the switch off carries neither the page nor its sample data.
 */
export interface PartyPageSwitch {
  route: Route;
  /** Sample answers for the mock; only where `useMockApi` is on. */
  fixture: (() => Promise<typeof import('../../../dev/party.fixture')>) | null;
}
