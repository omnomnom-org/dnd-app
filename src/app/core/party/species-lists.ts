import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ClassLevelLists } from './class-level-lists';
import { Species, SpeciesList, readSpeciesList } from './party-species';

export const SPECIES_URL = '/api/party/species';

/** The simulator's lists of species. */
@Injectable({ providedIn: 'root' })
export class SpeciesLists extends ClassLevelLists<SpeciesList> {
  protected readonly url = SPECIES_URL;
  protected read = readSpeciesList;

  // What the simulator says for this is about fights.
  protected override problem(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 429) {
      return 'The list could not be read just now. Try again in a minute.';
    }
    return super.problem(error);
  }

  /** A species of any list that has been loaded: its name stands at every class and level. */
  readonly species = (slug: string): Species | undefined => {
    for (const list of this.loaded()) {
      const species = list.species.find((entry) => entry.slug === slug);
      if (species) return species;
    }
    return undefined;
  };
}
