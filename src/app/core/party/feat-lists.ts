import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ClassLevelLists } from './class-level-lists';
import { Background, Feat, FeatList, readFeatList } from './party-feats';

export const FEATS_URL = '/api/party/feats';

/** The simulator's lists of feats and backgrounds. */
@Injectable({ providedIn: 'root' })
export class FeatLists extends ClassLevelLists<FeatList> {
  protected readonly url = FEATS_URL;
  protected read = readFeatList;

  // What the simulator says for this is about fights.
  protected override problem(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 429) {
      return 'The list could not be read just now. Try again in a minute.';
    }
    return super.problem(error);
  }

  /** A feat of any list that has been loaded: its name and grade stand at every level. */
  readonly feat = (slug: string): Feat | undefined => {
    for (const list of this.loaded()) {
      const feat = list.feats.find((f) => f.slug === slug);
      if (feat) return feat;
    }
    return undefined;
  };

  /** A background of any list that has been loaded. */
  readonly background = (slug: string): Background | undefined => {
    for (const list of this.loaded()) {
      const background = list.backgrounds.find((b) => b.slug === slug);
      if (background) return background;
    }
    return undefined;
  };
}
