// What the server hands out. Times are seconds since 1970, money is in fils.

export interface Airport {
  code: string;
  city: string;
  city_ar: string;
  country: string;
  name: string;
  lat: number;
  lon: number;
  zone: string;
}
export type Cabin = 'economy' | 'business';
export type Side = 'left' | 'middle' | 'right';
export interface Seat {
  name: string;
  row: number;
  letter: string;
  cabin: Cabin;
  kind: 'window' | 'middle' | 'aisle';
  side: Side;
  room: boolean;
  exit: boolean;
  front: boolean;
  wing: boolean;
}
export interface Plane {
  code: string;
  name: string;
  blocks: { cabin: Cabin; first: number; last: number; letters: string }[];
  wing: [number, number];
  exits: number[];
  speed: number;
  seats: Seat[];
}
export type FamilyName = 'light' | 'classic' | 'flex' | 'business' | 'first';
export interface Family {
  family: FamilyName;
  name: string;
  cabin: Cabin;
  bag: number;
  seat: boolean;
  change: number | null;
  refund: number | null;
  lounge: boolean;
}
export interface World {
  airports: Airport[];
  planes: Plane[];
  families: Family[];
  /** Flights a week, and the aircraft that they need. */
  flights: number;
  aircraft: number;
}

export interface Flight {
  id: string;
  code: string;
  date: string;
  from: string;
  to: string;
  off: number;
  on: number;
  off_zone: number;
  on_zone: number;
  craft: string;
  km: number;
}
export interface Strip {
  /** Tenths of a degree above the horizon. */
  sun: number[];
  /** Degrees from the nose: 90 is out of the right windows. */
  side: number[];
  land: number[];
}
export interface Moment {
  what: 'sunrise' | 'sunset';
  at: number;
  side: Side;
}
export interface Sight {
  name: string;
  what: 'mountain' | 'water' | 'land' | 'city';
  side: Side;
  at: number;
  km: number;
}
export interface Moon {
  side: Side;
  from: number;
  until: number;
  lit: number;
}
export interface View {
  strip: Strip;
  moments: Moment[];
  sights: Sight[];
  moon: Moon | null;
  advice: { side: Side; why: 'sunrise' | 'sunset' | 'sights' | 'moon' | 'shade' } | null;
  path?: [number, number][];
}
export type FlightWithView = { flight: Flight } & View;

export interface Trip {
  id: string;
  flights: FlightWithView[];
  minutes: number;
  charges: number;
  km: number;
  families: { family: FamilyName; price: number; left: number }[];
  offer: string;
}

export type Phase =
  'scheduled' | 'checkin' | 'gate' | 'boarding' | 'last' | 'closed' | 'taxiing' | 'air' | 'landed' | 'arrived' | 'cancelled';
export interface Status {
  state: Phase;
  delay: number;
  why: string;
  off: number;
  on: number;
  boarding: number;
  closes: number;
  terminal: string;
  gate: string | null;
  belt: number | null;
  tail: string;
  done: number;
  lat: number;
  lon: number;
  heading: number;
  feet: number;
  speed: number;
}

/** A flight as it stands in a list. */
export interface InShort {
  flight: Flight;
  status: Status;
  strip: Strip;
}

export type Age = 'adult' | 'child' | 'infant';
export interface Person {
  first: string;
  last: string;
  age: Age;
  lap?: number | null;
}
export interface Place {
  flight: string;
  person: number;
  seat: string;
  chosen: boolean;
  price: number;
}
export interface Pass {
  person: number;
  ticket: string;
  state: 'open' | 'checked' | 'void';
  pass?: { sequence: number; group: number; code: string };
}
export interface BookedFlight {
  flight: Flight;
  status: Status;
  view: View;
  places: Place[];
  passes: Pass[];
}
export type Meal = 'usual' | 'vegetarian' | 'vegan' | 'jain' | 'seafood' | 'gluten' | 'diabetic' | 'child';
export interface Journey {
  from: string;
  to: string;
  family: Family;
  class: string;
  bags: number[];
  meals: Meal[];
  /** What one more bag costs. */
  bag: number;
  km: number;
  flights: BookedFlight[];
  started: boolean;
  /** The airline has let its passengers down. */
  ours: boolean;
}
/** A trip in the list of one's own trips. */
export interface Mine {
  reference: string;
  key: string;
  state: string;
  people: string[];
  from: string;
  to: string;
  flights: InShort[];
}
export interface Line {
  what: 'fare' | 'charges' | 'bags' | 'seats' | 'fee';
  journey?: number;
  age?: Age;
  text?: string;
  count: number;
  amount: number;
}
export interface Message {
  at: number;
  kind: string;
  title: string;
  text: string;
}
export interface Booking {
  reference: string;
  state: 'held' | 'ticketed' | 'cancelled' | 'expired';
  created: number;
  seconds: number;
  journeys: Journey[];
  people: Person[];
  contact: { email: string; phone: string };
  lines: Line[];
  total: number;
  paid: number;
  payments: { id: string; card: string; amount: number; state: string; at: number; back: number }[];
  messages: Message[];
}
export interface Card {
  number: string;
  name: string;
  month: number;
  year: number;
  code: string;
}
export type Order =
  | { do: 'buy' }
  | { do: 'seats'; flight: string; picks: { person: number; seat: string }[] }
  | { do: 'bags'; journey: number; bags: number[] }
  | { do: 'meals'; journey: number; meals: Meal[] }
  | { do: 'change'; journey: number; offer: string }
  | { do: 'cancel' };
export type Reply =
  | { state: 'price'; amount: number; fee: number }
  | { state: 'done' }
  | { state: 'bank'; hint: string }
  | { state: 'declined'; why: string }
  | { state: 'wait' };
