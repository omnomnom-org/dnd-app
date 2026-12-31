import { describe, expect, it } from 'vitest';
import { speciesList } from '../../../dev/party.fixture';
import {
  inFight,
  optionMissing,
  readSpeciesList,
  sortedTraits,
  speciesFeat,
  withoutSpeciesFeat,
} from './party-species';
import { FeatPick, Hero } from './party.model';

const list = readSpeciesList(speciesList('fighter', 5))!;
const species = (slug: string) => list.species.find((entry) => entry.slug === slug)!;
const alert: FeatPick = { feat: 'alert', from: 'species' };
const tough: FeatPick = { feat: 'tough', from: 'other' };
const human: Hero = {
  id: 1,
  name: 'Ash',
  classSlug: 'fighter',
  role: 'tank',
  level: 5,
  species: { species: 'human' },
  feats: [tough, alert],
};

describe('the list of species', () => {
  it('reads the nine of them with their choices', () => {
    expect(list.species).toHaveLength(9);
    expect(species('elf').optionName).toBe('Elven Lineage');
    expect(species('elf').options.map((option) => option.name)).toEqual([
      'Drow',
      'High Elf',
      'Wood Elf',
    ]);
    expect(species('goliath').speedFt).toBe(35);
  });

  it('is none for a body that is not one', () => {
    expect(readSpeciesList(null)).toBeNull();
    expect(readSpeciesList({ species: 'elf' })).toBeNull();
  });

  it('sets the traits without effect apart, and the played ones first', () => {
    const trait = (name: string, grade: string) => ({ name, grade, text: '' });
    const traits = [
      trait('a', 'no-effect'),
      trait('b', 'not-played'),
      trait('c', 'partial'),
      trait('d', 'full'),
    ];
    const { shown, idle } = sortedTraits(traits as never);
    expect(shown.map((t) => t.name)).toEqual(['d', 'c', 'b']);
    expect(idle.map((t) => t.name)).toEqual(['a']);
  });

  it('counts for a fight what is played from the level they have', () => {
    const made = {
      slug: 'x',
      name: 'X',
      speedFt: 30,
      optionName: 'Gift',
      traits: [
        { name: 'Now', grade: 'full' as const, text: '' },
        { name: 'Later', grade: 'partial' as const, text: '', fromLevel: 5 },
        { name: 'Never', grade: 'not-played' as const, text: '' },
      ],
      options: [
        { slug: 'y', name: 'Y', traits: [{ name: 'T', grade: 'full' as const, text: '' }] },
      ],
    };
    expect(inFight(made, 4)).toEqual(['Now', 'Gift']);
    expect(inFight(made, 5)).toEqual(['Now', 'Later', 'Gift']);
  });

  it('knows an option that is missing or of another species', () => {
    expect(optionMissing(species('elf'), undefined)).toBe(true);
    expect(optionMissing(species('elf'), 'giant-ancestry-fires-burn')).toBe(true);
    expect(optionMissing(species('elf'), 'elven-lineage-wood-elf')).toBe(false);
    expect(optionMissing(species('dwarf'), undefined)).toBe(false);
  });
});

describe('the feat of a human', () => {
  it('counts for a human alone', () => {
    expect(speciesFeat(human)).toBe(alert);
    expect(speciesFeat({ ...human, species: { species: 'dwarf' } })).toBeUndefined();
    expect(speciesFeat({ ...human, species: undefined })).toBeUndefined();
  });

  it('is taken off without the others', () => {
    expect(withoutSpeciesFeat(human.feats)).toEqual([tough]);
    expect(withoutSpeciesFeat([alert])).toBeUndefined();
  });
});
