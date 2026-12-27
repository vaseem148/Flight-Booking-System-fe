import type { Strip } from '../lib/types';
import { angle, bands, INKS, ORDER } from './inks';
import { between, turning, type Looking } from './print';

const HIGH = 34;

const TAIL = [INKS.night, INKS.deep, INKS.sky, INKS.straw, INKS.orange, INKS.ember];

/** What somebody sees who looks out of one window at one moment. */
export function drawWindow(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  strip: Strip,
  o: { looking: Looking; at: number; wing: boolean; seed: number },
) {
  const sun = between(strip.sun, o.at) / 10;
  const rel = turning(strip.side, o.at);
  const base = h * 0.8;
  const ends = bands(sun, angle(rel, o.looking));
  g.fillStyle = INKS.night;
  g.fillRect(0, 0, w, h);
  for (let ink = ORDER.length - 2; ink >= 0; ink--) {
    const y = base - Math.min(1.2, ends[ink]!) * base;
    g.fillStyle = ORDER[ink]!;
    g.fillRect(0, y, w, base - y + 1);
  }
  if (sun < -9) {
    let s = o.seed;
    const next = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296) % 1;
    for (let i = 0; i < 46; i++) {
      const [x, y] = [next() * w, next() * base * 0.92];
      if ((base - y) / base < ends[10]! * 0.9) continue;
      g.fillStyle = i % 6 ? '#8f9bd6' : '#fff';
      g.fillRect(x, y, 1.6, 1.6);
    }
  }
  // Looking out to the right, the nose of the aircraft is on the left hand.
  const middle = o.looking === 'right' ? 90 : -90;
  const off = ((((rel - middle) % 360) + 540) % 360) - 180;
  if (Math.abs(off) < 48 && sun > -2 && sun < HIGH) {
    g.save();
    g.beginPath();
    g.rect(0, 0, w, base);
    g.clip();
    g.fillStyle = sun < 7 ? '#fff1c4' : '#fffaf0';
    g.beginPath();
    g.arc(w / 2 + (off / 48) * w * 0.62, base - (sun / HIGH) * base, w * 0.062, 0, 7);
    g.fill();
    g.restore();
  }
  ground(g, w, h, base, strip, o);
  if (o.wing) wing(g, w, h, o.looking);
}

function ground(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  base: number,
  strip: Strip,
  o: { at: number; looking: Looking; seed: number },
) {
  const land = between(strip.land, o.at);
  g.fillStyle = INKS.night;
  g.fillRect(0, base, w, h - base);
  // The land goes by, towards the tail.
  const way = o.at * 90 * (o.looking === 'right' ? 1 : -1) + (o.seed % 97);
  if (land > 0.02) {
    g.beginPath();
    g.moveTo(0, base + 1);
    for (let x = 0; x <= w; x += 2) {
      const t = (x / w) * 3 + way;
      const hill = 0.55 + 0.3 * Math.sin(t * 1.7) + 0.2 * Math.sin(t * 3.1 + 1) + 0.12 * Math.sin(t * 6.3 + 2);
      g.lineTo(x, base + 1 - Math.max(0, hill) * h * 0.055 * land);
    }
    g.lineTo(w, base + 1);
    g.fill();
  }
  if (land < 0.5) {
    g.fillStyle = INKS.deep;
    for (let i = 0; i < 16; i++) {
      const t = (((i * 0.618 + way * 0.05) % 1) + 1) % 1;
      g.fillRect(t * w * 1.1 - w * 0.05, base + 4 + ((i * 37) % 100) * 0.01 * (h - base - 6), w * (0.05 + (i % 4) * 0.03), 1.5);
    }
  } else if (between(strip.sun, o.at) < -40) {
    g.fillStyle = INKS.amber;
    for (let i = 0; i < 26; i++) {
      const t = (((i * 0.618 + way * 0.05) % 1) + 1) % 1;
      if ((i * 7919) % 5 < 3) g.fillRect(t * w, base + 3 + ((i * 53) % 100) * 0.01 * (h - base - 6), 1.8, 1.8);
    }
  }
}

function wing(g: CanvasRenderingContext2D, w: number, h: number, looking: Looking) {
  g.save();
  if (looking === 'left') {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  const p = (points: number[][], fill: string) => {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x! * w, y! * h) : g.moveTo(x! * w, y! * h)));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  p(
    [
      [-0.02, 1.01],
      [0.62, 0.7],
      [0.74, 0.69],
      [1.02, 0.96],
      [1.02, 1.01],
    ],
    '#dfe6ec',
  );
  p(
    [
      [0.36, 1.01],
      [0.7, 0.705],
      [0.74, 0.69],
      [1.02, 0.96],
      [1.02, 1.01],
    ],
    '#aab7c4',
  );
  // The tip carries the colours of the tail.
  const [x0, x1, x2, x3, top, foot] = [0.62, 0.74, 0.83, 0.79, 0.5, 0.7];
  TAIL.forEach((ink, i) => {
    const [a, b] = [i / TAIL.length, (i + 1) / TAIL.length];
    const left = (f: number) => x3 + (x0 - x3) * f;
    const right = (f: number) => x2 + (x1 - x2) * f;
    const y = (f: number) => top + (foot - top) * f;
    p(
      [
        [left(a), y(a)],
        [right(a), y(a)],
        [right(b), y(b)],
        [left(b), y(b)],
      ],
      ink,
    );
  });
  g.restore();
}
