import { ahead } from './clock';
import type { Booking, Card, Mine, Order, Reply, World } from './types';

/** Where the server is. Empty means: where this page came from. */
export const BASE = (import.meta.env.VITE_API as string | undefined)?.replace(/\/$/, '') ?? '';

export class Trouble extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    text: string,
  ) {
    super(text);
  }
}

const random = (bytes: number) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const newId = () => random(12);

/** Nobody signs in. The browser makes up a name for itself, so that it finds its own bookings again. */
export const visitor: string = (() => {
  try {
    const there = localStorage.getItem('sama.visitor');
    if (there) return there;
    const fresh = random(16);
    localStorage.setItem('sama.visitor', fresh);
    return fresh;
  } catch {
    return random(16);
  }
})();

async function call<T>(method: string, path: string, body?: unknown, key = ''): Promise<T> {
  let answer: Response;
  try {
    answer = await fetch(BASE + path, {
      method,
      signal: AbortSignal.timeout(30_000),
      headers: {
        'x-visitor': visitor,
        'x-ahead': String(ahead.value),
        ...(key ? { 'x-key': key } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Trouble(0, 'offline', 'There is no connection right now. Please try again.');
  }
  if (!answer.ok) {
    const why = (await answer.json().catch(() => null)) as { code?: string; text?: string } | null;
    throw new Trouble(answer.status, why?.code ?? 'broken', why?.text ?? 'The server did not understand that.');
  }
  return (await answer.json()) as T;
}

export const get = <T>(path: string, key?: string) => call<T>('GET', path, undefined, key);
export const post = <T>(path: string, body: unknown, key?: string) => call<T>('POST', path, body, key);
export const remove = <T>(path: string) => call<T>('DELETE', path);

export const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---- bookings ---------------------------------------------------------------------------------------------------

/** What was seen once can be opened again without a network. */
function save(name: string, what: unknown) {
  try {
    localStorage.setItem(name, JSON.stringify(what));
  } catch {
    // Full, or forbidden. Then it needs the network.
  }
}
function kept<T>(name: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
/** The answer of the server, or without a network what is left of the last one. */
async function freshOrKept<T>(path: string, key: string, left: () => T | null, hold: (it: T) => void) {
  try {
    const it = await get<T>(path, key);
    hold(it);
    return { it, old: false };
  } catch (e) {
    const it = e instanceof Trouble && e.code === 'offline' ? left() : null;
    if (it) return { it, old: true };
    throw e;
  }
}

const KEYS = 'sama.keys';
const keys = () => kept<Record<string, string>>(KEYS) ?? {};
export function keep(reference: string, key: string) {
  save(KEYS, { ...keys(), [reference]: key });
}
export const keyOf = (reference: string) => keys()[reference] ?? '';

const TRIPS = 'sama.trips';
const trip = (reference: string) => `sama.trip.${reference}`;

/** A boarding pass has to work in a tunnel. */
export const booking = (reference: string) =>
  freshOrKept<Booking>(
    `/api/bookings/${reference}`,
    keyOf(reference),
    () => kept(trip(reference)),
    (b) => void (['ticketed', 'cancelled'].includes(b.state) && save(trip(reference), b)),
  );

const inShort = (b: Booking): Mine => ({
  reference: b.reference,
  key: keyOf(b.reference),
  state: b.state,
  people: b.people.map((p) => p.first),
  from: b.journeys[0]!.from,
  to: b.journeys[0]!.to,
  flights: b.journeys.flatMap((j) => j.flights).map((f) => ({ strip: f.view.strip, flight: f.flight, status: f.status })),
});
export const bookings = () =>
  freshOrKept<Mine[]>(
    '/api/bookings',
    '',
    () => {
      const list = kept<Mine[]>(TRIPS) ?? [];
      // Trips that were opened since then, and never seen in the list.
      const more = Object.keys(keys())
        .filter((r) => !list.some((m) => m.reference === r))
        .map((r) => kept<Booking>(trip(r)))
        .filter((b) => b !== null);
      const all = [...more.reverse().map(inShort), ...list];
      return all.length ? all : null;
    },
    (all) => save(TRIPS, all),
  );

export const order = (reference: string, what: Order, id: string, card?: Card) =>
  post<Reply>(`/api/bookings/${reference}/orders`, { id, order: what, card, sure: true }, keyOf(reference));
export const price = (reference: string, what: Order) =>
  post<Reply>(`/api/bookings/${reference}/orders`, { id: 'only-asking', order: what }, keyOf(reference));
export const code = (reference: string, id: string, text: string) =>
  post<Reply>(`/api/bookings/${reference}/bank`, { id, code: text }, keyOf(reference));

let loading: Promise<World> | undefined;
export const loadWorld = () =>
  (loading ??= freshOrKept<World>(
    '/api/world',
    '',
    () => kept('sama.world'),
    (w) => save('sama.world', w),
  )
    .then((w) => w.it)
    .catch((e) => ((loading = undefined), Promise.reject(e))));

interface News {
  what: string;
  id: string;
}
/**
 * Calls back whenever the server has news for this browser. A browser opens six connections to one server and no more, so the
 * seventh window would wait for ever. Therefore one window holds the line and tells the others; when it is closed, the next
 * one takes over.
 */
export function listen(heard: (what: string, id: string) => void): () => void {
  const end = new AbortController();
  const windows = new BroadcastChannel('sama.live');
  windows.onmessage = (e: MessageEvent<News>) => heard(e.data.what, e.data.id);
  const tell = (news: News) => {
    heard(news.what, news.id);
    windows.postMessage(news);
  };
  const hold = () =>
    new Promise<void>((done) => {
      const line = new EventSource(`${BASE}/api/live?visitor=${visitor}`);
      let lost = false;
      line.onerror = () => (lost = true);
      line.onopen = () => {
        // Back from the tunnel. Nobody knows what was said in the meantime.
        if (lost) tell({ what: 'all', id: '' });
        lost = false;
      };
      line.onmessage = (e: MessageEvent<string>) => tell(JSON.parse(e.data) as News);
      end.signal.addEventListener('abort', () => (line.close(), done()));
    });
  // Without https there are no locks. Then every window has a line of its own.
  if ('locks' in navigator) navigator.locks.request('sama.live', { signal: end.signal }, hold).catch(() => {});
  else void hold();
  return () => {
    end.abort();
    windows.close();
  };
}
