// @vitest-environment node
import { handsOf } from './party-hands';
import { buildRequest } from './party-request';
import { CLASSES, Fight, Hero, ItemPick, PartyClass } from './party.model';

// To ask a later version of the simulator again, start it and run
//
//   PARTY_SIM=http://127.0.0.1:8080 npx vitest run party-hands --coverage.enabled=false
//
// A difference from RECORDED below is shown line by line; the facts of the page
// (party-hands.ts, and CLASSES in party.model.ts) follow it.

// Class, role, weapon (`-`: the role picks), then what a fight takes: a magic
// shield; a magic second weapon; that second weapon beside a magic shield.
// `-`: the class cannot use the item, or there is nothing to ask.
const RECORDED = `\
barbarian tank - y n n
barbarian tank Greataxe n n -
barbarian tank Greatsword n n -
barbarian tank Longsword y n n
barbarian tank Rapier y n n
barbarian tank Shortsword y n n
barbarian tank Handaxe y n n
barbarian tank Longbow n n -
barbarian tank Shortbow n n -
barbarian sustained-dps - n n -
barbarian sustained-dps Greataxe n n -
barbarian sustained-dps Greatsword n n -
barbarian sustained-dps Longsword y n n
barbarian sustained-dps Rapier y n n
barbarian sustained-dps Shortsword y n n
barbarian sustained-dps Handaxe y n n
barbarian sustained-dps Longbow n n -
barbarian sustained-dps Shortbow n n -
bard buffer - - n -
bard healer - - n -
bard controller - - n -
cleric healer - y n n
druid healer - y n n
fighter tank - y n n
fighter tank Greataxe n n -
fighter tank Greatsword n n -
fighter tank Longsword y n n
fighter tank Rapier y n n
fighter tank Shortsword y n n
fighter tank Handaxe y n n
fighter tank Longbow n y -
fighter tank Shortbow n y -
fighter sustained-dps - n n -
fighter sustained-dps Greataxe n n -
fighter sustained-dps Greatsword n n -
fighter sustained-dps Longsword y n n
fighter sustained-dps Rapier y n n
fighter sustained-dps Shortsword y n n
fighter sustained-dps Handaxe y n n
fighter sustained-dps Longbow n y -
fighter sustained-dps Shortbow n y -
monk burst - - - -
monk controller - - - -
paladin tank - y n n
paladin tank Greataxe n n -
paladin tank Greatsword n n -
paladin tank Longsword y n n
paladin tank Rapier y n n
paladin tank Shortsword y n n
paladin tank Handaxe y n n
paladin tank Longbow n n -
paladin tank Shortbow n n -
paladin burst - n n -
paladin burst Greataxe n n -
paladin burst Greatsword n n -
paladin burst Longsword y n n
paladin burst Rapier y n n
paladin burst Shortsword y n n
paladin burst Handaxe y n n
paladin burst Longbow n n -
paladin burst Shortbow n n -
paladin buffer - y n n
paladin buffer Greataxe n n -
paladin buffer Greatsword n n -
paladin buffer Longsword y n n
paladin buffer Rapier y n n
paladin buffer Shortsword y n n
paladin buffer Handaxe y n n
paladin buffer Longbow n n -
paladin buffer Shortbow n n -
ranger sustained-dps - n y -
ranger sustained-dps Greataxe n y -
ranger sustained-dps Greatsword n y -
ranger sustained-dps Longsword y y n
ranger sustained-dps Rapier y y n
ranger sustained-dps Shortsword y y n
ranger sustained-dps Handaxe y y n
ranger sustained-dps Longbow n y -
ranger sustained-dps Shortbow n y -
ranger tank - y n n
ranger tank Greataxe n y -
ranger tank Greatsword n y -
ranger tank Longsword y n n
ranger tank Rapier y n n
ranger tank Shortsword y n n
ranger tank Handaxe y n n
ranger tank Longbow n y -
ranger tank Shortbow n y -
rogue burst - - y -
rogue burst Rapier - y -
rogue burst Shortsword - y -
rogue burst Handaxe - y -
rogue burst Shortbow - y -
rogue sustained-dps - - y -
rogue sustained-dps Rapier - y -
rogue sustained-dps Shortsword - y -
rogue sustained-dps Handaxe - y -
rogue sustained-dps Shortbow - y -
sorcerer burst - - n -
sorcerer controller - - n -
warlock sustained-dps - - n -
warlock controller - - n -
wizard controller - - n -
wizard burst - - n -`;

