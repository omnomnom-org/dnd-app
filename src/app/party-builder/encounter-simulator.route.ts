import { Routes } from '@angular/router';
import { NavData } from '../app.routes';

// Not listed in app.routes.ts itself: the `partyPage` switch in src/environments/
// brings it in, so a build with the switch off has no trace of it.
export const encounterSimulatorRoutes: Routes = [
  {
    path: 'encounter-simulator',
    loadChildren: () => import('./encounter-simulator.routes').then((m) => m.simRoutes),
    title: 'Encounter Simulator · Adventurer’s Ledger',
    data: { name: 'Encounter Simulator', icon: 'shield', oneView: true } satisfies NavData,
  },
  // The address the page had before it got its sub-pages.
  { path: 'party', redirectTo: 'encounter-simulator/party', pathMatch: 'full' },
];
