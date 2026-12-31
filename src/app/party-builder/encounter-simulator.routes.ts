import { Routes } from '@angular/router';
import { EncounterPage } from './encounter-page';
import { EncounterSimulator } from './encounter-simulator';
import { PartyEditing } from './party-editing';
import { PartyPage } from './party-page';
import { PartyPlay } from './party-play';
import { ResultsPage } from './results-page';

const title = (page: string) => `${page} · Encounter Simulator · Adventurer’s Ledger`;

export const simRoutes: Routes = [
  {
    path: '',
    component: EncounterSimulator,
    // The party, its undo, the fight and the result live in the injector of this route, which
    // Angular keeps while the site is open: they survive a visit to another page of the site.
    // `withAutoCleanupInjectors` would drop them; app.config.ts must not switch it on.
    providers: [PartyEditing, PartyPlay],
    children: [
      { path: 'party', component: PartyPage, title: title('Party Builder') },
      { path: 'encounter', component: EncounterPage, title: title('Encounter Builder') },
      { path: 'results', component: ResultsPage, title: title('Results') },
      { path: '', redirectTo: 'party', pathMatch: 'full' },
      { path: '**', redirectTo: 'party' },
    ],
  },
];
