import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { delay, from, map } from 'rxjs';
import { environment, fixtures } from '../../../environments/environment';

// Dev-only: serves local sample data for GET /api/{spells,monsters,equipment}
// and their /:id variants so the screens work without the Cloudflare Worker.
// The fixture comes through `fixtures` in src/environments/, which is null in
// production, so that build does not carry it.
const ROUTE = /^\/api\/(spells|monsters|equipment)(?:\/(\d+))?$/;

const ID_FIELD = {
  spells: 'spellID',
  monsters: 'monsterID',
  equipment: 'equipmentID',
} as const;

export const mockGameDataInterceptor: HttpInterceptorFn = (req, next) => {
  const fixture = environment.useMockApi ? fixtures?.gameData : null;
  const match = fixture && req.method === 'GET' ? ROUTE.exec(req.url) : null;
  if (!fixture || !match) {
    return next(req);
  }
  const kind = match[1] as keyof typeof ID_FIELD;
  const id = match[2] === undefined ? null : Number(match[2]);
  return from(fixture()).pipe(
    map((mod) => {
      const rows = mod[kind] as unknown as Record<string, unknown>[];
      const results = id === null ? rows : rows.filter((row) => row[ID_FIELD[kind]] === id);
      return new HttpResponse({ status: 200, body: { success: true, results } });
    }),
    delay(400),
  );
};
