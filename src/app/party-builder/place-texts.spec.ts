import { describe, expect, it } from 'vitest';
import { PartyResult } from '../core/party/party-result';
import { DEFAULT_FIGHT, FightSettings } from '../core/party/party.model';
import { PlayState } from '../core/party/party.service';
import { PlaceFacts, placeTexts, playedShare } from './place-texts';

const fight = (over: Partial<FightSettings>): FightSettings => ({ ...DEFAULT_FIGHT, ...over });
const levels = (...all: number[]) => all.map((level) => ({ level }));
const result = (wins: number, runs: number) => ({ wins, runs }) as PartyResult;
const state = (over: Partial<PlayState>): PlayState => ({
  playing: false,
  waking: false,
  wait: null,
  result: null,
  failure: null,
  ...over,
});

const facts = (over: Partial<PlaceFacts>): PlaceFacts => ({
  heroes: levels(5, 5, 5, 5),
  fight: DEFAULT_FIGHT,
  toSettle: 0,
  encounterToSettle: 0,
  play: null,
  unseen: false,
  old: false,
  ...over,
});

const picks = (...counts: number[]) =>
  fight({
    mode: 'monsters',
    picks: counts.map((count, i) => ({ slug: `m${i}`, name: `m${i}`, cr: 1, count })),
  });

describe('what the three places say', () => {
  it.each([
    ['no characters', { heroes: [] }, 'No characters yet', 'Empty', undefined],
    ['four of one level', {}, '4 characters, level 5', '4, level 5', undefined],
    [
      'four of several levels',
      { heroes: levels(4, 3, 5, 3) },
      '4 characters, levels 3 to 5',
      '4, levels 3 to 5',
      undefined,
    ],
    ['one character', { heroes: levels(1) }, '1 character, level 1', '1, level 1', undefined],
    ['one problem', { toSettle: 1 }, '1 thing to settle', '1 to settle', 'settle'],
    ['two problems', { toSettle: 2 }, '2 things to settle', '2 to settle', 'settle'],
  ] as const)('of the party: %s', (_, over, full, short, mark) => {
    expect(placeTexts(facts(over)).party).toEqual({ full, short, mark });
  });

  it.each([
    ['as it starts', DEFAULT_FIGHT, 'Moderate, mixed group', 'Moderate', undefined],
    [
      'harder',
      fight({ percent: 25, shape: 'swarm' }),
      'Moderate +25%, a swarm',
      'Moderate +25%',
      undefined,
    ],
    [
      'easier',
      fight({ difficulty: 'high', percent: -50, shape: 'pack' }),
      'High −50%, a few alike',
      'High −50%',
      undefined,
    ],
    [
      'by rating',
      fight({ mode: 'cr', cr: 5, crShape: 'single' }),
      'CR 5, one big monster',
      'CR 5',
      undefined,
    ],
    ['picked', picks(4, 2), '6 monsters picked', '6 monsters', undefined],
    ['one picked', picks(1), '1 monster picked', '1 monster', undefined],
    ['none picked', picks(), 'Nothing picked yet', 'None yet', 'settle'],
  ] as const)('of the encounter: %s', (_, settings, full, short, mark) => {
    expect(placeTexts(facts({ fight: settings })).encounter).toEqual({ full, short, mark });
  });

  it.each([
    ['one reason', DEFAULT_FIGHT, 1, '1 thing to settle', '1 to settle'],
    ['two reasons', picks(2), 2, '2 things to settle', '2 to settle'],
    ['nothing picked', picks(), 1, 'Nothing picked yet', 'None yet'],
  ] as const)('of the encounter that was refused: %s', (_, settings, reasons, full, short) => {
    const said = facts({ fight: settings, encounterToSettle: reasons });
    expect(placeTexts(said).encounter).toEqual({ full, short, mark: 'settle' });
  });

  const won = result(315, 500);
  it.each([
    ['before any fight', {}, 'No fight yet', 'No fight yet', undefined],
    [
      'while the simulator wakes',
      { play: state({ playing: true, waking: true }) },
      'The simulator is waking up',
      'Waking up',
      undefined,
    ],
    [
      'before the first fights are back',
      { play: state({ playing: true }) },
      '0 of 500 fights played',
      '0 of 500',
      undefined,
    ],
    [
      'while it plays',
      { play: state({ playing: true, result: result(120, 200) }), unseen: true, old: true },
      '200 of 500 fights played',
      '200 of 500',
      undefined,
    ],
    ['seen', { play: state({ result: won }) }, '63% of fights won', '63% won', undefined],
    [
      'ended elsewhere',
      { play: state({ result: won }), unseen: true },
      'New: 63% won',
      'New: 63%',
      'new',
    ],
    [
      'new and old at once',
      { play: state({ result: won }), unseen: true, old: true },
      'New: 63% won, before your changes',
      '63% won, old',
      'new',
    ],
    [
      'old after a change',
      { play: state({ result: won }), old: true },
      '63% won, before your changes',
      '63%, old',
      undefined,
    ],
    [
      'cancelled after some fights',
      { play: state({ result: result(126, 200), cancelled: true }) },
      '63% of 200 fights won',
      '63% of 200',
      undefined,
    ],
    [
      'a part of a fight, not seen yet',
      { play: state({ result: result(126, 200) }), unseen: true },
      'New: 63% of 200 won',
      'New: 63% of 200',
      'new',
    ],
    [
      'a part of a fight from before a change',
      { play: state({ result: result(126, 200) }), old: true },
      '63% of 200 won, before your changes',
      '63% of 200, old',
      undefined,
    ],
    [
      'a part of a fight, new and old',
      { play: state({ result: result(126, 200) }), unseen: true, old: true },
      'New: 63% of 200 won, before your changes',
      '63% of 200, old',
      'new',
    ],
    [
      'all but never lost',
      { play: state({ result: result(499, 500) }) },
      'More than 99% of fights won',
      'More than 99% won',
      undefined,
    ],
    [
      'all but never lost, a part, from before a change',
      { play: state({ result: result(499, 500) }), old: true },
      'More than 99% won, before your changes',
      'More than 99%, old',
      undefined,
    ],
    [
      'cancelled before any fight',
      { play: state({ cancelled: true }) },
      'No fight yet',
      'No fight yet',
      undefined,
    ],
    [
      'refused',
      { play: state({ failure: { kind: 'refused', message: 'No.', errors: [] } }) },
      'Not played',
      'Not played',
      'settle',
    ],
    [
      'unreachable',
      { play: state({ failure: { kind: 'unreachable', message: 'No.', errors: [] } }) },
      'Not played',
      'Not played',
      'settle',
    ],
  ] as const)('of the results: %s', (_, over, full, short, mark) => {
    expect(placeTexts(facts(over)).results).toEqual({ full, short, mark });
  });

  it.each([
    [null, null],
    [state({ result: won }), null],
    [state({ playing: true }), 0.03],
    [state({ playing: true, result: result(1, 10) }), 0.03],
    [state({ playing: true, result: result(120, 200) }), 0.4],
  ])('has a line under Results only while a fight runs', (play, share) => {
    expect(playedShare(play)).toBe(share);
  });
});
