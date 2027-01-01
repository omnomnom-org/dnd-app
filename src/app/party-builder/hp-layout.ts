/** The numbers of one picture of Hit Points, round by round, put to their places. */

export interface Line {
  /** Shares of the side's Hit Points, from 0 to 1: the start, then each round. */
  at: number[];
  /** What the end of the line is called. */
  end: string;
}

export interface Drawn {
  path: string;
  points: { x: number; y: number }[];
}

export interface Chart {
  width: number;
  height: number;
  /** Where the lines are drawn. */
  left: number;
  right: number;
  bottom: number;
  grid: { y: number; text: string }[];
  ticks: { x: number; text: string }[];
  lines: Drawn[];
  /** The name at the end of each line; `null` where there is no room beside the picture. */
  ends: { x: number; y: number; text: string }[] | null;
}

/** The least width a picture is drawn for; a narrower one is scaled down. */
export const NARROWEST = 200;
const WIDEST = 520;
/** A letter of the picture's small text, with some to spare. */
const LETTER = 7;

/** Two names at the same height are moved apart, the higher one up. */
function apart(a: number, b: number, least: number): [number, number] {
  if (Math.abs(a - b) >= least) return [a, b];
  const middle = (a + b) / 2;
  const up = a <= b ? -least / 2 : least / 2;
  return [middle + up, middle - up];
}

export function chartOf(lines: readonly [Line, Line], width: number, zoom: number): Chart {
  const rounds = lines[0].at.length - 1;
  const total = Math.max(NARROWEST, Math.min(width, WIDEST * zoom));
  const height = 170 * zoom;
  // "100%" stands left of the lines, and in the page's font it is 35 px wide.
  const left = 44 * zoom;
  const beside = (Math.max(...lines.map((line) => line.end.length)) * LETTER + 14) * zoom;
  const named = total - left - beside >= 110 * zoom;
  const right = total - (named ? beside : 10 * zoom);
  const top = 12 * zoom;
  const bottom = height - 38 * zoom;
  const x = (round: number) => left + ((right - left) * round) / rounds;
  const y = (share: number) => top + (bottom - top) * (1 - share);

  const step = Math.max(1, Math.ceil((26 * zoom * rounds) / (right - left)));
  const ticks = [{ x: left, text: 'Start' }];
  for (let round = step; round <= rounds; round += step) {
    // "Start" runs to the right of the first point.
    if (x(round) - left >= 36 * zoom) ticks.push({ x: x(round), text: String(round) });
  }

  const drawn = lines.map((line) => {
    const points = line.at.map((share, round) => ({ x: x(round), y: y(share) }));
    const path = points
      .map((point, i) => `${i ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
      .join('');
    return { path, points };
  });

  const [first, second] = apart(
    y(lines[0].at[rounds]) + 4 * zoom,
    y(lines[1].at[rounds]) + 4 * zoom,
    15 * zoom,
  );
  const ends = [first, second].map((at, i) => ({
    x: right + 10 * zoom,
    y: at,
    text: lines[i].end,
  }));

  return {
    width: total,
    height,
    left,
    right,
    bottom,
    grid: [0, 0.5, 1].map((share) => ({ y: y(share), text: `${share * 100}%` })),
    ticks,
    lines: drawn,
    ends: named ? ends : null,
  };
}
