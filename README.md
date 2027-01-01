# Adventurer’s Ledger

A companion web app for D&D players and dungeon masters — a searchable magic item
Market, a Loot Generator that rolls DMG treasure haul, and a fair Loot Splitter.
Built with **Angular 22** (zoneless, standalone,
signal-first) and deployed to **Cloudflare Pages** with a Pages Function proxying the
item catalog from a backing Worker.

## Tech at a glance

- **Angular 22**, zoneless change detection, all components `OnPush` + signals.
- **Reactive data** via `httpResource` (a single shared catalog resource).
- **URL-synced state** on the Market (search, filters, sort, paging) through
  `withComponentInputBinding()` — links are shareable and the back button works.
- **Fantasy design system** in `src/styles.scss` (parchment/grimoire themes via
  `light-dark()` tokens), self-hosted fonts (Cinzel / Inter / EB Garamond), and
  `@angular/cdk` for the accessible mobile drawer.
- **Vitest** + jsdom for unit tests.

## Development server

```bash
npm start
```

Open `http://localhost:4200/`. In development the `/api/items` request is served by a
local mock interceptor (`src/app/core/items/mock-items.interceptor.ts`) using the
sample catalog in `src/dev/items.fixture.ts`, so the app is fully browsable without the
Cloudflare backend. Only `src/environments/environment.ts` imports the sample data in
`src/dev/` (tests aside, other files use only its types), and a production build uses
`environment.prod.ts` instead, so no sample data ships. A lint rule keeps it that way, and
`npm run build` fails if anything from `src/dev/` is in the production build
(`scripts/check-no-sample-data.mjs`).

The Encounter Simulator (`/encounter-simulator`, with the sub-pages `party`, `encounter` and
`results`; `/party` leads there too) sits behind the `partyPage` switch in `src/environments/`,
which is on in development and in production. In development `src/dev/party.fixture.ts`
answers for the simulator with made-up numbers; a production build carries no fixture and
asks the simulator (see below).

**The party stays in the browser.** The characters, the level and the chosen fight are kept in
`localStorage` under `party-builder` and come back on the next visit; results, undo and what
was open do not. "Start afresh" clears the party. The characters leave the browser only with a
fight, when Play is pressed.

**A part of a character** (a row of their card, with its own editor) is added like this:

1. An optional field in `Hero` (`core/party/party.model.ts`), read back by `readHero`
   (`core/party/party-draft.ts`), or it is gone after a reload.
2. An entry in `PARTS` (`party-builder/hero-parts.ts`) and its id in `PartId`: the line of the
   row, what stands in the way of a fight, what a change is called, and which of the
   simulator's errors belong to it (`paths`, `control`; `claims` for a path under another
   part's name, as the feat of a human). The order of `PARTS` is the order of the rows and of
   the editor's steps. What it needs to have heard from the simulator (spell
   lists, feats) stands in `Know`, which `injectKnow()` fills.
