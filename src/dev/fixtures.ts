/**
 * The sample answers that the mock interceptors serve for items and game data.
 * Only environment.ts says where they are, so a production build carries none.
 */
export interface Fixtures {
  items: () => Promise<typeof import('./items.fixture')>;
  gameData: () => Promise<typeof import('./game-data.fixture')>;
}
