import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { delay, from, map } from 'rxjs';
import { environment, partyPage } from '../../../environments/environment';
import { SimulateRequest } from './party.model';

// Dev-only: made-up answers for /api/party/* so the Encounter Simulator works without
// the simulator. The fixture comes through the `partyPage` switch, so a build
// with the page off does not carry it.
const ROUTE = /^\/api\/party\/(simulate|monsters|spells|feats|items|species|weapons|armors)$/;

export const mockPartyInterceptor: HttpInterceptorFn = (req, next) => {
  const fixture = environment.useMockApi ? partyPage?.fixture : null;
  const match = fixture ? ROUTE.exec(req.url) : null;
  if (!fixture || !match || req.method !== (match[1] === 'simulate' ? 'POST' : 'GET')) {
    return next(req);
  }
  return from(fixture()).pipe(
    map((mod) => {
      let body: unknown = { items: [], nextCursor: null };
      if (match[1] === 'simulate') body = mod.simulate(req.body as SimulateRequest);
      if (match[1] === 'monsters') body = mod.searchMonsters(req.params.get('q') ?? '');
      if (match[1] === 'spells') {
        body = mod.spellList(req.params.get('class') ?? '', Number(req.params.get('level')));
      }
      if (match[1] === 'feats') {
        body = mod.featList(req.params.get('class') ?? '', Number(req.params.get('level')));
      }
      if (match[1] === 'items') {
        body = mod.itemList(req.params.get('class') ?? '', Number(req.params.get('level')));
      }
      if (match[1] === 'species') {
        body = mod.speciesList(req.params.get('class') ?? '', Number(req.params.get('level')));
      }
      return new HttpResponse({ status: 200, body });
    }),
    delay(400),
  );
};
