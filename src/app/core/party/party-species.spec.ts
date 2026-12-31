import { describe, expect, it } from 'vitest';
import { featList, speciesList } from '../../../dev/party.fixture';
import {
  asPlayed,
  cantripsOf,
  inFight,
  optionAskIn,
  optionMissing,
  readSpeciesList,
  sortedTraits,
  speciesFeat,
  strayCantrip,
  withoutSpeciesFeat,
} from './party-species';
import { readFeatList } from './party-feats';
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

  it('counts for a fight what is played from the level they have, what the choices give too', () => {
    const trait = (name: string, grade = 'full', fromLevel?: number) => ({
      name,
      grade,
      text: '',
      ...(fromLevel && { fromLevel }),
    });
    const made = {
      slug: 'x',
      name: 'X',
      speedFt: 30,
      optionName: 'Gift',
      traits: [trait('Now'), trait('Later', 'partial', 5), trait('Never', 'not-played')],
      options: [
        { slug: 'y', name: 'Y', traits: [trait('Gift: Y'), trait('Ward')] },
        { slug: 'z', name: 'Z', traits: [trait('Gift: Z'), trait('Ward'), trait('Sting')] },
        { slug: 'w', name: 'W', traits: [trait('Gift: W', 'not-played')] },
      ],
    };
    expect(inFight(made, 4)).toEqual(['Now', 'Gift', 'Ward', 'Sting']);
    expect(inFight(made, 5)).toEqual(['Now', 'Later', 'Gift', 'Ward', 'Sting']);
    // Once one is chosen, only that one.
    expect(inFight(made, 4, 'y')).toEqual(['Now', 'Gift', 'Ward']);
    expect(inFight(made, 4, 'w')).toEqual(['Now']);
  });

  it('reads the speed of a choice where the list gives one', () => {
    const [elf] = readSpeciesList({
      species: [
        { slug: 'elf', speedFt: 30, options: [{ slug: 'wood', speedFt: 35 }, { slug: 'drow' }] },
      ],
    })!.species;
    expect(elf.options.map((option) => option.speedFt)).toEqual([35, undefined]);
    const speeds = species('elf').options.map((option) => option.speedFt);
    expect(speeds).toEqual([undefined, undefined, 35]);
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

describe('what a kept party holds and the choice never offers', () => {
  const species = readSpeciesList(speciesList('fighter', 5));
  const feats = readFeatList(featList('fighter', 5));
  const dwarf = {
    ...human,
    species: { species: 'dwarf', option: 'dragonborn-red' },
    feats: undefined,
  };
  const grappler: FeatPick = { feat: 'grappler', from: 'species' };

  it('counts as not chosen, once the lists tell of it', () => {
    expect(asPlayed(dwarf, species, feats).species).toEqual({ species: 'dwarf' });
    expect(asPlayed({ ...human, feats: [grappler, tough] }, species, feats).feats).toEqual([tough]);
    expect(asPlayed({ ...human, feats: [grappler] }, species, feats).feats).toBeUndefined();
    expect(asPlayed(dwarf, null, null)).toBe(dwarf);
    expect(asPlayed({ ...human, feats: [grappler] }, null, null).feats).toEqual([grappler]);
  });

  it('leaves everything else as it is', () => {
    const elf = { ...human, species: { species: 'elf', option: 'nothing' } };
    const unknown = { ...human, feats: [{ feat: 'no-such', from: 'species' as const }] };
    for (const hero of [human, elf, unknown]) expect(asPlayed(hero, species, feats)).toBe(hero);
  });
});

describe('the cantrip of a high elf', () => {
  const highElf = (cantrip?: string, option = 'elven-lineage-high-elf'): Hero => ({
    ...human,
    species: { species: 'elf', option, ...(cantrip && { cantrip }) },
    feats: undefined,
  });
  const offered = (hero: Hero) => cantripsOf(hero.species!, list).map((entry) => entry.slug);
  /** The list of an older simulator, which names no cantrip. */
  const older = readSpeciesList({
    ...speciesList('fighter', 5),
    species: speciesList('fighter', 5).species.map((one) => ({
      ...one,
      options: one.options.map((option) => ({ ...option, cantrips: undefined })),
    })),
  })!;

  it('is one of those the list offers with that lineage, and no other choice has any', () => {
    expect(offered(highElf())).toHaveLength(15);
    expect(offered(highElf())).toContain('prestidigitation');
    expect(offered(highElf(undefined, 'elven-lineage-drow'))).toEqual([]);
    expect(cantripsOf(highElf().species!, null)).toEqual([]);
    expect(cantripsOf(highElf().species!, older)).toEqual([]);
  });

  it('counts where it is offered, and is left out anywhere else', () => {
    const bolt = highElf('fire-bolt');
    expect(asPlayed(bolt, list, null)).toBe(bolt);
    expect(asPlayed(bolt, null, null)).toBe(bolt);
    expect(strayCantrip(bolt, list)).toBeUndefined();
    expect(strayCantrip(highElf(), list)).toBeUndefined();

    for (const [hero, from] of [
      [highElf('eldritch-blast'), list],
      [highElf('fire-bolt', 'elven-lineage-drow'), list],
      [bolt, older],
    ] as const) {
      expect(strayCantrip(hero, from)).toBe(hero.species!.cantrip);
      const { species, option } = hero.species!;
      expect(asPlayed(hero, from, null).species).toEqual({ species, option });
    }
  });

  it('goes with the choice that a species without one was kept with', () => {
    const dwarf = { species: 'dwarf', option: 'elven-lineage-high-elf', cantrip: 'fire-bolt' };
    expect(asPlayed({ ...highElf(), species: dwarf }, list, null).species).toEqual({
      species: 'dwarf',
    });
  });
});

describe('the simulator\u2019s word for a missing choice', () => {
  it('becomes the page\u2019s own, and no other sentence does', () => {
    expect(optionAskIn('an elf has a lineage: name drow, high-elf or wood-elf')).toBe(
      'Choose a lineage',
    );
    expect(optionAskIn('a dragonborn has an ancestry: name black or blue')).toBe(
      'Choose an ancestry',
    );
    expect(optionAskIn('a goliath has a giant ancestry: name fires-burn')).toBe(
      'Choose an ancestry',
    );
    expect(optionAskIn('a dwarf has nothing to choose: leave option out')).toBeNull();
  });
});
