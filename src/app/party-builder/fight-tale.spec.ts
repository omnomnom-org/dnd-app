import { describe, expect, it } from 'vitest';

import { FIGHT_62 } from '../core/party/party-fights.fixture';
import { cardsFor, readTold } from '../../dev/fight.harness';
import { taleOf } from './fight-tale';
import { namesOf } from './fight-words';

const CAST = `
hero     Wren   hero    30
hero-2   Tam    hero-2  30
enemy-0  Ogre   ogre    59
enemy-1  Ogre   ogre    59
enemy-2  Troll  troll   94
R1
`;

function linesOf(turns: string, names: Record<string, string> = {}): string[] {
  const fight = readTold(CAST + turns);
  return taleOf(fight, namesOf(fight.creatures, cardsFor(fight, names)))[0].lines;
}

describe('a fight in words', () => {
  it('tells what comes about by itself as nothing anybody used', () => {
    const lines = linesOf(`
enemy-2 other
  ~Regeneration: enemy-2 +10
hero down
  ~Death Saving Throw: hero +1 raised
`);

    expect(lines).toEqual([
      'The Troll moved or waited.',
      '10 Hit Points back to the Troll (Regeneration).',
      'Wren was down at 0 Hit Points.',
      '1 Hit Point back to Wren, who got up again (Death Saving Throw).',
    ]);
  });

  it('says whose it was where it happened to somebody else', () => {
    const lines = linesOf(`
hero other
  enemy-2 ~^Stench: hero is poisoned
`);

    expect(lines[1]).toBe('Wren is now poisoned (the Troll’s Stench).');
  });

  it('tells damage and healing that nothing names as that alone', () => {
    const lines = linesOf(`
hero attacked
  Other damage: enemy-2 -4
  ~Other healing: hero +3
`);

    expect(lines).toEqual(['4 damage to the Troll.', '3 Hit Points back to Wren.']);
  });

  it('leaves out what comes about and does nothing', () => {
    expect(linesOf('hero other\n  ~Aura of Protection\n')).toEqual(['Wren moved or waited.']);
  });

  it('says several deeds of one name in one sentence, with the misses counted', () => {
    const lines = linesOf(`
hero attacked
  Longsword: enemy-0 -8
  Longsword: enemy-1 -0 missed
  Longsword: enemy-0 -5 zero kill
  Longsword: enemy-0 -0 missed
`);

    expect(lines).toEqual([
      'Wren used Longsword 4 times: 13 damage to the first Ogre, who was brought down; ' +
        'missed the first Ogre; missed the second Ogre.',
    ]);
  });

  it('only counts the misses where all went at one', () => {
    const lines = linesOf(`
hero attacked
  Longsword: enemy-2 -8
  Longsword: enemy-2 -0 missed
`);

    expect(lines).toEqual(['Wren used Longsword 2 times: 8 damage to the Troll; 1 missed.']);
  });

  it('tells deeds in their order, joining only those that came one after another', () => {
    const lines = linesOf(`
hero attacked
  Longsword: enemy-2 -8
  Longsword: enemy-2 -5
  Action Surge
  Longsword: enemy-2 -7
  Longsword: enemy-2 -2
`);

    expect(lines).toEqual([
      'Wren used Longsword 2 times: 13 damage to the Troll. Then they used Action Surge. ' +
        'Then they used Longsword 2 times: 9 damage to the Troll.',
    ]);
  });

  it('keeps a strike out of turn apart from those of the turn', () => {
    const lines = linesOf(`
hero attacked
  Longsword: enemy-2 -9
  ^Longsword: enemy-2 -4
`);

    expect(lines).toEqual([
      'Wren used Longsword: 9 damage to the Troll.',
      'Wren also used Longsword: 4 damage to the Troll.',
    ]);
  });

  it('counts the misses where nothing hit', () => {
    const lines = linesOf(`
enemy-2 attacked
  Rend: hero -0 missed
  Rend: hero -0 missed
  Bite: hero-2 -0 missed
`);

    expect(lines).toEqual([
      'The Troll used Rend 2 times: missed Wren 2 times. Then it used Bite: missed Tam.',
    ]);
  });

  it('adds up to what every creature lost', () => {
    const fight = readTold(FIGHT_62);
    const told = taleOf(fight, namesOf(fight.creatures, cardsFor(fight)));
    const said = told
      .flatMap((round) => round.lines.join(' ').match(/\d+ damage/g) ?? [])
      .reduce((sum, part) => sum + parseInt(part, 10), 0);
    const taken = fight.rounds
      .flatMap((round) => round.turns.flatMap((turn) => turn.deeds))
      .flatMap((deed) => deed.hits)
      .reduce((sum, hit) => sum + hit.taken, 0);

    expect(said).toBe(taken);
    expect(told).toHaveLength(6);
  });

  it('names a deed that has nothing in it, and does not call it nothing', () => {
    expect(linesOf('hero other\n  Rage\n')).toEqual(['Wren used Rage.']);
  });

  it('says a Divine Smite and a Riposte with the strike they belong to', () => {
    const smite = linesOf(`
hero attacked
  Longsword: enemy-2 -20
  Divine Smite
`);
    const riposte = linesOf(`
enemy-2 attacked
  Rend: hero -0 missed
  hero ^Riposte
  hero ^Longsword: enemy-2 -9
`);

    expect(smite).toEqual(['Wren used Longsword with Divine Smite: 20 damage to the Troll.']);
    expect(riposte).toEqual([
      'The Troll used Rend: missed Wren.',
      'On the Troll’s turn, Wren used Longsword with Riposte: 9 damage to the Troll.',
    ]);
  });

  it('says a Divine Smite with the last strike that hit before it', () => {
    const last = linesOf(`
hero attacked
  Longsword: enemy-0 -5
  Longsword: enemy-2 -9
  Divine Smite
`);
    const hit = linesOf(`
hero attacked
  Longsword: enemy-2 -9
  Longsword: enemy-0 -0 missed
  Divine Smite
`);

    expect(last).toEqual([
      'Wren used Longsword: 5 damage to the first Ogre. Then they used Longsword with Divine ' +
        'Smite: 9 damage to the Troll.',
    ]);
    expect(hit).toEqual([
      'Wren used Longsword with Divine Smite: 9 damage to the Troll. Then they used Longsword: ' +
        'missed the first Ogre.',
    ]);
  });

  it('says a Divine Smite by itself where there is no strike to hold it', () => {
    expect(linesOf('hero other\n  Divine Smite\n')).toEqual(['Wren used Divine Smite.']);
  });

  it('tells a deed off the turn apart from the turn itself', () => {
    const lines = linesOf(`
enemy-2 attacked
  Rend: hero -0 missed
  hero ^Shield
hero other
  ^Uncanny Dodge
`);

    expect(lines).toEqual([
      'The Troll used Rend: missed Wren.',
      'On the Troll’s turn, Wren used Shield.',
      'Wren moved or waited.',
      'Wren also used Uncanny Dodge.',
    ]);
  });

  it('gives no reason for a hit that took no Hit Points, but what the simulator told', () => {
    const lines = linesOf(`
hero attacked
  Longsword: enemy-2 -0
  Fire Bolt: enemy-0 -0 saved
  Mace: hero-2 -0 failed2 kill
`);

    expect(lines).toEqual([
      'Wren used Longsword: no Hit Points lost by the Troll. Then they used Fire Bolt: ' +
        'the first Ogre made the saving throw. Then they used Mace: ' +
        'no Hit Points lost by Tam, who failed 2 death saving throws and was killed.',
    ]);
    expect(lines.join(' ')).not.toMatch(/absorbed|blocked|nothing/);
  });

  it('counts saving throws among several hits', () => {
    const lines = linesOf(`
hero attacked
  Scorching Ray: enemy-0 -4 saved, enemy-0 -4, enemy-1 -3 saved, enemy-1 -3 saved
`);

    expect(lines[0]).toContain('8 damage to the first Ogre, who made 1 saving throw;');
    expect(lines[0]).toContain('6 damage to the second Ogre, who made 2 saving throws.');
  });

  it('tells a hero who went down from one who was killed', () => {
    const lines = linesOf(`
enemy-2 attacked
  Rend: hero -30 zero
  Bite: hero-2 -30 zero kill
`);

    expect(lines[0]).toContain('30 damage to Wren, who went down.');
    expect(lines[0]).toContain('30 damage to Tam, who was killed.');
  });

  it('counts the saving throws where that is all there is to tell', () => {
    const lines = linesOf(`
hero attacked
  Toll the Dead: enemy-0 -0 saved
  Toll the Dead: enemy-0 -0 saved
`);

    expect(lines).toEqual([
      'Wren used Toll the Dead 2 times: the first Ogre made 2 saving throws.',
    ]);
  });

  it('calls a monster that was killed brought down, whether or not at 0 Hit Points', () => {
    const lines = linesOf('hero attacked\n  Disintegrate: enemy-2 -30 kill\n');

    expect(lines).toEqual([
      'Wren used Disintegrate: 30 damage to the Troll, who was brought down.',
    ]);
  });

  it('says that one got up again where any of the healing raised them', () => {
    const lines = linesOf('hero-2 helpedOnly\n  Healing Word: hero +1 raised, hero +5\n');

    expect(lines).toEqual(['Tam used Healing Word: 6 Hit Points back to Wren, who got up again.']);
  });

  it('tells a death that no hit of the turn tells', () => {
    const killed = linesOf('hero attacked died\n  enemy-2 ^Aura of Death: hero -9 zero kill\n');
    const died = linesOf('hero down died\n');

    expect(killed.join(' ')).not.toContain('Wren died.');
    expect(died).toEqual(['Wren was down at 0 Hit Points.', 'Wren died.']);
  });

  it('tells those who now are the same together', () => {
    const lines = linesOf(`
hero other
  Hold: enemy-0 is paralyzed, enemy-1 is paralyzed, enemy-2 is stunned
`);

    expect(lines).toEqual([
      'Wren used Hold: the first Ogre and the second Ogre are now paralyzed; ' +
        'the Troll is now stunned.',
    ]);
  });

  it('says to whom a turn was lost, and not to one’s own side', () => {
    const lines = linesOf(`
enemy-2 lost to hero Hold Monster
hero lost to enemy-2 Frightful Presence
hero-2 lost to hero Haste
enemy-0 lost to enemy-0 Reckless
enemy-1 lost
`);

    expect(lines).toEqual([
      'The Troll lost its turn to Wren’s Hold Monster.',
      'Wren lost their turn to the Troll’s Frightful Presence.',
      'Tam lost their turn because of Wren’s Haste.',
      'The first Ogre lost its turn because of its own Reckless.',
      'The second Ogre lost its turn.',
    ]);
  });

  it('says nothing of the turn of one who was dead, but what happened in it', () => {
    const lines = linesOf(`
enemy-0 dead
enemy-1 dead
  hero ^Spiritual Weapon: enemy-2 -6
`);

    expect(lines).toEqual([
      'On the second Ogre’s turn, Wren used Spiritual Weapon: 6 damage to the Troll.',
    ]);
  });

  it('does not lose a deed of one who was not standing', () => {
    expect(linesOf('hero down\n  Second Wind: hero +5\n')).toEqual([
      'Wren was down at 0 Hit Points.',
      'Wren also used Second Wind: 5 Hit Points back to Wren.',
    ]);
  });

  it('calls heroes apart who have one name, or none', () => {
    const lines = linesOf('hero other\nhero-2 other\n', { hero: 'Ash', 'hero-2': 'Ash' });
    const nameless = linesOf('hero other\n', { hero: '' });

    expect(lines).toEqual(['Ash (hero 1) moved or waited.', 'Ash (hero 2) moved or waited.']);
    expect(nameless).toEqual(['The Fighter moved or waited.']);
  });
});
