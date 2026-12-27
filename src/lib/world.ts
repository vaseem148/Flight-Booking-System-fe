import { shallowRef } from 'vue';
import { loadWorld } from './api';
import type { Airport, Family, FamilyName, Plane, World } from './types';

/** Airports, aircraft and fares. There before any page is shown. */
export const world = shallowRef<World>({ airports: [], planes: [], families: [], flights: 0, aircraft: 0 });
const byCode = new Map<string, Airport>();

export async function openWorld() {
  if (world.value.airports.length) return;
  const w = await loadWorld();
  for (const a of w.airports) byCode.set(a.code, a);
  world.value = w;
}

const nowhere: Airport = { code: '', city: '', city_ar: '', country: '', name: '', lat: 0, lon: 0, zone: 'UTC' };
export const airport = (code: string): Airport => byCode.get(code) ?? { ...nowhere, code, city: code };
export const city = (code: string) => airport(code).city;
export const plane = (code: string): Plane => world.value.planes.find((p) => p.code === code) ?? world.value.planes[0]!;
export const family = (name: FamilyName): Family => world.value.families.find((f) => f.family === name)!;

/** People type cities, countries, codes, and leave out the accents. */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export function search(text: string, without = ''): Airport[] {
  const q = plain(text.trim());
  const rank = (a: Airport) => {
    if (!q) return 1;
    if (a.code.toLowerCase() === q) return 0;
    if (plain(a.city).startsWith(q) || a.city_ar.startsWith(q)) return 1;
    if (plain(a.country).startsWith(q) || plain(a.name).startsWith(q)) return 2;
    return plain(`${a.city} ${a.name} ${a.country}`).includes(q) ? 3 : 9;
  };
  return world.value.airports
    .filter((a) => a.code !== without && rank(a) < 9)
    .sort((a, b) => rank(a) - rank(b) || (q ? a.city.localeCompare(b.city) : 0));
}

/** Minutes that the clocks at an airport are ahead of UTC at some moment. */
export function zoneOf(code: string, at: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: airport(code).zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(at * 1000);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const there = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'));
  return Math.round((there / 1000 - at) / 60);
}
