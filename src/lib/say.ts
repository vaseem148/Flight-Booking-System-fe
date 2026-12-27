// Numbers, times and dates in words.

/** 128500 fils as `1,285`, and with fils only when there are any. */
export function money(fils: number): string {
  const whole = Math.trunc(Math.abs(fils) / 100).toLocaleString('en');
  const rest = Math.abs(fils) % 100;
  return `${fils < 0 ? '−' : ''}${whole}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
}

const pad = (n: number) => String(n).padStart(2, '0');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const there = (at: number, zone: number) => new Date((at + zone * 60) * 1000);

export function time(at: number, zone: number): string {
  const d = there(at, zone);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
/** `Tue 12 Jan` */
export function day(at: number, zone: number): string {
  const d = there(at, zone);
  return `${DAYS[d.getUTCDay()]!.slice(0, 3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]!.slice(0, 3)}`;
}
/** `Tuesday 12 January` */
export function longDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
export const shortDay = (iso: string) => day(Date.parse(`${iso}T00:00:00Z`) / 1000, 0);
export const month = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export const isoDay = (at: number, zone: number) => there(at, zone).toISOString().slice(0, 10);
export function plusDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** How many calendar days later somebody arrives. */
export const nextDays = (off: number, offZone: number, on: number, onZone: number) =>
  Math.round((Date.parse(isoDay(on, onZone)) - Date.parse(isoDay(off, offZone))) / 86_400_000);

/** `7 h 15` */
export function duration(minutes: number): string {
  const all = Math.round(minutes);
  const [h, m] = [Math.floor(all / 60), all % 60];
  return h ? `${h} h${m ? ` ${pad(m)}` : ''}` : `${m} min`;
}

/** `in 3 hours`, for things that are about to happen. */
export function until(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 1) return 'now';
  if (m < 60) return `in ${m} min`;
  if (m < 48 * 60) return `in ${duration(m)}`;
  return `in ${Math.round(m / 1440)} days`;
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const list = (all: string[]) => (all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
