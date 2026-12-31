// What cannot be had together, said before Play, and what the list of the editor
// does not offer for the same reason. What an item is and whom it fits is the
// simulator's list; here is only what is picked beside it.

import { Item, ItemList, findItem, itemName, unusedBecause } from '../core/party/party-items';
import { ItemPick } from '../core/party/party.model';

export const TAKEN = 'already taken';

/** The one place of its kind on the body, in words that follow "They already". */
const PLACES: Record<string, string> = {
  armor: 'wear armor',
  shield: 'carry a shield',
  cloak: 'wear a cloak',
  head: 'wear something on their head',
  hands: 'wear something on their hands',
  wrists: 'wear something on their wrists',
  feet: 'wear something on their feet',
};

export type Hand = 'main' | 'second';

/** A weapon takes a hand only where the simulator plays it. */
const takesHand = (item: Item) => item.place === 'weapon' && item.grade !== 'not-played';

/** What the picks that a fight gets take up, each with the name of what has it. */
interface Held {
  items: Set<string>;
  places: Map<string, string>;
  hands: Map<Hand, string>;
  attuned: number;
}

const nothing = (): Held => ({ items: new Set(), places: new Map(), hands: new Map(), attuned: 0 });

function hold(held: Held, list: ItemList, pick: ItemPick): void {
  const found = findItem(list, pick.item);
  if (!found || unusedBecause(list, pick)) return;
  const { item } = found;
  held.items.add(item.slug);
  if (item.attunement) held.attuned += 1;
  if (takesHand(item)) held.hands.set(pick.choices?.on ?? 'main', itemName(found));
  else if (item.place && PLACES[item.place]) held.places.set(item.place, itemName(found));
}

function heldBy(list: ItemList, picks: readonly ItemPick[]): Held {
  const held = nothing();
  for (const pick of picks) hold(held, list, pick);
  return held;
}

/** The hand a weapon that is added goes to; none when both are taken. */
export function freeHand(list: ItemList, picks: readonly ItemPick[], item: Item): Hand | null {
  const { hands } = heldBy(list, picks);
  if (!hands.has('main')) return 'main';
  return item.hands.includes('second') && !hands.has('second') ? 'second' : null;
}

/** How many of the picks a fight gets have to be attuned to. */
export const attunedCount = (list: ItemList, picks: readonly ItemPick[]): number =>
  heldBy(list, picks).attuned;

/** Why these two cannot be worn or held together, or ''. `hand` is where a weapon would go. */
function clash(held: Held, item: Item, hand: Hand | null): string {
  if (takesHand(item)) {
    // Two of the same weapon bonus are two weapons, one in each hand.
    if (!item.hands.length && held.items.has(item.slug)) return TAKEN;
    const other = hand ? held.hands.get(hand) : [...held.hands.values()].join(' and ');
    return other ? `They already hold a magic weapon: ${other}` : '';
  }
  if (held.items.has(item.slug)) return TAKEN;
  const worn = item.place ? held.places.get(item.place) : undefined;
  return worn ? `They already ${PLACES[item.place!]}: ${worn}` : '';
}

/** Why an item of the list cannot be added to these picks, or ''. */
export function barred(list: ItemList, picks: readonly ItemPick[], item: Item): string {
  const unused = unusedBecause(list, { item: item.slug });
  if (unused) return unused;
  const held = heldBy(list, picks);
  const hand = takesHand(item) ? freeHand(list, picks, item) : null;
  const together = clash(held, item, hand);
  if (together) return together;
  const full = item.attunement && held.attuned >= list.attunement;
  return full ? `${held.attuned} of ${list.attunement} attuned` : '';
}

/** Each pick that cannot be had beside those before it, by its place in the picks. */
export function itemClashes(list: ItemList, picks: readonly ItemPick[]): Map<number, string> {
  const clashes = new Map<number, string>();
  const held = nothing();
  picks.forEach((pick, index) => {
    const item = findItem(list, pick.item)?.item;
    if (!item || unusedBecause(list, pick)) return;
    const hand = takesHand(item) ? (pick.choices?.on ?? 'main') : null;
    const text = clash(held, item, hand);
    if (text) clashes.set(index, text);
    hold(held, list, pick);
  });
  return clashes;
}
