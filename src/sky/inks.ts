// The sky as a silkscreen print: twelve flat inks, one above the other, and nothing in between. How high each of them
// reaches depends only on how high the sun stands and whether one looks towards it or away from it.

export const INKS = {
  ember: '#d9483a',
  orange: '#f98039',
  amber: '#ffb93e',
  straw: '#fde09a',
  rose: '#edb9b6',
  mist: '#d5e3ec',
  pale: '#a3c8ec',
  sky: '#69a0e2',
  blue: '#3b6fcb',
  deep: '#26419a',
  indigo: '#182260',
  night: '#0a0f2c',
} as const;
export const ORDER = Object.values(INKS);

/** Height of the sun, then where each ink ends, from the horizon upwards. 1 is the top of the picture. */
type Row = [sun: number, ...tops: number[]];
const TOWARDS: Row[] = [
  [-19, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.19],
  [-15, 0, 0, 0, 0, 0, 0, 0, 0, 0.02, 0.09, 0.32],
  [-11, 0.012, 0.028, 0.045, 0.058, 0.07, 0.085, 0.105, 0.14, 0.21, 0.35, 0.6],
  [-7.5, 0.04, 0.085, 0.13, 0.165, 0.19, 0.22, 0.26, 0.33, 0.46, 0.66, 0.95],
  [-4, 0.07, 0.155, 0.24, 0.305, 0.345, 0.39, 0.46, 0.57, 0.75, 0.97, 1.25],
  [-1, 0.075, 0.2, 0.33, 0.43, 0.48, 0.54, 0.63, 0.76, 0.97, 1.22, 1.45],
  [2, 0.02, 0.12, 0.27, 0.42, 0.47, 0.55, 0.67, 0.84, 1.08, 1.32, 1.5],
  [6, 0, 0.035, 0.14, 0.31, 0.35, 0.47, 0.63, 0.84, 1.12, 1.4, 1.6],
  [12, 0, 0, 0.03, 0.13, 0.15, 0.32, 0.53, 0.79, 1.1, 1.4, 1.6],
  [24, 0, 0, 0, 0, 0, 0.18, 0.41, 0.72, 1.08, 1.4, 1.6],
  [60, 0, 0, 0, 0, 0, 0.12, 0.33, 0.63, 1.02, 1.4, 1.6],
];
/** Away from the sun the evening is quieter: the shadow of the earth rises, with a rose belt above it. */
const AWAY: Row[] = [
  [-19, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.17],
  [-15, 0, 0, 0, 0, 0, 0, 0, 0, 0.01, 0.07, 0.29],
  [-11, 0, 0, 0, 0, 0, 0.015, 0.035, 0.07, 0.15, 0.31, 0.58],
  [-7.5, 0, 0, 0, 0, 0.025, 0.06, 0.11, 0.2, 0.36, 0.6, 0.92],
  [-4, 0, 0, 0, 0, 0.13, 0.18, 0.26, 0.39, 0.61, 0.89, 1.2],
  [-1, 0, 0, 0, 0.03, 0.23, 0.31, 0.41, 0.56, 0.82, 1.12, 1.4],
  [2, 0, 0, 0, 0.08, 0.26, 0.38, 0.51, 0.69, 0.98, 1.27, 1.5],
  [6, 0, 0, 0, 0.06, 0.16, 0.34, 0.51, 0.74, 1.05, 1.35, 1.6],
  [12, 0, 0, 0, 0, 0.02, 0.25, 0.46, 0.75, 1.08, 1.4, 1.6],
  [24, 0, 0, 0, 0, 0, 0.18, 0.41, 0.72, 1.08, 1.4, 1.6],
  [60, 0, 0, 0, 0, 0, 0.12, 0.33, 0.63, 1.02, 1.4, 1.6],
];

/** From which height of the sun on, in tenths of a degree, which ink fills most of the sky. */
const FILLS: [from: number, ink: string][] = [
  [190, INKS.sky],
  [130, INKS.pale],
  [85, INKS.mist],
  [45, INKS.straw],
  [12, INKS.amber],
  [-15, INKS.orange],
  [-40, INKS.ember],
  [-75, INKS.deep],
  [-125, INKS.indigo],
  [-901, INKS.night],
];
/** A sky so thin that only one ink fits into it at a time: which one, and from where to where. */
export function thread(sun: number[]): { ink: string; from: number; to: number }[] {
  const all: { ink: string; from: number; to: number }[] = [];
  const steps = (sun.length - 1) * 8;
  for (let i = 0; i <= steps; i++) {
    const [k, part] = [Math.min(Math.floor(i / 8), sun.length - 2), (i % 8) / 8 || Number(i === steps)];
    const height = sun[k]! + (sun[k + 1]! - sun[k]!) * part;
    const ink = FILLS.find(([from]) => height >= from)![1];
    if (all.at(-1)?.ink !== ink) all.push({ ink, from: i / steps, to: 1 });
    const before = all.at(-2);
    if (before) before.to = all.at(-1)!.from;
  }
  return all;
}

const smooth = (f: number) => f * f * (3 - 2 * f);

/** Slopes at the knots, so that the edge of an ink is a curve without corners that never overshoots. */
function slopes(rows: Row[]): number[][] {
  const rise = (i: number, k: number) => (rows[i + 1]![k]! - rows[i]![k]!) / (rows[i + 1]![0] - rows[i]![0]);
  return rows.map((row, i) =>
    row.map((_, k) => {
      if (k === 0 || i === 0 || i === rows.length - 1) return 0;
      const [a, b] = [rise(i - 1, k), rise(i, k)];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    }),
  );
}
const steep = new Map([TOWARDS, AWAY].map((rows) => [rows, slopes(rows)] as const));

function at(rows: Row[], sun: number): number[] {
  const last = rows.length - 1;
  if (sun <= rows[0]![0]) return rows[0]!.slice(1);
  if (sun >= rows[last]![0]) return rows[last]!.slice(1);
  const i = rows.findIndex((r) => r[0] > sun) - 1;
  const [a, b, d] = [rows[i]!, rows[i + 1]!, steep.get(rows)!];
  const [wide, t] = [b[0] - a[0], (sun - a[0]) / (b[0] - a[0])];
  const [h1, h2] = [t * t * (3 - 2 * t), t * (1 - t) ** 2 * wide];
  const h3 = t * t * (t - 1) * wide;
  return a.slice(1).map((v, k) => v + (b[k + 1]! - v) * h1 + h2 * d[i]![k + 1]! + h3 * d[i + 1]![k + 1]!);
}

/** Where each ink ends. `side` is the angle between the sun and the direction in which one looks, in degrees. */
export function bands(sun: number, side: number): number[] {
  const towards = smooth((1 + Math.cos((side * Math.PI) / 180)) / 2);
  const [a, b] = [at(AWAY, sun), at(TOWARDS, sun)];
  return a.map((v, i) => v + (b[i]! - v) * towards);
}

/** The angle between the sun and a window. */
export function angle(sunSide: number, window: 'left' | 'right'): number {
  const d = Math.abs(((((sunSide - (window === 'right' ? 90 : -90) + 180) % 360) + 360) % 360) - 180);
  return d;
}
