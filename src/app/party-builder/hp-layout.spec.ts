import { describe, expect, it } from 'vitest';
import { NARROWEST, chartOf } from './hp-layout';

const line = (at: number[], end: string) => ({ at, end });
const party = line([1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2], 'Party 20%');
const monsters = line([1, 0.7, 0.5, 0.3, 0.2, 0.1, 0.05, 0.02, 0], 'Monsters 0%');

describe('chartOf', () => {
  it('puts the start on the left and the top, and the last round on the right', () => {
    const chart = chartOf([party, monsters], 400, 1);
    const [first, second] = chart.lines;
    expect(first.points[0]).toEqual({ x: chart.left, y: 12 });
    expect(first.points.at(-1)!.x).toBeCloseTo(chart.right);
    expect(second.points.at(-1)!.y).toBe(chart.bottom);
    expect(first.path).toMatch(/^M44\.0 12\.0L/);
    expect(chart.grid.map((each) => each.text)).toEqual(['0%', '50%', '100%']);
    expect(chart.grid[1].y).toBe((12 + chart.bottom) / 2);
  });

  it('leaves room for its widest share, whatever the size of the text', () => {
    // A share ends 6 px left of the lines; "100%" was measured as 35 px of the page's font.
    for (const zoom of [1, 2]) {
      expect(chartOf([party, monsters], 400 * zoom, zoom).left - 6).toBeGreaterThanOrEqual(
        35 * zoom,
      );
    }
  });

  it('is as wide as its room, within bounds', () => {
    expect(chartOf([party, monsters], 400, 1).width).toBe(400);
    expect(chartOf([party, monsters], 900, 1).width).toBe(520);
    expect(chartOf([party, monsters], 900, 2).width).toBe(900);
    expect(chartOf([party, monsters], 100, 1).width).toBe(NARROWEST);
    expect(chartOf([party, monsters], 400, 2).height).toBe(340);
  });

  it('numbers every round where they fit, and fewer where they do not', () => {
    const texts = (width: number, zoom = 1) =>
      chartOf([party, monsters], width, zoom).ticks.map((tick) => tick.text);
    // The first round stands too close to "Start" to be numbered.
    expect(texts(400)).toEqual(['Start', '2', '3', '4', '5', '6', '7', '8']);
    expect(texts(300)).toEqual(['Start', '2', '4', '6', '8']);
    for (const [width, zoom] of [
      [200, 1],
      [250, 2],
      [520, 1],
    ]) {
      const { ticks } = chartOf([party, monsters], width, zoom);
      ticks.slice(1).forEach((tick, i) => {
        expect(tick.x - ticks[i].x).toBeGreaterThanOrEqual((i ? 26 : 36) * zoom);
      });
    }
  });

  it('names the lines beside their ends, never one on the other', () => {
    const same = line([1, 0.5], 'Party 50%');
    const chart = chartOf([same, line([1, 0.5], 'Monsters 50%')], 400, 1);
    const [first, second] = chart.ends!;
    expect(Math.abs(first.y - second.y)).toBeCloseTo(15);
    expect(first.x).toBe(chart.right + 10);
    // Room for the longer name.
    expect(chart.width - first.x).toBeGreaterThanOrEqual('Monsters 50%'.length * 7);
    const far = chartOf([party, monsters], 400, 1);
    expect(far.ends!.map((end) => end.text)).toEqual(['Party 20%', 'Monsters 0%']);
    expect(far.ends![0].y).toBeLessThan(far.ends![1].y);
    // The higher line keeps its name on top where they are close.
    const near = chartOf([line([1, 0.4], 'a'), line([1, 0.41], 'b')], 400, 1).ends!;
    expect(near[1].y).toBeLessThan(near[0].y);
  });

  it('leaves the names out, and draws to the edge, where there is no room beside', () => {
    const chart = chartOf([party, monsters], 220, 1);
    expect(chart.ends).toBeNull();
    expect(chart.right).toBe(210);
    expect(chartOf([party, monsters], 320, 2).ends).toBeNull();
  });
});
