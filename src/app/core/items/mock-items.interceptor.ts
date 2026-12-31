import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { delay, from, map } from 'rxjs';
import { environment, fixtures } from '../../../environments/environment';

// Dev-only: serves the local sample catalog for GET /api/items so the app is
// fully usable without the Cloudflare Worker. The fixture comes through
// `fixtures` in src/environments/, which is null in production, so that build
// does not carry it.
export const mockItemsInterceptor: HttpInterceptorFn = (req, next) => {
  const fixture = environment.useMockApi ? fixtures?.items : null;
  if (fixture && req.method === 'GET' && req.url === '/api/items') {
    return from(fixture()).pipe(
      map((mod) => new HttpResponse({ status: 200, body: { success: true, results: mod.items } })),
      delay(400),
    );
  }
  return next(req);
};
