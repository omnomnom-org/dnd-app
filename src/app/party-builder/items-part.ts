// The part "Magic items" of a card: what its row says, and each change of it as a
// sentence. Names, texts and grades are the simulator's, once a list is loaded.

import {
  ItemList,
  MAX_ITEMS,
  itemName,
  unoffered,
  unusedBecause,
  usedItems,
} from '../core/party/party-items';
import { nameOfSlug } from '../core/party/party-spells';
import { Hero, ItemPick } from '../core/party/party.model';
import type { HeroPart, Issue, Know } from './hero-parts';
import { TAKEN, attunedCount, handFault, itemClashes } from './item-faults';

/** A closed line names this many items and counts the rest. */
const ITEMS_NAMED = 3;

export function pickedName(slug: string, know: Know): string {
  const found = know.items.item(slug);
  return found ? itemName(found) : nameOfSlug(slug);
}

/** The id of the row of the editor where a pick stands. */
export const itemRowId = (hero: Hero, index: number) => `item-${hero.id}-${index}`;

/** The id of the row of the editor that a path of the request belongs to. */
function itemControl(hero: Hero, path: string): string {
  const match = /^items\[(\d+)\]/.exec(path);
  return match ? itemRowId(hero, Number(match[1])) : `items-${hero.id}`;
}

/** What the simulator would refuse of the picks as a whole. */
function overall(hero: Hero, list: ItemList): Issue[] {
  const picks = hero.items!;
  const field = `items-${hero.id}`;
  const issues: Issue[] = [];
  const attuned = attunedCount(list, picks);
  if (attuned > list.attunement) {
    const text = `${attuned} items need attunement, and they can attune to ${list.attunement}.`;
    issues.push({ text, blocks: true, field });
  }
  const over = usedItems(list, picks).length - MAX_ITEMS;
  if (over > 0) {
    const text = `A character has at most ${MAX_ITEMS} magic items. Take ${over} off.`;
    issues.push({ text, blocks: true, field });
  }
  return issues;
}

/** The fault of one pick, if it has one. */
function faultOf(
  pick: ItemPick,
  { hero, list, clash, know }: { hero: Hero; list: ItemList; clash?: string; know: Know },
): Omit<Issue, 'field'> | null {
  const name = pickedName(pick.item, know);
  if (!know.items.item(pick.item)) {
    return { text: `${name} is not a magic item the simulator knows.`, blocks: true };
  }
  const unused = unusedBecause(list, pick);
  if (unused) return { text: `${name} is not used: ${unused}.`, blocks: false };
  if (unoffered(list, pick)) {
    const text = `${name} was kept with a choice the simulator does not offer. Take it off and add it again.`;
    return { text, blocks: true };
  }
  if (clash) return { text: clashSentence(name, clash), blocks: true };
  const hands = handFault(hero, list, hero.items!, pick, name);
  return hands ? { text: hands, blocks: true } : null;
}

function clashSentence(name: string, clash: string): string {
  return clash === TAKEN ? `${name} is picked twice. Take one off.` : `${clash}. Take ${name} off.`;
}

function itemIssues(hero: Hero, know: Know): Issue[] {
  const list = hero.items && know.items.listOf(hero);
  if (!list) return [];
  const clashes = itemClashes(list, hero.items!);
  const single = hero.items!.flatMap((pick, index) => {
    const fault = faultOf(pick, { hero, list, clash: clashes.get(index), know });
    return fault ? [{ ...fault, field: itemRowId(hero, index) }] : [];
  });
  return [...overall(hero, list), ...single];
}

const listedNames = (names: string[]) => {
  const rest = names.length - ITEMS_NAMED;
  if (rest <= 0) return names.join(', ');
  return `${names.slice(0, ITEMS_NAMED).join(', ')} and ${rest} more`;
};

/** The first pick of `picks` that `others` does not have as it stands. */
const missingIn = (picks: ItemPick[], others: ItemPick[]) =>
  picks.find((pick) => !others.includes(pick));

export const itemsPart: HeroPart = {
  id: 'items',
  title: 'Magic items',
  paths: ['items'],
  control: itemControl,
  line(hero, know) {
    const names = (hero.items ?? []).map((pick) => pickedName(pick.item, know));
    if (!names.length) return { text: 'None', yours: false, act: 'Choose' };
    const short = names.length === 1 ? names[0] : `${names.length} magic items`;
    return { text: listedNames(names), yours: true, short };
  },
  issues: itemIssues,
  notPlayed(hero, know) {
    const picks = hero.items ?? [];
    const n = picks.filter((pick) => know.items.item(pick.item)?.item.grade === 'not-played');
    return { n: n.length, of: picks.length };
  },
  back: {
    label: 'Take all items off',
    decided: 'No magic items.',
    apply: () => ({ items: undefined }),
  },
  said(before, after, know) {
    const was = before.items ?? [];
    const now = after.items ?? [];
    const name = (pick: ItemPick) => pickedName(pick.item, know);
    if (now.length > was.length) return `${name(now.at(-1)!)} is added.`;
    if (!now.length && was.length > 1) return 'All magic items are taken off.';
    const gone = missingIn(was, now);
    if (now.length < was.length) return `${name(gone!)} is taken off.`;
    return gone ? `${name(gone)} is changed.` : 'The magic items are changed.';
  },
};
