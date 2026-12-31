import { describe, expect, it } from 'vitest';
import extraMonsters from '../../../../scripts/srd/extra-monsters.json';
import { mergeMonsters } from '../../../../scripts/srd/merge-monsters.mjs';

describe('mergeMonsters', () => {
  const source = [{ index: 'giant-octopus' }, { index: 'owl' }];
  const extras = extraMonsters.map(({ index }) => ({ index }));

  it('puts the extra monsters after the source monsters', () => {
    expect(mergeMonsters(source, extras).map((m) => m.index)).toEqual([
      'giant-octopus',
      'owl',
      'octopus',
    ]);
  });

  it('stops when the source has one of the extras, so it can be removed', () => {
    expect(() => mergeMonsters([...source, { index: 'octopus' }], extras)).toThrow(
      'The source now has octopus; remove it from extra-monsters.json',
    );
  });
});
