// A fight written as a table, read as the page reads one, with the cards of those in it.

import { ToldFight, readFights } from '../app/core/party/party-fights';
import { exampleFor, toldFight } from '../app/core/party/party-fights.fixture';
import { Card, cardsOf } from '../app/party-builder/story-say';
import { Told } from '../app/party-builder/story-words';

type Raw = ReturnType<typeof toldFight>;

function countedOf(raw: Raw) {
  const all = raw.order.map((id) => raw.creatures[id]);
  const heroes = all.filter((one) => one.side === 'party').map((one) => one.node);
  const kinds = new Map<string, number>();
  for (const { node, side } of all) {
    if (side === 'enemy') kinds.set(node, (kinds.get(node) ?? 0) + 1);
  }
  const enemies = [...kinds].map(([monsterSlug, count]) => ({ monsterSlug, count }));
  return { heroes, enemies, rules: 1 };
}

export function readTold(table: string, ending = 0): ToldFight {
  const raw = toldFight(table, 1, 0, ending);
  const body = { engine: { rulesVersion: 1 }, storyFights: [raw] };
  const read = readFights(body, [exampleFor(raw)], countedOf(raw));
  if (typeof read === 'string') throw new Error(`the table cannot be read: ${read}`);
  return read[0];
}

/** The heroes are named as the fight names them, unless `names` says otherwise. */
export function cardsFor(fight: ToldFight, names: Record<string, string> = {}): Card[] {
  const at = (id: string) => Number(id.split('-')[1] ?? 1);
  const heroes = fight.creatures
    .filter((one) => one.side === 'party')
    .sort((a, b) => at(a.id) - at(b.id))
    .map((one) => ({ name: names[one.id] ?? one.name, className: 'Fighter', level: 5 }))
    .map((hero) => ({ ...hero, standing: 1, alive: 1 }));
  const foes = fight.creatures.filter((one) => one.side === 'enemy');
  const node = { fallen: 0, wentDownFights: 0 };
  const monsters = [...new Set(foes.map((one) => one.node))].map((slug) => {
    const alike = foes.filter((one) => one.node === slug);
    return { slug, name: alike[0].name, count: alike.length, node };
  });
  return cardsOf({ runs: 10, monsters } as unknown as Told, heroes);
}
