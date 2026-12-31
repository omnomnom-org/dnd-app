import { Injectable, Injector, inject, untracked } from '@angular/core';
import { HttpResourceRef, httpResource } from '@angular/common/http';

// Rows of the dnd-db-rest read views (SpellListView, MonsterListView,
// EquipmentListView). Names that live in other tables (school, creature type,
// sizes, classes) arrive already joined.
export interface SpellListRow {
  spellID: number;
  spellName: string;
  spellLevel: number;
  schoolName: string;
  spellCastingTime: string;
  spellIsRitual: number;
  spellRange: string;
  spellConcentration: number;
  spellDuration: string;
  /** Comma-separated class names, e.g. 'Sorcerer, Wizard'. Null when no class lists the spell. */
  spellClasses: string | null;
  active: number;
}

export interface MonsterListRow {
  monsterID: number;
  monsterName: string;
  /** The simulator's name for the monster. */
  monsterSlug: string;
  creatureTypeName: string;
  crLabel: string;
  crValue: number;
  xp: number;
  monsterAc: number;
  monsterHpAvg: number;
  /** 'Medium' or 'Medium or Small' for monsters that come in several sizes. */
  monsterSizes: string | null;
  active: number;
}

export type EquipmentKind =
  | 'weapon'
  | 'armor'
  | 'tool'
  | 'gear'
  | 'ammunition'
  | 'focus'
  | 'pack'
  | 'container'
  | 'mount'
  | 'tack'
  | 'vehicle';

export interface EquipmentListRow {
  equipmentID: number;
  equipmentName: string;
  equipmentKind: EquipmentKind;
  /** Price in copper pieces; null when the SRD lists none. */
  costCp: number | null;
  weightLb: number | null;
  weaponCategory: string | null;
  weaponRange: string | null;
  damageDiceCount: number | null;
  damageDiceSides: number | null;
  damageTypeName: string | null;
  masteryName: string | null;
  armorCategory: string | null;
  armorBaseAc: number | null;
  armorDexCap: number | null;
  active: number;
}

// Full rows of the base tables, fetched one at a time when a row is expanded.
export interface SpellDetail {
  spellID: number;
  spellVerbal: number;
  spellSomatic: number;
  spellMaterial: string | null;
  spellDescription: string;
  spellHigherLevel: string | null;
}

export interface MonsterDetail {
  monsterID: number;
  monsterGroup: string | null;
  monsterTypeTags: string | null;
  monsterAlignment: string;
  monsterAcNote: string | null;
  monsterHpDiceCount: number | null;
  monsterHpDiceSides: number | null;
  monsterHpBonus: number | null;
  monsterStr: number;
  monsterDex: number;
  monsterCon: number;
  monsterInt: number;
  monsterWis: number;
  monsterCha: number;
  monsterPassivePerception: number;
  monsterLanguages: string | null;
  monsterDescription: string | null;
}

export interface EquipmentDetail {
  equipmentID: number;
  equipmentDescription: string | null;
}

interface RestResponse<T> {
  success: boolean;
  results: T[];
}

function parseRows<T extends { active: number }>(raw: unknown): T[] {
  // Belt and braces, as for items: the Pages Function already forces active=1.
  return ((raw as RestResponse<T>).results ?? []).filter((row) => row.active !== 0);
}

function parseFirst<T>(raw: unknown): T | undefined {
  return (raw as RestResponse<T>).results?.[0];
}

@Injectable({ providedIn: 'root' })
export class GameDataService {
  private readonly injector = inject(Injector);
  private readonly lists = new Map<string, HttpResourceRef<unknown>>();

  // App-wide lists, each asked for when somebody first reads it and then shared by every
  // consumer. Filtering, sorting and paging happen client-side.
  get spells() {
    return this.list<SpellListRow>('/api/spells');
  }

  get monsters() {
    return this.list<MonsterListRow>('/api/monsters');
  }

  get equipment() {
    return this.list<EquipmentListRow>('/api/equipment');
  }

  private list<T extends { active: number }>(url: string): HttpResourceRef<T[]> {
    let list = this.lists.get(url) as HttpResourceRef<T[]> | undefined;
    if (!list) {
      // The first reader may be a `computed` or a template, where Angular lets no resource
      // be made: so it is made outside of them, to live as long as the service does.
      list = untracked(() =>
        httpResource<T[]>(() => url, {
          parse: (raw) => parseRows<T>(raw),
          defaultValue: [],
          injector: this.injector,
        }),
      );
      this.lists.set(url, list);
    }
    return list;
  }

  // Detail resources are created by the expanded row's component (they need an
  // injection context) and are keyed by id; no request is made without one.
  spellDetail(id: () => number | null) {
    return httpResource<SpellDetail | undefined>(
      () => (id() === null ? undefined : `/api/spells/${id()}`),
      { parse: (raw) => parseFirst<SpellDetail>(raw) },
    );
  }

  monsterDetail(id: () => number | null) {
    return httpResource<MonsterDetail | undefined>(
      () => (id() === null ? undefined : `/api/monsters/${id()}`),
      { parse: (raw) => parseFirst<MonsterDetail>(raw) },
    );
  }

  equipmentDetail(id: () => number | null) {
    return httpResource<EquipmentDetail | undefined>(
      () => (id() === null ? undefined : `/api/equipment/${id()}`),
      { parse: (raw) => parseFirst<EquipmentDetail>(raw) },
    );
  }
}
