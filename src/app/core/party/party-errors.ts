// Where an error belongs and how it reads. `field` is a path of the request,
// as the simulator writes it.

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

// The simulator's own message for a name is a pattern, which helps nobody.
export function memberErrorText({ field, message }: FieldError, name: string): string {
  return /^party\[\d+\]\.name$/.test(field)
    ? `“${name}” cannot be used as a name. Start it with a letter or number, and use only letters, numbers, spaces, full stops, commas, apostrophes and hyphens.`
    : `${name}: ${message}`;
}
