// Where an error belongs and how it reads. `field` is a path of the request,
// as the simulator writes it.

import { SpellListKey, SpellPicks } from './party.model';

export interface FieldError {
  field: string;
  message: string;
}

/** The simulator ends a reason without a full stop, the page with one: it is the same reason. */
export function sameReason(a: string, b: string): boolean {
  return a.replace(/\.$/, '') === b.replace(/\.$/, '');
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
  const match =
    /\.spells\[0\]\.(cantrips|prepared|magicalDiscoveries|mysticArcanum)\[(\d+)\]$/.exec(field);
  return match ? (picks?.[match[1] as SpellListKey]?.[Number(match[2])] ?? null) : null;
}

/** The path inside the character that an error names: `name` for `party[2].name`. */
export function memberPath(field: string): string {
  return field.replace(/^party\[\d+\]\.?(genome\.)?/, '');
}

// The simulator's own message for a name is a pattern, which helps nobody.
const refusedName = (name: string) =>
  `“${name}” cannot be used as a name. Start it with a letter or number, and use only letters, numbers, spaces, full stops, commas, apostrophes and hyphens.`;

/**
 * What stands at the field itself, where nobody has to be named. `part` is the name of
 * the spell or ability the field points at, added where the message does not say it.
 */
export function fieldErrorText(
  { field, message }: FieldError,
  name: string,
  part: string | null = null,
): string {
  if (memberPath(field) === 'name') return refusedName(name);
  return part && !message.includes(part) ? `${part}: ${message}` : message;
}

/** The same in a list of the whole party: who, and in which part, comes first. */
export function memberErrorText(
  error: FieldError,
  name: string,
  part: string | null = null,
  title: string | null = null,
): string {
  const who = title ? `${name || 'No name'}, ${title}` : name;
  const text = fieldErrorText(error, name, part);
  if (memberPath(error.field) === 'name') return title ? `${who}: ${text}` : text;
  return text === error.message ? `${who}: ${text}` : `${who}, ${text}`;
}
