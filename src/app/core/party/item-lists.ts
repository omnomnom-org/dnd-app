import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ClassLevelLists } from './class-level-lists';
import { Found, ItemList, findItem, readItemList } from './party-items';

export const ITEMS_URL = '/api/party/items';

/** The simulator's lists of magic items. */
@Injectable({ providedIn: 'root' })
export class ItemLists extends ClassLevelLists<ItemList> {
  protected readonly url = ITEMS_URL;
  protected read = readItemList;

  // What the simulator says for this is about fights.
  protected override problem(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 429) {
      return 'The list could not be read just now. Try again in a minute.';
    }
    return super.problem(error);
  }

  /** An item of any list that has been loaded: its name stands at every class and level. */
  readonly item = (slug: string): Found | undefined => {
    for (const list of this.loaded()) {
      const found = findItem(list, slug);
      if (found) return found;
    }
    return undefined;
  };
}