3. An editor component that takes `hero` (and `reported`, the simulator's errors about it) and
   gives `changed`, and one `@case` for it in `party-builder/hero-editor.html`.
4. What another class does to the field, in `withClass` (`core/party/party-roster.ts`).
5. If a fight is played with it: `member` (`core/party/party-request.ts`) sends it, and
   `played` (`core/party/party-draft.ts`) makes an older result say that it is older.
   `party-draft.spec.ts` does not type-check until the new field of `Hero` is named there.

**The standard characters** in `CLASSES` (`core/party/party.model.ts`) are the simulator's
too. `scripts/sync-standard-builds.sh` keeps its record of them in
`core/party/standard-builds.json`, `standard-builds.spec.ts` compares the two, and the
`Standard builds` workflow says when the record is old.

## Building

```bash
npm run build
```

Artifacts are written to `dist/dnd-app/browser` (the Cloudflare Pages output dir).

The footer shows a build number and the short git commit, for example
`2026-10-01_042 · b2f2eb0`. These come from a generated, gitignored file (`src/app/core/build-info/build-info.values.generated.ts`) that
`angular.json` swaps in through `fileReplacements`. `npm run build|start|watch|test|test:ci`
generate it first via their `pre*` hooks, but running `ng build` or `ng serve` directly on a
fresh clone fails because the file does not exist yet. Run `npm run generate:build-info` once
first (or use the npm scripts). Type-checking, linting and the tests do not need it.

### Build number

The build number is `<UTC date>_<run>`, where `<run>` is the run number of the GitHub
Actions **Build** workflow (`.github/workflows/build.yml`) that built the site, zero-padded to at
least three digits (`2026-10-01_042`; `2026-10-01_1042` past 999). `package.json`'s version stays
the semantic version but is not displayed. `scripts/generate-build-info.mjs` picks the run
number from `GITHUB_RUN_NUMBER`, which only exists inside GitHub Actions. A build anywhere else
(for example on your machine) gets the suffix `dev`, for example `2026-10-01_dev`.
`SOURCE_DATE_EPOCH` overrides the date for reproducible builds.

## Testing

```bash
npm test          # watch mode
npm run test:ci   # single run with coverage
```

## Deploying

Every push to `main` deploys to Cloudflare Pages from the **Build** workflow: once lint, type
checks, the build and the tests pass, the `deploy` job uploads that same build with
`wrangler pages deploy`, so the live footer shows that run's number. It needs the secret
`CF_API_TOKEN` in the `production` environment (a Cloudflare API token of this site's own, with
only the Cloudflare Pages Edit permission) and the organization's variable `CF_ACCOUNT_ID`.
Running the workflow manually on `main` redeploys the latest commit.
Re-running an older run fails instead of putting its older build back over a newer one, so roll
back from the Cloudflare Pages dashboard. Cloudflare's own Git builds are switched off for the
project, so nothing else deploys.

After each deployment the `play-party` job runs `scripts/play-party.sh` against that deployment's
own address: it searches a monster and plays one party over the Functions to the real simulator.
If that job is red, the site is deployed all the same, but the Encounter Simulator would not work.

`npm run pages:deploy` still deploys from your machine, but that build's footer shows `_dev`.

The `functions/api/items.ts` Pages Function proxies `GET /api/items` to the
`dnd-db-rest` Worker over a service binding, attaching the bearer token server-side so
the secret never reaches the browser.

### The Encounter Simulator's way to the simulator

Six Pages Functions (`functions/_lib/party-proxy.ts`) take the page's requests to the
`PartyPage` entrypoint of the `dnd-app-sim` Worker, over the service binding `SIM_PARTY` in
`wrangler.toml`. The simulator adds its own key and keeps the limits per visitor.

- `POST /api/party/simulate` plays a fight: JSON of at most 64 KB, from this site only, with
  no field but `party`, `enemies`, `challenge`, `runs` (1 to 300), `seed`, `story` and
  `storyFights` (one to three fights to tell round by round, each a `seed` and a `run`).
- `GET /api/party/monsters` searches the monster list (`q`, and `limit` up to 20), from this
  site only. Adding the first character asks it for one monster, which wakes the simulator.
- `GET /api/party/spells` reads the spell list of one class and level (`class` and `level`,
  nothing else), from this site only. The page asks it when somebody picks a character's spells.
- `GET /api/party/feats` reads the feats and backgrounds for one class and level, with the same
  rules. The page asks it when somebody picks a character's background and feats. It needs a
  simulator that answers `/content/feats`: put that live before this page.
- `GET /api/party/items` reads the magic items for one class and level, with the same rules. The
  page asks it when somebody picks a character's magic items. It needs a simulator that answers
  `/content/items`: put that live before this page.
- `GET /api/party/species` reads the species for one class and level, with the same rules. The
  page asks it when somebody picks a character's species, and on a card that has one. It needs a
  simulator that answers `/content/species`: put that live before this page.

Of the visitor only `X-Visitor-Key` goes on, a SHA-256 of the address (for IPv6, of its first
four groups): no cookie, address or user agent. The Functions log a label and a status,
nothing else. Without the binding they answer that the page is closed.

**To shut it off**, first set `PARTY_PAGE` in `dnd-app-sim` to anything but `on` (see its
README). A change in the Cloudflare dashboard acts at once, but only until the next deployment
of the simulator puts the file's value back, so change the file too. Do that first: every
earlier deployment of this site keeps its own `*.pages.dev` address, with its Functions and the
binding, whatever this repository says afterwards. Setting `partyPage` to `null` in
`src/environments/environment.prod.ts` then takes away the page only: the Functions stay
open.
