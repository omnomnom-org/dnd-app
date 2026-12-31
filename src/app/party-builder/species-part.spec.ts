import { describe, expect, it } from 'vitest';
import { featList, speciesList } from '../../dev/party.fixture';
import { readFeatList } from '../core/party/party-feats';
import { readSpeciesList } from '../core/party/party-species';
import { Hero } from '../core/party/party.model';
import { Know, PARTS, partAt } from './hero-parts';
import { featsPart } from './feats-part';
import { NO_SPECIES, speciesPart } from './species-part';

const list = readSpeciesList(speciesList('fighter', 5))!;
const feats = readFeatList(featList('fighter', 5))!;
const know: Know = {
  listOf: () => null,
  spell: () => undefined,
  items: { listOf: () => null, item: () => undefined },
  species: {
    listOf: () => list,
    species: (slug) => list.species.find((entry) => entry.slug === slug),
  },
  feats: {
    listOf: () => feats,
    feat: (slug) => feats.feats.find((f) => f.slug === slug),
    background: (slug) => feats.backgrounds.find((b) => b.slug === slug),
  },
};
const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 5 };
const woodElf: Hero = {
  ...fighter,
  species: { species: 'elf', option: 'elven-lineage-wood-elf' },
};
const human: Hero = {
  ...fighter,
  species: { species: 'human' },
  feats: [
    { feat: 'tough', from: 'other' },
    { feat: 'alert', from: 'species' },
  ],
};
const issues = (hero: Hero) => speciesPart.issues(hero, know);
const said = (before: Hero, after: Hero) => speciesPart.said(before, after, know);

