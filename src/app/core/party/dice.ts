// The dice of a rolled character: four d6 for each of six numbers, of which the
// highest three are added.

export interface Throw {
  kept: readonly number[];
  left: number;
  total: number;
}

/** One d6 from the browser's cryptographic source, every face as likely as every other. */
export function rollDie(): number {
  const byte = new Uint8Array(1);
  // 252 is the last multiple of 6 a byte can hold: above it 1 to 4 would come up more often.
  do crypto.getRandomValues(byte);
  while (byte[0] >= 252);
  return 1 + (byte[0] % 6);
}

/** Four dice for each of the six numbers. */
export const rollScores = (): number[][] =>
  Array.from({ length: 6 }, () => Array.from({ length: 4 }, rollDie));

export function highestThree(dice: readonly number[]): Throw {
  const sorted = [...dice].sort((a, b) => b - a);
  const kept = sorted.slice(0, 3);
  return { kept, left: sorted[3], total: kept.reduce((sum, die) => sum + die, 0) };
}
