import { Injectable } from '@angular/core';
import { ClassLevelLists } from './class-level-lists';
import { Spell, SpellList, readSpellList } from './party-spells';

export const SPELLS_URL = '/api/party/spells';

/** The simulator's spell lists. */
@Injectable({ providedIn: 'root' })
export class SpellLists extends ClassLevelLists<SpellList> {
  protected readonly url = SPELLS_URL;
  protected read = readSpellList;

  /** A spell of any list that has been loaded. */
  readonly spell = (slug: string): Spell | undefined => {
    for (const list of this.loaded()) {
      const spell = list.spells.find((s) => s.slug === slug);
      if (spell) return spell;
    }
    return undefined;
  };
}
