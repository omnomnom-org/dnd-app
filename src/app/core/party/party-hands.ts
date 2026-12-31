// What a character has in their hands, as far as a fight refuses a magic item
// over it. The facts are the simulator's: party-hands.spec.ts keeps what it
// answered for every class, role and weapon, and says how to ask it again.

import { Hero, classOf } from './party.model';

const BOWS = new Set(['Longbow', 'Shortbow']);
const BOTH_HANDS = new Set(['Greataxe', 'Greatsword', ...BOWS]);

export interface Hands {
  /** The weapon takes both hands, so no shield can be carried. */
  bothHands: boolean;
  /** A second weapon is carried that can be magic. */
  second: boolean;
}

/** `magicShield`: whether a shield that the simulator plays is among their items. */
export function handsOf({ classSlug, role, weapon }: Hero, magicShield: boolean): Hands {
  const { bothHands: twoHanded, ownShield, second } = classOf(classSlug);
  const bothHands = weapon ? BOTH_HANDS.has(weapon) : !!twoHanded?.includes(role);
  const shield = !bothHands && (magicShield || !!ownShield?.includes(role));
  const carried = {
    always: true,
    'with-bow': BOWS.has(weapon ?? ''),
    'unless-shield': !shield,
  };
  return { bothHands, second: !!second && carried[second] };
}