describe('the row "Species"', () => {
  it('says that they play without one until one is chosen', () => {
    const line = speciesPart.line(fighter, know);
    expect(line).toEqual({ text: `Not chosen. ${NO_SPECIES}`, yours: false, act: 'Choose' });
    expect(issues(fighter)).toEqual([]);
  });

  it('names the species with what was chosen with it', () => {
    expect(speciesPart.line(woodElf, know)).toEqual({
      text: 'Elf, Wood Elf',
      yours: true,
      short: 'Elf',
    });
    expect(speciesPart.line(human, know).text).toBe('Human, Alert');
  });

  it('holds the fight back while the choice of a species is open', () => {
    expect(issues({ ...fighter, species: { species: 'elf' } })).toEqual([
      { text: 'Choose a lineage.', blocks: true, field: 'option-1' },
    ]);
    expect(issues(woodElf)).toEqual([]);
  });

  it('holds it back for a species that the simulator does not know', () => {
    expect(issues({ ...fighter, species: { species: 'warforged' } })).toEqual([
      { text: 'Warforged is not a species the simulator knows.', blocks: true, field: 'species-1' },
    ]);
  });

  it('says of a human without a feat that they have one more, and lets them play', () => {
    expect(issues({ ...fighter, species: { species: 'human' } })).toEqual([
      { text: 'They have one more feat to choose.', blocks: false, field: 'human-1' },
    ]);
    expect(issues(human)).toEqual([]);
  });

  it('holds back a feat of a human that they have from their background', () => {
    const twice: Hero = {
      ...human,
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
    };
    const [issue] = issues(twice);
    expect(issue.blocks).toBe(true);
    expect(issue.field).toBe('human-1');
    expect(issue.text).toContain('Alert');
  });

  it('claims the paths of the feat of a human among the feats, and no other', () => {
    // In the request the feats from elsewhere come first here.
    expect(partAt(PARTS, human, 'feats[1].feat').id).toBe('species');
    expect(partAt(PARTS, human, 'feats[0].feat').id).toBe('feats');
    expect(partAt(PARTS, human, 'species.option').id).toBe('species');
    expect(speciesPart.control!(human, 'feats[1].feat')).toBe('human-1');
    expect(speciesPart.control!(human, 'species.option')).toBe('option-1');
    expect(speciesPart.control!(human, 'species.species')).toBe('species-1');
  });

  it('goes back to no species, and takes the human’s feat with it alone', () => {
    expect(speciesPart.back!.apply(human)).toEqual({
      species: undefined,
      feats: [{ feat: 'tough', from: 'other' }],
    });
  });

  it('says each change, and what it takes off', () => {
    const dwarf: Hero = { ...human, species: { species: 'dwarf' }, feats: undefined };
    expect(said(human, dwarf)).toBe('Dwarf is chosen, and Alert is taken off.');
    expect(said(woodElf, { ...fighter, species: { species: 'orc' } })).toBe(
      'Orc is chosen, and Wood Elf is taken off.',
    );
    expect(said(woodElf, fighter)).toBe('No species, and Wood Elf is taken off.');
    expect(said({ ...fighter, species: { species: 'elf' } }, woodElf)).toBe('Wood Elf is chosen.');
    const bare: Hero = { ...fighter, species: { species: 'human' } };
    expect(said(bare, human)).toBe('Alert is chosen.');
    expect(said(human, bare)).toBe('Alert is taken off.');
  });

  const highElf = (cantrip?: string): Hero => ({
    ...fighter,
    species: { species: 'elf', option: 'elven-lineage-high-elf', ...(cantrip && { cantrip }) },
  });

  it('names the cantrip of a high elf, and says each change of it', () => {
    expect(speciesPart.line(highElf(), know).text).toBe('Elf, High Elf');
    expect(speciesPart.line(highElf('fire-bolt'), know).text).toBe('Elf, High Elf, Fire Bolt');
    expect(said(highElf(), highElf('fire-bolt'))).toBe('Fire Bolt is chosen.');
    expect(said(highElf('fire-bolt'), highElf())).toBe('Prestidigitation is chosen.');
    expect(said(highElf('fire-bolt'), woodElf)).toBe(
      'Wood Elf is chosen, and Fire Bolt is taken off.',
    );
    expect(said(highElf('fire-bolt'), { ...fighter, species: { species: 'orc' } })).toBe(
      'Orc is chosen, and High Elf and Fire Bolt are taken off.',
    );
    expect(said(highElf('fire-bolt'), fighter)).toBe(
      'No species, and High Elf and Fire Bolt are taken off.',
    );
  });

  it('leads a refused cantrip to its field', () => {
    const hero = highElf('fire-bolt');
    expect(partAt(PARTS, hero, 'species.cantrip').id).toBe('species');
    expect(speciesPart.control!(hero, 'species.cantrip')).toBe('cantrip-1');
  });

  it('says of a kept cantrip that nobody offers that it is not used', () => {
    const hero = highElf('eldritch-blast');
    expect(speciesPart.line(hero, know).text).toBe('Elf, High Elf');
    expect(issues(hero)).toEqual([
      {
        text: 'Eldritch Blast is no cantrip they can choose, so it is not used.',
        blocks: false,
        field: 'species-1',
      },
    ]);
  });

  it('holds back a feat of a human that the simulator does not know', () => {
    const hero: Hero = { ...human, feats: [{ feat: 'no-such-feat', from: 'species' }] };
    expect(issues(hero)).toEqual([
      { text: 'No Such Feat is not a feat the simulator knows.', blocks: true, field: 'human-1' },
    ]);
  });

  it('takes the faults of the feat of a human, and leaves those of the other feats', () => {
    const twice: Hero = {
      ...human,
      background: { slug: 'criminal', raise: ['dex', 'dex', 'con'] },
      feats: [
        { feat: 'grappler', from: 'other' },
        { feat: 'grappler', from: 'other' },
        { feat: 'alert', from: 'species' },
      ],
    };
    const fields = (part: typeof speciesPart) =>
      part.issues(twice, know).map((issue) => issue.field);
    expect(fields(speciesPart)).toEqual(['human-1']);
    expect(fields(featsPart)).not.toContain('human-1');
    expect(fields(featsPart).length).toBeGreaterThan(0);
    // Nor is a feat of theirs that nobody knows said a second time, among the others.
    const odd: Hero = { ...human, feats: [{ feat: 'no-such-feat', from: 'species' }] };
    expect(featsPart.issues(odd, know).map((issue) => issue.field)).not.toContain('human-1');
  });

  it('says of what is kept and never offered that it is not used, and holds nothing back', () => {
    const dwarf: Hero = {
      ...fighter,
      species: { species: 'dwarf', option: 'elven-lineage-drow' },
    };
    expect(speciesPart.line(dwarf, know).text).toBe('Dwarf');
    expect(issues(dwarf)).toEqual([
      {
        text: 'Elven Lineage Drow is no choice of the species Dwarf, so it is not used.',
        blocks: false,
        field: 'species-1',
      },
    ]);
    const grappling: Hero = { ...human, feats: [{ feat: 'grappler', from: 'species' }] };
    expect(speciesPart.line(grappling, know).text).toBe('Human');
    expect(issues(grappling).map((issue) => [issue.text, issue.blocks])).toEqual([
      ['Grappler is no Origin feat, so it is not used.', false],
      ['They have one more feat to choose.', false],
    ]);
    expect(featsPart.line(grappling, know).text).toBe('By the rules');
    // It can still be taken off, and is named as it goes.
    expect(said(grappling, { ...grappling, feats: undefined })).toBe('Grappler is taken off.');
  });
});
