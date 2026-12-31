import { Route } from '@angular/router';
import { NavData } from '../app.routes';

// Not listed in app.routes.ts itself: the `partyPage` switch in src/environments/
// brings it in, so a build with the switch off has no trace of it.
export const partyRoute: Route = {
  path: 'party',
  loadComponent: () => import('./party-builder').then((m) => m.PartyBuilder),
  title: 'Party Builder · Adventurer’s Ledger',
  data: { name: 'Party Builder', icon: 'shield' } satisfies NavData,
};
