// Where an error belongs and how it reads. `field` is a path of the request,
// as the simulator writes it.

import { SpellListKey, SpellPicks } from './party.model';

export interface FieldError {
  field: string;
  message: string;
}

/** Errors about the fight stand at the fight, all others above the party. */
export function aboutFight(field: string): boolean {
  return /^(enemies|challenge)\b/.test(field);
}

/** The place in the party that an error names: 2 for `party[2].name`. */
export function memberIndex(field: string): number | null {
  const match = /^party\[(\d+)\]/.exec(field);
  return match ? Number(match[1]) : null;
}

/** The picked spell that an error names, as `party[1].spells[0].prepared[2]` does. */
export function spellAt(field: string, picks: SpellPicks | undefined): string | null {
  const match = /\.spells\[0\]\.(cantrips|prepared|magicalDiscoveries)\[(\d+)\]$/.exec(field);
  return match ? (picks?.[match[1] as SpellListKey]?.[Number(match[2])] ?? null) : null;
}

// The simulator's own message for a name is a pattern, which helps nobody.
// `spell` is the name of the spell the field points at, added where the message
// does not say it.
export function memberErrorText(
  { field, message }: FieldError,
  name: string,
  spell: string | null = null,
): string {
  if (/^party\[\d+\]\.name$/.test(field)) {
    return `“${name}” cannot be used as a name. Start it with a letter or number, and use only letters, numbers, spaces, full stops, commas, apostrophes and hyphens.`;
  }
  return spell && !message.includes(spell)
    ? `${name}, ${spell}: ${message}`
    : `${name}: ${message}`;
}
