import { describe, expect, it } from 'vitest';
import { featList } from '../../dev/party.fixture';
import { readFeatList } from '../core/party/party-feats';
import { FeatPick, Hero } from '../core/party/party.model';
import { barred, featFaults } from './feat-faults';

const fighter: Hero = { id: 1, name: 'Ash', classSlug: 'fighter', role: 'tank', level: 8 };
const listFor = (classSlug: string, level: number) => readFeatList(featList(classSlug, level))!;
const list = listFor('fighter', 8);
const criminal = { slug: 'criminal', raise: ['dex', 'dex', 'con'] } as NonNullable<
  Hero['background']
>;

const at = (level: number, feat: string, choices?: FeatPick['choices']): FeatPick => ({
  feat,
  from: 'class',
  level,
  ...(choices && { choices }),
});
const other = (feat: string, choices?: FeatPick['choices']): FeatPick => ({
  feat,
  from: 'other',
  ...(choices && { choices }),
});
const sheet = (str: string, dex: string): Hero['scores'] => ({
  way: 'sheet',
  sheet: [str, dex, '14', '10', '10', '10'],
});

describe('the picks that the simulator would refuse', () => {
  const faults = (hero: Partial<Hero>, from = list) => featFaults({ ...fighter, ...hero }, from);

  it('has nothing to say about a party by the rules, or one that fits', () => {
    expect(faults({})).toEqual([]);
    expect(
      faults({
        background: criminal,
        feats: [at(4, 'grappler'), at(6, 'skilled'), other('skilled'), other('savage-attacker')],
      }),
    ).toEqual([]);
  });

  it('says where a feat is taken twice, at the later of the two', () => {
    expect(faults({ background: criminal, feats: [other('alert')] })).toEqual([
      { field: 'other-1-0', text: 'Alert is taken twice: Criminal already gives it.' },
    ]);
    expect(faults({ feats: [other('defense'), at(4, 'defense')] })).toEqual([
      { field: 'other-1-0', text: 'Defense is taken twice: they have it at level 4.' },
    ]);
    expect(faults({ feats: [other('archery'), other('archery')] })).toEqual([
      { field: 'other-1-1', text: 'Archery is taken twice: they have it from elsewhere.' },
    ]);
  });

  it('says that a feat no longer fits the class or the level, at its row', () => {
    const wizard = faults(
      { classSlug: 'wizard', feats: [at(4, 'archery'), other('defense')] },
      listFor('wizard', 8),
    );
    expect(wizard).toEqual([
      {
        field: 'level-1-4',
        text: 'Archery does not fit: it needs the Fighting Style feature.',
      },
      {
        field: 'other-1-0',
        text: 'Defense does not fit: it needs the Fighting Style feature.',
      },
    ]);
    expect(faults({ level: 5, feats: [other('boon-of-fate')] }, listFor('fighter', 5))).toEqual([
      { field: 'other-1-0', text: 'Boon of Fate does not fit: it needs level 19.' },
    ]);
    // The character may take it now, but not at the level where it stands.
    expect(faults({ level: 20, feats: [at(4, 'boon-of-fate')] }, listFor('fighter', 20))).toEqual([
      { field: 'level-1-4', text: 'Boon of Fate does not fit: it needs level 19.' },
    ]);
    // A wizard gets no feat at level 6, as a fighter does.
    expect(
      faults({ classSlug: 'wizard', feats: [at(6, 'skilled')] }, listFor('wizard', 8)),
    ).toEqual([
      {
        field: 'level-1-6',
        text: 'Skilled cannot stand here: they get no feat from their class at level 6.',
      },
    ]);
  });

  it('says nothing about a level the character does not have, which is not sent', () => {
    expect(faults({ level: 3, feats: [at(4, 'alert'), other('alert')] })).toEqual([]);
  });

  it('asks a sheet for the score of Grappler, and nobody else', () => {
    const feats = [at(4, 'grappler')];
    expect(faults({ scores: sheet('12', '12'), feats })).toEqual([
      {
        field: 'level-1-4',
        text: 'Grappler needs Strength or Dexterity 13, and their sheet has less in both.',
      },
    ]);
    expect(faults({ scores: sheet('12', '13'), feats })).toEqual([]);
    // What is not typed yet is not known to be short.
    expect(faults({ scores: sheet('12', ''), feats })).toEqual([]);
    expect(faults({ scores: { way: 'array', sheet: [] }, feats })).toEqual([]);
  });

  it('wants two different lists of two Magic Initiates', () => {
    const acolyte = { slug: 'acolyte' };
    const initiate = (list?: 'cleric' | 'druid') =>
      other('magic-initiate', list ? { list } : undefined);
    const TWO = 'Two Magic Initiates need two different spell lists';
    expect(faults({ feats: [initiate()] })).toEqual([]);
    expect(faults({ background: acolyte })).toEqual([]);
    expect(faults({ background: acolyte, feats: [initiate()] })).toEqual([
      { field: 'other-1-0', text: `${TWO}. Name the list of this one.` },
    ]);
    expect(faults({ background: acolyte, feats: [initiate('cleric')] })).toEqual([
      { field: 'other-1-0', text: `${TWO}, and Acolyte already takes the Cleric list.` },
    ]);
    expect(faults({ background: acolyte, feats: [initiate('druid')] })).toEqual([]);
    expect(faults({ feats: [initiate('druid'), initiate('druid')] })).toEqual([
      {
        field: 'other-1-1',
        text: `${TWO}, and the one from elsewhere already takes the Druid list.`,
      },
    ]);
    expect(faults({ feats: [initiate('druid'), initiate('cleric')] })).toEqual([]);
  });

  it('counts the 20 feats a character can have over all rows', () => {
    const many = (n: number) => Array.from({ length: n }, () => other('skilled'));
    expect(faults({ feats: many(20) })).toEqual([]);
    expect(faults({ feats: [at(4, 'skilled'), ...many(20)] })).toEqual([
      {
        field: 'feats-1',
        text: '21 feats are named, and a character has at most 20. Take 1 away.',
      },
    ]);
  });
});

