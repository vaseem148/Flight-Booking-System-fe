import { clockOf } from '../lib/words';
import type { BookedFlight } from '../lib/types';
import { day, time } from '../lib/say';
import { city } from '../lib/world';
import { INKS } from './inks';
import { drawPrint, seedOf, type Looking } from './print';

/** The sky of one flight on a sheet of paper, 50 by 70 centimetres in proportion. */
export async function drawPoster(
  canvas: HTMLCanvasElement,
  b: BookedFlight,
  side: Looking,
  o: { wide: number; name: string; seat: string },
) {
  await Promise.all(
    ['820 40px "Archivo Variable"', '700 40px "B612 Mono"', '500 40px "Archivo Variable"'].map((f) => document.fonts.load(f)),
  );
  const [w, h] = [o.wide, Math.round(o.wide * 1.4)];
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const u = w / 100;
  const { flight: f, status: s, view } = b;
  g.fillStyle = '#fbfaf6';
  g.fillRect(0, 0, w, h);

  // The picture is printed large, with the whole flight across the sheet.
  const [x, y, pw, ph] = [6 * u, 6 * u, 88 * u, 92 * u];
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.rect(0, 0, pw, ph);
  g.clip();
  drawPrint(g, pw, ph, view.strip, {
    looking: side,
    seed: seedOf(f.id),
    moon: view.moon,
    span: [f.off, f.on],
    ground: 0.11,
    sun: 1.45 * u,
  });
  g.restore();

  g.fillStyle = INKS.night;
  const text = (
    t: string,
    tx: number,
    ty: number,
    size: number,
    weight: number,
    stretch = 100,
    align: CanvasTextAlign = 'left',
    font = 'Archivo Variable',
  ) => {
    g.font = `${weight} ${size * u}px "${font}"`;
    (g as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = stretch > 110 ? 'expanded' : 'normal';
    g.textAlign = align;
    g.fillText(t, tx * u, ty * u);
  };
  text(f.from, 6, 112.6, 12.5, 820, 125);
  text(f.to, 94, 112.6, 12.5, 820, 125, 'right');
  // An arrow between the two, as long as there is room for it.
  g.font = `820 ${12.5 * u}px "Archivo Variable"`;
  (g as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = 'expanded';
  const [a, z] = [6 * u + g.measureText(f.from).width + 5 * u, 94 * u - g.measureText(f.to).width - 5 * u];
  g.lineWidth = 0.9 * u;
  g.strokeStyle = INKS.night;
  g.beginPath();
  g.moveTo(a, 108 * u);
  g.lineTo(z, 108 * u);
  g.moveTo(z - 3.4 * u, 104.6 * u);
  g.lineTo(z, 108 * u);
  g.lineTo(z - 3.4 * u, 111.4 * u);
  g.stroke();

  text(`${city(f.from)}, ${time(s.off, f.off_zone)}`, 6, 119.5, 3, 600);
  text(`${time(s.on, f.on_zone)}, ${city(f.to)}`, 94, 119.5, 3, 600, 100, 'right');
  g.fillRect(6 * u, 124 * u, 88 * u, 0.25 * u);
  const year = new Date((s.off + f.off_zone * 60) * 1000).getUTCFullYear();
  const m = view.moments[0];
  const event = m ? `${m.what} at ${time(m.at, f.off_zone)}${clockOf(f)}` : `the ${side} windows`;
  text(`${day(s.off, f.off_zone)} ${year}`, 6, 129.8, 2.6, 500);
  text(`${f.code}, seat ${o.seat}`, 6, 134, 2.6, 500);
  text(o.name, 94, 129.8, 2.6, 500, 100, 'right');
  text(event[0]!.toUpperCase() + event.slice(1), 94, 134, 2.6, 500, 100, 'right');
}