// The specs are typed for the browser; this one setting comes from the shell.
declare const process: { env: Record<string, string | undefined> };
const sim = process.env['PARTY_SIM'];
const LEVELS = [1, 5, 11, 20];

const SHIELD: ItemPick = { item: 'shield-1' };
const SECOND: ItemPick = { item: 'weapon-1', choices: { on: 'second' } };

/** Every class in every role it has, with each weapon it can name. */
const rows = CLASSES.flatMap((cls) =>
  cls.roles.flatMap((role) =>
    [undefined, ...(cls.weapons ?? [])].map((weapon) => ({ cls, role, weapon })),
  ),
);

type Row = (typeof rows)[number];

async function post(body: unknown): Promise<Response> {
  const res = await fetch(`${sim}/api/v1/simulate/encounter`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status !== 429) return res;
  await new Promise((done) => setTimeout(done, 200));
  return post(body);
}

/** `y` when the fight takes the last of these items, `n` when it refuses it. */
async function taken({ cls, role, weapon }: Row, level: number, items: ItemPick[]) {
  const hero: Hero = { id: 1, name: 'A', classSlug: cls.slug, role, level, weapon, items };
  const goblin = { slug: 'goblin-warrior', name: 'Goblin Warrior', cr: 0.25, count: 1 };
  const fight: Fight = { kind: 'monsters', picks: [goblin] };
  const res = await post(buildRequest([hero], fight, { runs: 1, seed: 1 }));
  if (res.ok) return 'y';
  const { errors } = (await res.json()) as { errors: { field: string; message: string }[] };
  const about = `party[0].items[${items.length - 1}]`;
  if (errors.some((error) => error.field.startsWith(about))) return 'n';
  throw new Error(`${cls.slug} ${role} ${weapon}: ${errors[0].message}`);
}

async function fits(cls: PartyClass, level: number, slug: string): Promise<boolean> {
  const res = await fetch(`${sim}/api/v1/content/items?class=${cls.slug}&level=${level}`);
  const { items } = (await res.json()) as { items: { slug: string; fits: boolean }[] };
  return items.find((item) => item.slug === slug)!.fits;
}

/** The three answers for one row at one level. */
async function answers(row: Row, level: number): Promise<string> {
  const shield = await fits(row.cls, level, 'shield');
  const sword = await fits(row.cls, level, 'weapon');
  const carried = shield ? await taken(row, level, [SHIELD]) : '-';
  return [
    carried,
    sword ? await taken(row, level, [SECOND]) : '-',
    // With a shield that is refused there is nothing to ask beside it.
    carried === 'y' && sword ? await taken(row, level, [SHIELD, SECOND]) : '-',
  ].join(' ');
}

/** What the simulator says, a line for each row; levels that differ stand side by side. */
async function asked(): Promise<string> {
  const lines: string[] = [];
  for (const row of rows) {
    const found = new Set<string>();
    for (const level of LEVELS) found.add(await answers(row, level));
    const said = [...found].join(' | ');
    lines.push(`${row.cls.slug} ${row.role} ${row.weapon ?? '-'} ${said}`);
  }
  return lines.join('\n');
}

const mark = (yes: boolean) => (yes ? 'y' : 'n');

/** A recorded line as the page would answer it: what was not asked stays. */
function paged(line: string): string {
  const [classSlug, role, weapon, ...said] = line.split(' ');
  const hero = {
    id: 1,
    name: 'A',
    classSlug,
    role: role as Hero['role'],
    level: 5,
    weapon: weapon === '-' ? undefined : weapon,
  };
  const bare = handsOf(hero, false);
  const own = [!bare.bothHands, bare.second, handsOf(hero, true).second];
  const answered = said.map((one, at) => (one === '-' ? one : mark(own[at])));
  return [classSlug, role, weapon, ...answered].join(' ');
}

describe('what the page takes the hands to hold', () => {
  const lines = RECORDED.split('\n');

  it('is recorded for every class, role and weapon', () => {
    const named = lines.map((line) => line.split(' ', 3).join(' '));
    expect(named).toEqual(
      rows.map(({ cls, role, weapon }) => `${cls.slug} ${role} ${weapon ?? '-'}`),
    );
  });

  it('is what the simulator answered', () => {
    expect(lines.map((line) => paged(line)).join('\n')).toBe(RECORDED);
  });
});

describe.runIf(sim)('the hands the simulator gives a character', () => {
  it('are as recorded', { timeout: 600_000 }, async () => {
    expect(await asked()).toBe(RECORDED);
  });
});