describe('the feats a list does not let anybody choose', () => {
  const not = (hero: Partial<Hero>, own?: FeatPick) =>
    Object.fromEntries(barred({ ...fighter, ...hero }, list, { own }));

  it('is what comes once only and is had already, from the background or another row', () => {
    const mine = other('defense');
    const feats = [mine, at(4, 'archery'), at(6, 'skilled')];
    expect(not({ background: criminal, feats }, mine)).toEqual({
      alert: 'already taken',
      archery: 'already taken',
    });
    // For a row yet to come, the row’s own pick counts too.
    expect(not({ feats })).toEqual({ archery: 'already taken', defense: 'already taken' });
  });

  it('is never the one that stands in the row, however it came to be there', () => {
    const mine = other('alert');
    expect(not({ background: criminal, feats: [mine] }, mine)).toEqual({});
  });

  it('is what a sheet has not the score for', () => {
    expect(not({ scores: sheet('12', '12') })).toEqual({
      grappler: 'their sheet has less in both',
    });
  });

  it('knows six numbers of the page’s own, where nothing is left to the rules before', () => {
    // Strength and Dexterity get the two lowest numbers: 8 and 10.
    const scores: Hero['scores'] = {
      way: 'array',
      sheet: ['', '', '', '', '', ''],
      order: { places: [5, 4, 0, 1, 2, 3], classSlug: 'fighter', role: 'tank' },
    };
    const background = { slug: 'acolyte', raise: ['int', 'int', 'wis'] } as typeof criminal;
    const hero: Hero = { ...fighter, scores, background };
    const why = (part: Partial<Hero>, level?: number) =>
      barred({ ...hero, ...part }, list, { level }).get('grappler');

    expect(why({}, 4)).toBe('they have less in both');
    expect(featFaults({ ...hero, feats: [at(4, 'grappler')] }, list)).toEqual([
      {
        field: 'level-1-4',
        text: 'Grappler needs Strength or Dexterity 13, and they have less in both.',
      },
    ]);
    // Without a background, and behind a level left to the rules, the simulator judges.
    expect(why({ background: undefined }, 4)).toBeUndefined();
    expect(why({}, 6)).toBeUndefined();
    expect(why({})).toBeUndefined();
    // What earlier rows raised counts.
    const raised = [4, 6].map((level) =>
      at(level, 'ability-score-improvement', { raise: ['dex', 'dex'] }),
    );
    expect(why({ feats: [raised[0]] }, 6)).toBe('they have less in both');
    expect(why({ feats: raised }, 8)).toBeUndefined();
  });
});
