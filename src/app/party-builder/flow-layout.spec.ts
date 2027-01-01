import { describe, expect, it } from 'vitest';
import { BIG_500 } from '../core/party/party-flows.fixture';
import { readStory } from '../core/party/party-story';
import { CardBox, Drawing, LEAST, Room, columns, drawFlows } from './flow-layout';
import { Band, Show, bandsOf } from './flow-words';
import { KINDS_DRAWN, castOf, decimal } from './story-say';
import { tellStory } from './story-words';

/** The same numbers on every run. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}

function madeUp(seed: number) {
  const next = random(seed * 7919 + 1);
  const heroes = 1 + next(6);
  const kinds = 1 + next(next(2) ? 3 : KINDS_DRAWN);
  const cards: CardBox[] = [
    ...Array.from({ length: heroes }, (_, i) => ({ id: `h${i}`, hero: true })),
    ...Array.from({ length: kinds }, (_, i) => ({ id: `m${i}`, hero: false })),
  ].map((card) => ({ ...card, content: 30 + next(90) }));
  const bands: Band[] = [];
  // Sizes from a hair to the whole fight.
  const value = () => [0.01, 0.3, 2, 9, 40, 200][next(6)] * (1 + next(20) / 10);
  const add = (from: CardBox, to: CardBox, kind: Band['kind'], often: number) => {
    if (next(10) < often) {
      const amount = kind === 'turns' ? value() / 20 : value();
      bands.push({
        from: from.id,
        to: to.id,
        kind,
        party: from.hero,
        value: amount,
        zero: 0,
      });
    }
  };
  for (const a of cards) {
    for (const b of cards) {
      if (a.hero !== b.hero) {
        add(a, b, 'damage', 7);
        add(a, b, 'turns', 1);
      } else if (a.hero && a !== b) add(a, b, 'heal', 2);
    }
  }
  const room: Room = { width: [250, 288, 358, 520, 700, 1150][next(6)], zoom: next(5) ? 1 : 2 };
  const selected = next(3) ? null : cards[next(cards.length)].id;
  return { cards, bands, room, selected };
}

const STORIES = Array.from({ length: 200 }, (_, seed) => {
  const story = madeUp(seed);
  const drawing = drawFlows(story.cards, story.bands, story.room, 'all', story.selected);
  return { seed, ...story, drawing };
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const cardBox = ({ x, y, width, height }: Drawing['cards'][number]): Box => ({
  left: x,
  right: x + width,
  top: y,
  bottom: y + height,
});

const labelBox = ({ x, y, width, height }: Drawing['labels'][number]): Box => ({
  left: x - width / 2,
  right: x + width / 2,
  top: y - height / 2,
  bottom: y + height / 2,
});

/** By more than what rounding to a tenth of a pixel makes. */
const overlap = (a: Box, b: Box) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.2 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.2;

const pairs = <T>(list: readonly T[]) =>
  list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b] as const));

const inside = (box: Box, width: number, height: number) =>
  box.left >= -0.2 && box.top >= -0.2 && box.right <= width + 0.2 && box.bottom <= height + 0.2;

/** Where a shape starts, as its path says it, about the middle of the band. */
function start(shape: Drawing['shapes'][number]): { x: number; y: number } {
  const [x, y] = shape.path.slice(1).split(/[ CHQ]/);
  return { x: Number(x), y: Number(y) + (shape.kind === 'damage' ? shape.width / 2 : 0) };
}

describe('drawFlows, for 200 made-up stories', () => {
  it('lays no card on another, each at least as large as its words and as a finger', () => {
    for (const { seed, cards, room, drawing } of STORIES) {
      const boxes = drawing.cards.map(cardBox);
      expect(
        pairs(boxes).filter(([a, b]) => overlap(a, b)),
        `story ${seed}`,
      ).toEqual([]);
      expect(boxes.filter((box) => !inside(box, room.width, drawing.height))).toEqual([]);
      for (const [i, card] of drawing.cards.entries()) {
        expect(card.height, `story ${seed}`).toBeGreaterThanOrEqual(cards[i].content);
        expect(card.height).toBeGreaterThanOrEqual(LEAST);
      }
    }
  });

  it('lays no number on another or on a card, and none outside the picture', () => {
    let said = 0;
    for (const { seed, room, drawing } of STORIES) {
      const labels = drawing.labels.map(labelBox);
      const cards = drawing.cards.map(cardBox);
      said += labels.length;
      expect(
        pairs(labels).filter(([a, b]) => overlap(a, b)),
        `story ${seed}`,
      ).toEqual([]);
      expect(
        labels.filter((label) => cards.some((card) => overlap(label, card))),
        `story ${seed}`,
      ).toEqual([]);
      expect(
        labels.filter((label) => !inside(label, room.width, drawing.height)),
        `story ${seed}`,
      ).toEqual([]);
    }
    expect(said).toBeGreaterThan(200);
  });

  it('draws every band as wide as its sum at the one scale, and none under a pixel', () => {
    for (const { seed, bands, drawing } of STORIES) {
      const { scale } = drawing;
      expect(scale).toBeGreaterThan(0);
      const drawn = bands.filter((band) =>
        band.kind === 'turns' ? band.value >= 0.25 : band.value * scale >= 1,
      );
      expect(drawing.shapes, `story ${seed}`).toHaveLength(drawn.length);
      for (const shape of drawing.shapes) {
        expect(shape.width).toBe(shape.kind === 'turns' ? 2 : shape.value * scale);
      }
    }
  });

  it('lets no two bands share a place on a card’s edge, and none leave it', () => {
    for (const { seed, drawing } of STORIES) {
      const ends = drawing.shapes
        .filter((shape) => shape.kind !== 'turns')
        .flatMap((shape) =>
          [
            { id: shape.from, at: start(shape).y },
            { id: shape.to, at: shape.end.y },
          ].map((end) => ({
            ...end,
            kind: shape.kind,
            top: end.at - shape.width / 2,
            bottom: end.at + shape.width / 2,
          })),
        );
      for (const card of drawing.cards) {
        for (const kind of ['damage', 'heal']) {
          const here = ends.filter((end) => end.id === card.id && end.kind === kind);
          for (const end of here) {
            expect(end.top, `story ${seed}`).toBeGreaterThanOrEqual(card.y - 0.2);
            expect(end.bottom, `story ${seed}`).toBeLessThanOrEqual(card.y + card.height + 0.2);
          }
          expect(
            pairs(here).filter(
              ([a, b]) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.2,
            ),
            `story ${seed}, ${kind}`,
          ).toEqual([]);
        }
      }
    }
  });

  it('keeps the arcs of healing left of the heroes and inside the picture', () => {
    let arcs = 0;
    for (const { seed, drawing } of STORIES) {
      for (const shape of drawing.shapes.filter((each) => each.kind === 'heal')) {
        arcs++;
        const lane = Number(/Q([\d.-]+) /.exec(shape.path)![1]);
        expect(lane - shape.width / 2, `story ${seed}`).toBeGreaterThanOrEqual(-0.2);
        expect(lane).toBeLessThan(drawing.gutter);
        expect(start(shape).x).toBeCloseTo(drawing.gutter, 0);
      }
    }
    expect(arcs).toBeGreaterThan(100);
  });

  it('gives the same picture for the same story', () => {
    const { cards, bands, room, drawing } = STORIES[7];
    expect(drawFlows(cards, bands, room, 'all', STORIES[7].selected)).toEqual(drawing);
  });
});

