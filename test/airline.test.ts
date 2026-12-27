import { beforeEach, describe, expect, it, vi } from 'vitest';
import { booking, bookings, keep, keyOf, why } from '../src/lib/api';
import type { Booking, Flight, FlightWithView, World } from '../src/lib/types';
import { advice, better, clockOf, sky } from '../src/lib/words';
import { openWorld, search, zoneOf } from '../src/lib/world';
import type { Storage } from './setup';

const port = (code: string, city: string, city_ar: string, country: string, zone: string) => ({
  ...{ code, city, city_ar, country, zone },
  name: `${city} Airport`,
  lat: 0,
  lon: 0,
});
const world: World = {
  airports: [
    port('DXB', 'Dubai', 'دبي', 'United Arab Emirates', 'Asia/Dubai'),
    port('LHR', 'London', 'لندن', 'United Kingdom', 'Europe/London'),
    port('MLE', 'Malé', 'ماليه', 'Maldives', 'Indian/Maldives'),
    port('GRU', 'São Paulo', 'ساو باولو', 'Brazil', 'America/Sao_Paulo'),
    port('MAA', 'Chennai', 'تشيناي', 'India', 'Asia/Kolkata'),
  ],
  planes: [],
  families: [],
  flights: 0,
  aircraft: 0,
};
const answer = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const server = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
vi.stubGlobal('fetch', server);
const storage = localStorage as unknown as Storage;

beforeEach(async () => {
  server.mockReset();
  server.mockImplementation(() => answer(200, world));
  await openWorld();
});

describe('looking for an airport', () => {
  const first = (q: string) => search(q)[0]?.code;
  it('does not ask for accents or for English', () => {
    expect(['male', 'sao', 'دبي', 'maa', 'kingdom'].map(first)).toEqual(['MLE', 'GRU', 'DXB', 'MAA', 'LHR']);
  });
  it('leaves out the place where one is', () => {
    expect(search('', 'DXB').map((a) => a.code)).not.toContain('DXB');
  });
  it('knows about summer time', () => {
    const [january, july] = [Date.UTC(2027, 0, 15) / 1000, Date.UTC(2027, 6, 15) / 1000];
    expect([zoneOf('LHR', january), zoneOf('LHR', july), zoneOf('DXB', july), zoneOf('MAA', july)]).toEqual([0, 60, 240, 330]);
  });
});

describe('a flight in words', () => {
  const off = Date.UTC(2027, 0, 16, 10, 20) / 1000;
  const flight = { id: 'SX5-20270116', code: 'SX 5', from: 'DXB', to: 'LHR', off, on: off + 26_100, off_zone: 240, on_zone: 0 };
  const view: FlightWithView = {
    flight: flight as Flight,
    strip: { sun: [300, 100, -80], side: [-100, -60, -50], land: [0, 1, 1] },
    moments: [{ what: 'sunset', at: Date.UTC(2027, 0, 16, 15, 47) / 1000, side: 'left' }],
    sights: [{ name: 'the Black Sea', what: 'water', side: 'right', at: off + 14_000, km: 182 }],
    moon: null,
    advice: { side: 'left', why: 'sunset' },
  };
  it('says whose clock it is when there are two', () => {
    expect(sky(view)).toBe('Sunset on the left at 19:47 Dubai time and the Black Sea on the right');
    expect(clockOf({ ...view.flight, on_zone: 240 })).toBe('');
    expect(advice(view)).toBe('Sit on the left for the sunset');
    expect(better(view)).toBe('left');
  });
  it('finds something to say about every night', () => {
    const quiet = { ...view, moments: [], sights: [], advice: null };
    expect(sky({ ...quiet, strip: { ...view.strip, sun: [-300, -400, -500] } })).toBe('Stars all the way');
    expect(sky({ ...quiet, strip: { ...view.strip, sun: [500, 600, 400] } })).toBe('Daylight all the way');
    expect(advice(quiet)).toBe('');
  });
});

describe('without a network', () => {
  const booked = (reference: string, first: string) =>
    ({
      ...{ reference, state: 'ticketed', people: [{ first }] },
      journeys: [{ from: 'DXB', to: 'LHR', flights: [{ view: { strip: {} }, flight: { id: 'SX1' }, status: {} }] }],
    }) as unknown as Booking;
  const trip = booked('AB12CD', 'Noor');
  it('opens a trip that was seen before', async () => {
    keep('AB12CD', 'the-key');
    server.mockImplementation(() => answer(200, trip));
    expect(await booking('AB12CD')).toEqual({ it: trip, old: false });
    expect((server.mock.lastCall![1].headers as Record<string, string>)['x-key']).toBe('the-key');
    server.mockRejectedValue(new TypeError('no network'));
    expect(await booking('AB12CD')).toEqual({ it: trip, old: true });
    await expect(booking('ZZ99ZZ')).rejects.toMatchObject({ code: 'offline' });
  });
  it('lists the trips that were opened, seen in the list or not', async () => {
    const seen = { reference: 'QQ77QQ', people: ['Asha'] };
    server.mockImplementation(() => answer(200, [seen]));
    expect((await bookings()).old).toBe(false);
    server.mockRejectedValue(new TypeError('no network'));
    const { it, old } = await bookings();
    expect(old).toBe(true);
    expect(it.map((m) => [m.reference, m.people[0]])).toEqual([
      ['AB12CD', 'Noor'],
      ['QQ77QQ', 'Asha'],
    ]);
  });
  it('does not show a trip as booked that was cancelled', async () => {
    server.mockImplementation(() => answer(200, { ...trip, state: 'cancelled' }));
    await booking('AB12CD');
    server.mockRejectedValue(new TypeError('no network'));
    expect((await booking('AB12CD')).it.state).toBe('cancelled');
  });
  it('believes the server when there is one', async () => {
    server.mockImplementation(() => answer(404, { code: 'gone', text: 'There is no such booking.' }));
    const e: unknown = await booking('AB12CD').catch((e) => e);
    expect(why(e)).toBe('There is no such booking.');
  });
  it('goes on when the browser keeps nothing', async () => {
    storage.room = 10;
    server.mockImplementation(() => answer(200, trip));
    keep('EF34GH', 'another-key');
    expect((await booking('AB12CD')).it).toEqual(trip);
    expect(keyOf('EF34GH')).toBe('');
    storage.room = Infinity;
  });
});
