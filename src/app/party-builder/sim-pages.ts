/** The three sub-pages of the Encounter Simulator, in the order one usually walks them. */
export const SIM_PAGES = [
  { id: 'party', name: 'Party Builder', short: 'Party', icon: 'shield' },
  { id: 'encounter', name: 'Encounter Builder', short: 'Encounter', icon: 'swords' },
  { id: 'results', name: 'Results', short: 'Results', icon: 'scroll' },
] as const;

export type SimPage = (typeof SIM_PAGES)[number]['id'];

export const simLink = (page: SimPage) => `/encounter-simulator/${page}`;

/** The sub-page that an address shows, or null for an address elsewhere. */
export function pageOf(url: string): SimPage | null {
  const path = url.split(/[?#]/)[0];
  return SIM_PAGES.find(({ id }) => path === simLink(id))?.id ?? null;
}