describe('drawFlows, for a fight of six against thirteen', () => {
  const big = readStory(BIG_500, 500, 474)!;
  const told = tellStory(big, 500, 6, [
    { slug: 'hill-giant', name: 'Hill Giant', count: 3 },
    { slug: 'ogre', name: 'Ogre', count: 4 },
    { slug: 'worg', name: 'Worg', count: 6 },
  ])!;
  const heroes = ['Ash', 'Bo', 'Cy', 'Di', 'Ed', 'Fay'].map((name) => ({
    name,
    className: 'Fighter',
    level: 5,
    standing: 1,
    alive: 1,
  }));
  const cast = castOf(told, heroes, big.flows!)!;
  const bands = bandsOf(cast, big.flows!.links);
  const cards = cast.cards.map(({ id, hero }) => ({ id, hero, content: 52 }));
  const draw = (show: Show, selected: string | null = null, width = 900) =>
    drawFlows(cards, bands, { width, zoom: 1 }, show, selected);

  it('shows one side’s doing on request, with the cards where they were', () => {
    const [all, party, monsters] = (['all', 'party', 'monsters'] as const).map((show) =>
      draw(show),
    );
    expect(party.shapes.every((shape) => shape.party)).toBe(true);
    expect(monsters.shapes.some((shape) => shape.party)).toBe(false);
    expect(party.shapes.length + monsters.shapes.length).toBe(all.shapes.length);
    expect([party.cards, party.scale]).toEqual([all.cards, all.scale]);
  });

  it('numbers the three widest bands, or all bands of the chosen card', () => {
    const all = draw('all');
    const widest = all.shapes
      .filter((shape) => shape.kind === 'damage')
      .sort((a, b) => b.value - a.value)
      .slice(0, 3);
    for (const shape of widest) {
      expect(all.labels.map((label) => label.text)).toContain(decimal(shape.value));
    }
    const turns = all.shapes.filter((shape) => shape.kind === 'turns').map((shape) => shape.value);
    expect(all.labels.map((label) => label.text)).toContain(
      `${decimal(Math.max(...turns))} turns lost`,
    );
    const chosen = draw('all', 'worg', 1150);
    const mine = chosen.shapes.filter((shape) => [shape.from, shape.to].includes('worg'));
    expect(chosen.labels.length).toBeGreaterThan(widest.length);
    expect(chosen.labels.length).toBeLessThanOrEqual(mine.length);
  });

  it('paints healing above the party’s bands, and those above the monsters’', () => {
    const kinds = draw('all').shapes.map((shape) =>
      shape.kind === 'damage' ? `damage ${shape.party}` : shape.kind,
    );
    expect(kinds).toEqual(
      [...kinds].sort(
        (a, b) =>
          ['damage false', 'damage true', 'heal', 'turns'].indexOf(a) -
          ['damage false', 'damage true', 'heal', 'turns'].indexOf(b),
      ),
    );
    expect(new Set(kinds).size).toBeGreaterThan(2);
  });

  it('keeps cards wide enough for their words, and room between them for the bands', () => {
    for (const width of [250, 288, 358, 700, 1150]) {
      const names = cards.map((card) => card.id);
      const { cardWidth, gutter } = columns(bands, names, { width, zoom: 1 });
      // The narrowest panel there is, on a 320 px screen, is just under 288.
      expect(cardWidth).toBeGreaterThanOrEqual(width < 288 ? 88 : 92);
      expect(width - gutter - 2 * cardWidth).toBeGreaterThanOrEqual(24);
    }
  });
});
