import type { Moon, Strip } from '../lib/types';
import { angle, bands, INKS, ORDER } from './inks';

export type Looking = 'left' | 'right';

/** Values between the columns, along a curve that does not overshoot. */
export function between(all: number[], f: number): number {
  const x = Math.max(0, Math.min(1, f)) * (all.length - 1);
  const i = Math.min(all.length - 2, Math.floor(x));
  const [a, b, t] = [all[i]!, all[i + 1]!, x - i];
  const slope = (l: number, m: number, r: number) => ((m - l) * (r - m) <= 0 ? 0 : (r - l) / 2);
  const [p, q] = [slope(all[i - 1] ?? a, a, b), slope(a, b, all[i + 2] ?? b)];
  return a + (b - a) * t * t * (3 - 2 * t) + p * t * (1 - t) ** 2 + q * t * t * (t - 1);
}

/** Angles go round: from 170 to -170 it is twenty degrees and not 340. */
export function turning(all: number[], f: number): number {
  const x = Math.max(0, Math.min(1, f)) * (all.length - 1);
  const i = Math.min(all.length - 2, Math.floor(x));
  const step = ((((all[i + 1]! - all[i]!) % 360) + 540) % 360) - 180;
  return all[i]! + step * (x - i);
}

/** Chance that is the same for the same flight. */
function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const seedOf = (text: string) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

/** Degrees of sky from the horizon to the top of the picture. */
const HIGH = 38;

export interface PrintOptions {
  looking: Looking;
  seed?: number;
  /** Height of the ground, as a part of the picture. */
  ground?: number;
  moon?: Moon | null;
  /** From and until, in seconds, to place the moon. */
  span?: [number, number];
  /** Size of the sun in pixels. */
  sun?: number;
}

/** Draws the sky of a whole flight: time from left to right, height above the horizon from bottom to top. */
export function drawPrint(g: CanvasRenderingContext2D, w: number, h: number, strip: Strip, o: PrintOptions) {
  const base = h * (1 - (o.ground ?? 0.14));
  const step = Math.max(1, Math.min(4, w / 260));
  const columns: { x: number; tops: number[]; sun: number; off: number }[] = [];
  for (let x = 0; x <= w + step; x += step) {
    const f = Math.min(1, x / w);
    const sun = between(strip.sun, f) / 10;
    const off = angle(turning(strip.side, f), o.looking);
    columns.push({ x, tops: bands(sun, off), sun, off });
  }
  g.fillStyle = INKS.night;
  g.fillRect(0, 0, w, h);
  // From the top down: every ink covers the one above it, as on a printing press.
  for (let ink = ORDER.length - 2; ink >= 0; ink--) {
    g.beginPath();
    g.moveTo(0, base);
    for (const c of columns) g.lineTo(c.x, base - c.tops[ink]! * base);
    g.lineTo(w, base);
    g.closePath();
    g.fillStyle = ORDER[ink]!;
    g.fill();
  }

  const chance = dice(o.seed ?? 1);
  // Stars, where it is dark enough.
  const stars = Math.round((w * h) / 1500);
  for (let i = 0; i < stars; i++) {
    const [x, y, size] = [chance() * w, chance() ** 1.3 * base * 0.94, chance()];
    const c = columns[Math.min(columns.length - 1, Math.round(x / step))]!;
    if (c.sun > -9 || (base - y) / base < c.tops[10]! * 0.9) continue;
    g.fillStyle = size > 0.86 ? '#ffffff' : '#8f9bd6';
    const s = size > 0.86 ? 1.6 : 1;
    g.fillRect(x, y, s, s);
  }

  // The moon stands still for a picture that takes hours, so it is drawn once, in the middle of its time.
  if (o.moon && o.span && o.moon.side === o.looking && h > 60) {
    const x = (((o.moon.from + o.moon.until) / 2 - o.span[0]) / (o.span[1] - o.span[0])) * w;
    const r = Math.max(4, Math.min(16, h * 0.05));
    g.fillStyle = INKS.straw;
    g.beginPath();
    g.arc(x, base * 0.3, r, 0, 7);
    g.fill();
    const shadow = (o.moon.lit / 100) * 2 * r;
    if (o.moon.lit < 97) {
      g.fillStyle = INKS.night;
      g.beginPath();
      g.arc(x - shadow, base * 0.3 - r * 0.12, r * 1.04, 0, 7);
      g.fill();
    }
  }

  // The sun, photographed again and again on the same plate.
  const r = o.sun ?? Math.max(2, Math.min(9, h * 0.035));
  let last = -Infinity;
  for (const c of columns) {
    if (c.off > 62 || c.sun < -1.5 || c.sun > HIGH - 3 || c.x - last < r * 3.4) continue;
    last = c.x;
    const y = base - (c.sun / HIGH) * base;
    g.save();
    g.beginPath();
    g.rect(0, 0, w, base);
    g.clip();
    g.fillStyle = c.sun < 7 ? '#fff1c4' : '#fffaf0';
    g.beginPath();
    g.arc(c.x, y, r, 0, 7);
    g.fill();
    g.restore();
  }

  drawGround(g, w, h, base, strip, o.seed ?? 1);
}

/** Hills where there is land, a calm line where there is water. */
function drawGround(g: CanvasRenderingContext2D, w: number, h: number, base: number, strip: Strip, seed: number) {
  const chance = dice(seed ^ 0x5bd1e995);
  const waves = Array.from({ length: 5 }, () => [chance() * 6.28, 0.5 + chance()] as const);
  const deep = h - base;
  const hill = (x: number) =>
    waves.reduce((sum, [phase, k], i) => sum + Math.sin((x / w) * 34 * k * (1 + i * 0.9) + phase) / (1 + i * 0.75), 0) * 0.22 +
    0.6;
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w + 2; x += 2) {
    const land = between(strip.land, x / w);
    g.lineTo(x, base - Math.max(0, hill(x)) * land * deep * 0.85);
  }
  g.lineTo(w, h);
  g.closePath();
  g.fillStyle = INKS.night;
  g.fill();
  // Light on the water.
  g.fillStyle = INKS.deep;
  for (let x = 0; x < w; x += 9) {
    if (between(strip.land, x / w) > 0.2) continue;
    const y = base + 2 + chance() * Math.max(1, deep * 0.55);
    g.fillRect(x, y, 4 + chance() * 12, 1);
  }
  // Lamps.
  for (let i = 0; i < w / 5; i++) {
    const x = chance() * w;
    const f = x / w;
    if (between(strip.land, f) < 0.8 || between(strip.sun, f) > -40 || chance() < 0.55) continue;
    g.fillStyle = INKS.amber;
    g.fillRect(x, base + chance() * deep * 0.6, 1.2, 1.2);
  }
}
