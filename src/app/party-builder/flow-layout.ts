// Where the cards and bands of "Who did what to whom" go. Everything follows from
// the order of the cards, their sums and the room there is: never from chance.

import { Band, Show, shown } from './flow-words';
import { decimal } from './story-words';

export interface CardBox {
  id: string;
  hero: boolean;
  /** How high its words make it. */
  content: number;
}

export interface Room {
  width: number;
  /** How large the text is, 1 being the usual 16 px. */
  zoom: number;
}

export interface Columns {
  /** Pixels for one Hit Point per fight: all bands share it. */
  scale: number;
  /** Left of the heroes, for the arcs of healing. */
  gutter: number;
  cardWidth: number;
}

export interface Placed {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Shape extends Band {
  /** Of the band; healing is a line of this width. */
  width: number;
  path: string;
  /** The arrow's head, or the dot's middle for turns. */
  tip: string;
  end: { x: number; y: number };
}

export interface Label {
  x: number;
  y: number;
  text: string;
  /** The box it needs, about its middle. */
  width: number;
  height: number;
}

export interface Drawing {
  height: number;
  cards: Placed[];
  shapes: Shape[];
  labels: Label[];
}

/** Between the party's bands and the monsters', inside a card's edge, and between two cards. */
const GAP = 8;
const PAD = 8;
const BETWEEN = 14;
/** The least a card may measure, to be pressed. */
export const LEAST = 44;
/** Turns are a dotted line, drawn from this many per fight. */
export const TURNS_DRAWN = 0.25;

const narrow = ({ width, zoom }: Room) => width / zoom < 520;

const touching = (bands: readonly Band[], kind: Band['kind'], id: string) =>
  bands.filter((band) => band.kind === kind && (band.from === id || band.to === id));

const sum = (bands: readonly Band[], of: (band: Band) => number) =>
  bands.reduce((total, band) => total + of(band), 0);

/** A band thinner than a pixel is not drawn fat: it stands in the table instead. */
const visible = (band: Band, scale: number) =>
  band.kind === 'turns' ? band.value >= TURNS_DRAWN : band.value * scale >= 1;

export function columns(bands: readonly Band[], cards: readonly string[], room: Room): Columns {
  const small = narrow(room);
  const busiest = Math.max(
    1,
    ...cards.flatMap((id) =>
      (['damage', 'heal'] as const).map((kind) =>
        sum(touching(bands, kind, id), (band) => band.value),
      ),
    ),
  );
  const heals = bands.filter((band) => band.kind === 'heal');
  const most = Math.max(0, ...heals.map((band) => band.value));
  const widest = (small ? 46 : 64) * room.zoom;
  const scale = Math.min(
    3,
    (small ? 120 : 160) / busiest,
    // The thickest arc has to fit its lane.
    most ? (widest - 20) / most : 3,
  );
  const drawn = heals.filter((band) => visible(band, scale));
  const gutter = drawn.length
    ? Math.min(widest, Math.max(26, most * scale + 18 + 5 * (drawn.length - 1)))
    : 0;
  const cardWidth = Math.min(
    (room.width - gutter - 24) / 2,
    Math.max(92 * room.zoom, Math.min(176 * room.zoom, Math.round((room.width - gutter) * 0.3))),
  );
  return { scale, gutter, cardWidth };
}

interface Ports {
  /** The middle of each band where it leaves or reaches this card. */
  at: Map<Band, number>;
  turns: number;
}

/** One card: how high it is, and where on it each band ends, from its top. */
function portsOf(card: CardBox, bands: readonly Band[], order: string[], scale: number) {
  const partner = (band: Band) => order.indexOf(band.from === card.id ? band.to : band.from);
  const mine = touching(bands, 'damage', card.id).sort((a, b) => partner(a) - partner(b));
  // The party's bands sit above the monsters', on both sides.
  const groups = [true, false]
    .map((party) => mine.filter((band) => band.party === party))
    .filter((group) => group.length);
  const widths = (list: readonly Band[]) => sum(list, (band) => band.value * scale);
  const block = widths(mine) + (groups.length > 1 ? GAP : 0);
  const heals = touching(bands, 'heal', card.id);
  const arcs = widths(heals) + 4 * heals.length;
  const height = Math.max(card.content, block + 2 * PAD, arcs + 2 * PAD + 6, LEAST);

  const at = new Map<Band, number>();
  let y = (height - block) / 2;
  for (const group of groups) {
    for (const band of group) {
      at.set(band, y + (band.value * scale) / 2);
      y += band.value * scale;
    }
    y += GAP;
  }
  // Healing given leaves from the top, healing got arrives at the bottom.
  let top = PAD;
  for (const band of heals.filter((each) => each.from === card.id)) {
    at.set(band, top + (band.value * scale) / 2);
    top += band.value * scale + 4;
  }
  let bottom = height - PAD;
  const got = heals.filter((each) => each.to === card.id).reverse();
  const taken = new Map<Band, number>();
  for (const band of got) {
    taken.set(band, bottom - (band.value * scale) / 2);
    bottom -= band.value * scale + 4;
  }
  return { height, ports: { at, turns: height - 5 } satisfies Ports, taken };
}

const round = (value: number) => Math.round(value * 10) / 10;

/** A point of the curve from one card to the other, `u` of the way along. */
function along(x0: number, y0: number, x1: number, y1: number) {
  const middle = (x0 + x1) / 2;
  return (u: number) => {
    const v = 1 - u;
    return {
      x: v ** 3 * x0 + 3 * v * u * middle + u ** 3 * x1,
      y: y0 * (v ** 3 + 3 * v * v * u) + y1 * (3 * v * u * u + u ** 3),
    };
  };
}

/** The edges the bands run between. */
interface Edges {
  heroes: number;
  monsters: number;
  gutter: number;
}

interface Ends {
  from: number;
  to: number;
}

interface Drawn {
  shape: Shape;
  /** Where its number may stand, the best place first. */
  places: { x: number; y: number }[];
}

function ribbon(band: Band, { from, to }: Ends, edges: Edges, scale: number): Drawn {
  const width = band.value * scale;
  const [x0, x1] = band.party ? [edges.heroes, edges.monsters] : [edges.monsters, edges.heroes];
  const way = band.party ? 1 : -1;
  const end = x1 - way * 6;
  const middle = (x0 + end) / 2;
  const half = width / 2;
  const tip = Math.max(width + 5, 8) / 2;
  const path = [
    `M${x0} ${round(from - half)}`,
    `C${round(middle)} ${round(from - half)} ${round(middle)} ${round(to - half)} ${end} ${round(to - half)}`,
    `L${end} ${round(to + half)}`,
    `C${round(middle)} ${round(to + half)} ${round(middle)} ${round(from + half)} ${x0} ${round(from + half)}Z`,
  ].join('');
  return {
    shape: {
      ...band,
      width,
      path,
      tip: `M${x1 - way * 7} ${round(to - tip)}L${x1} ${round(to)}L${x1 - way * 7} ${round(to + tip)}Z`,
      end: { x: x1, y: to },
    },
    places: [0.5, 0.36, 0.64, 0.24, 0.76].map(along(x0, from, x1, to)),
  };
}

function turnsLine(band: Band, { from, to }: Ends, edges: Edges): Drawn {
  const [x0, x1] = band.party ? [edges.heroes, edges.monsters] : [edges.monsters, edges.heroes];
  const middle = (x0 + x1) / 2;
  const places = [0.5, 0.3, 0.7, 0.2, 0.8]
    .map(along(x0, from, x1, to))
    .flatMap(({ x, y }) => [0, -13, 13].map((shift) => ({ x, y: y + shift })));
  return {
    shape: {
      ...band,
      width: 2,
      path: `M${x0} ${round(from)}C${round(middle)} ${round(from)} ${round(middle)} ${round(to)} ${x1} ${round(to)}`,
      tip: '',
      end: { x: x1, y: to },
    },
    places,
  };
}

/** An arc in its own lane of the gutter, `reach` left of the heroes. */
function arc(band: Band, { from, to }: Ends, edges: Edges, reach: number, scale: number): Drawn {
  const width = band.value * scale;
  const [right, left] = [edges.gutter, edges.gutter - reach];
  const down = to > from ? 6 : -6;
  const tip = Math.max(width + 5, 8) / 2;
  return {
    shape: {
      ...band,
      width,
      path:
        `M${right} ${round(from)}H${round(left + 6)}Q${round(left)} ${round(from)} ${round(left)} ${round(from + down)}` +
        `V${round(to - down)}Q${round(left)} ${round(to)} ${round(left + 6)} ${round(to)}H${right - 6}`,
      tip: `M${right - 7} ${round(to - tip)}L${right} ${round(to)}L${right - 7} ${round(to + tip)}Z`,
      end: { x: right, y: to },
    },
    places: [{ x: left, y: (from + to) / 2 }],
  };
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const meet = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The numbers that find a free place, the first first; the rest are in the words and the table. */
function place(candidates: readonly Drawn[], edges: Edges, height: number, zoom: number): Label[] {
  const taken: Box[] = [];
  return candidates.flatMap(({ shape, places }) => {
    const said = decimal(shape.value);
    const text = shape.kind === 'turns' ? `took ${said} turns` : said;
    const size = { width: (text.length * 6.6 + 10) * zoom, height: 20 * zoom };
    const [from, to] =
      shape.kind === 'heal' ? [0, edges.gutter] : [edges.heroes + 2, edges.monsters - 2];
    for (const spot of places) {
      // Healing's number may move right, so as not to leave the picture.
      const x = shape.kind === 'heal' ? Math.max(spot.x, size.width / 2) : spot.x;
      const box = {
        left: x - size.width / 2,
        right: x + size.width / 2,
        top: spot.y - size.height / 2,
        bottom: spot.y + size.height / 2,
      };
      const inside = box.left >= from && box.right <= to && box.top >= 0 && box.bottom <= height;
      if (inside && !taken.some((other) => meet(box, other))) {
        taken.push(box);
        return [{ x: round(x), y: round(spot.y), text, ...size }];
      }
    }
    return [];
  });
}

/** What gets a number: with a card chosen its own bands, else the largest of each kind. */
function labelled(drawn: readonly Drawn[], selected: string | null): Drawn[] {
  const byValue = [...drawn].sort((a, b) => b.shape.value - a.shape.value);
  if (selected) {
    return byValue.filter(({ shape }) => shape.from === selected || shape.to === selected);
  }
  const top = new Set([
    ...byValue.filter(({ shape }) => shape.kind === 'damage').slice(0, 3),
    ...byValue.filter(({ shape }) => shape.kind === 'turns').slice(0, 1),
    ...byValue.filter(({ shape }) => shape.kind === 'heal' && shape.width >= 6),
  ]);
  return byValue.filter((each) => top.has(each));
}

/** The order the shapes are painted in: what is painted later lies on top. */
const layer = ({ shape }: Drawn) =>
  ({ damage: shape.party ? 1 : 0, heal: 2, turns: 3 })[shape.kind];

export function drawFlows(
  cards: readonly CardBox[],
  all: readonly Band[],
  room: Room,
  show: Show,
  selected: string | null,
): Drawing & Columns {
  const order = cards.map((card) => card.id);
  const cols = columns(all, order, room);
  const bands = all.filter((band) => visible(band, cols.scale));
  const measured = cards.map((card) => ({ card, ...portsOf(card, bands, order, cols.scale) }));
  const columnHeight = (hero: boolean) => {
    const column = measured.filter((each) => each.card.hero === hero);
    return column.reduce((total, each) => total + each.height + BETWEEN, -BETWEEN);
  };
  const height = Math.max(columnHeight(true), columnHeight(false), 0);
  // The shorter column stands in the middle.
  const next = new Map([true, false].map((hero) => [hero, (height - columnHeight(hero)) / 2]));
  const placed = measured.map((each) => {
    const { hero, id } = each.card;
    const y = next.get(hero)!;
    next.set(hero, y + each.height + BETWEEN);
    const x = hero ? cols.gutter : room.width - cols.cardWidth;
    return { ...each, box: { id, x, y, width: cols.cardWidth, height: each.height } };
  });
  const on = new Map(placed.map((each) => [each.box.id, each]));
  const edges = {
    heroes: round(cols.gutter + cols.cardWidth),
    monsters: round(room.width - cols.cardWidth),
    gutter: round(cols.gutter),
  };
  const port = (id: string, band: Band, got = false) => {
    const card = on.get(id)!;
    return card.box.y + (got ? card.taken : card.ports.at).get(band)!;
  };

  // The shortest arc runs innermost.
  const heals = bands.filter((band) => band.kind === 'heal' && shown(show, band.party));
  const span = (band: Band) => Math.abs(on.get(band.from)!.box.y - on.get(band.to)!.box.y);
  const lanes = [...heals].sort((a, b) => span(a) - span(b) || b.value - a.value);
  const half = (value: number) => (value * cols.scale) / 2;
  const inner = 9 + half(lanes[0]?.value ?? 0);
  // Room for the widest arc in the outermost lane too.
  const widest = half(Math.max(0, ...lanes.map((band) => band.value)));
  const spread = Math.max(0, cols.gutter - 3 - inner - widest);

  const drawn = bands
    .filter((band) => shown(show, band.party))
    .map((band) => {
      if (band.kind === 'heal') {
        const lane = lanes.indexOf(band);
        const reach = inner + (spread * lane) / Math.max(1, lanes.length - 1);
        const ends = { from: port(band.from, band), to: port(band.to, band, true) };
        return arc(band, ends, edges, reach, cols.scale);
      }
      if (band.kind === 'turns') {
        const at = (id: string) => on.get(id)!.box.y + on.get(id)!.ports.turns;
        return turnsLine(band, { from: at(band.from), to: at(band.to) }, edges);
      }
      const ends = { from: port(band.from, band), to: port(band.to, band) };
      return ribbon(band, ends, edges, cols.scale);
    })
    .sort((a, b) => layer(a) - layer(b) || b.shape.value - a.shape.value);

  return {
    ...cols,
    height,
    cards: placed.map((each) => each.box),
    shapes: drawn.map(({ shape }) => shape),
    labels: place(labelled(drawn, selected), edges, height, room.zoom),
  };
}
