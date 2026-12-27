<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { get, why } from '../lib/api';
import { ahead, now } from '../lib/clock';
import { plan, query, seatsNeeded } from '../lib/plan';
import { duration, isoDay, longDay, money, nextDays, plusDays, time } from '../lib/say';
import type { FamilyName, Trip } from '../lib/types';
import { advice, better, sky } from '../lib/words';
import { airport, city, family, plane, world } from '../lib/world';
import SkyPrint from '../sky/SkyPrint.vue';
import Icon from '../ui/Icon.vue';
import SearchForm from '../ui/SearchForm.vue';

const [route, router] = [useRoute(), useRouter()];
const text = (name: string) => String(route.query[name] ?? '');

/** The address says what was searched for, so it can be sent to somebody. */
function read() {
  const [adult = 1, child = 0, infant = 0] = text('people').split('-').map(Number);
  const known = (code: string) => world.value.airports.some((a) => a.code === code);
  if (known(text('from'))) plan.from = text('from');
  if (known(text('to'))) plan.to = text('to');
  if (/^\d{4}-\d\d-\d\d$/.test(text('out'))) plan.out = text('out');
  plan.back = /^\d{4}-\d\d-\d\d$/.test(text('back')) ? text('back') : '';
  if (text('people')) plan.people = { adult: Math.max(1, adult || 1), child: child || 0, infant: infant || 0 };
}
read();
const leg = computed<0 | 1>(() => (plan.chosen.length && plan.back ? 1 : 0));
const from = computed(() => (leg.value ? plan.to : plan.from));
const to = computed(() => (leg.value ? plan.from : plan.to));
const date = computed(() => (leg.value ? plan.back : plan.out));

const trips = shallowRef<Trip[] | null>(null);
const trouble = ref('');
const open = ref('');
type Order = 'price' | 'time' | 'off' | 'sky';
const order = ref<Order>('price');
const ORDERS: [Order, string][] = [
  ['price', 'Cheapest'],
  ['time', 'Shortest'],
  ['off', 'Earliest'],
  ['sky', 'Best sky'],
];

let asked = 0;
async function load() {
  const mine = ++asked;
  trips.value = null;
  trouble.value = '';
  open.value = '';
  try {
    const q = `from=${from.value}&to=${to.value}&date=${date.value}&people=${seatsNeeded(plan.people)}`;
    const found = await get<{ trips: Trip[] }>(`/api/search?${q}`);
    if (mine === asked) trips.value = found.trips;
  } catch (e) {
    if (mine === asked) trouble.value = why(e);
  }
}
watch([from, to, date, () => seatsNeeded(plan.people), ahead], load, { immediate: true });
watch(
  () => route.query,
  () => {
    if (route.path !== '/flights') return;
    plan.chosen = [];
    read();
  },
);

const lowest = (t: Trip) => Math.min(...t.families.map((f) => f.price), Infinity) + t.charges;
const beauty = (t: Trip) =>
  t.flights.reduce((s, f) => s + f.moments.length * 3 + f.sights.length + (f.moon ? 1.5 : 0) + (f.advice ? 1 : 0), 0) /
  t.flights.length;
const sorted = computed(() => {
  const by: Record<Order, (t: Trip) => number> = {
    price: lowest,
    time: (t) => t.minutes,
    off: (t) => t.flights[0]!.flight.off,
    sky: (t) => -beauty(t),
  };
  return [...(trips.value ?? [])].sort((a, b) => by[order.value](a) - by[order.value](b));
});

// ---- the prices of the days around ----------------------------------------------------------------------------------
const around = shallowRef<{ date: string; price: number | null }[]>([]);
const AROUND = 31;
const since = computed(() => {
  const today = isoDay(now.value, 240);
  const start = plusDays(date.value, -Math.floor(AROUND / 2));
  return start < today ? today : start;
});
watch(
  [from, to, since, ahead],
  async () => {
    around.value = await get<typeof around.value>(
      `/api/calendar?from=${from.value}&to=${to.value}&since=${since.value}&days=${AROUND}`,
    ).catch(() => []);
  },
  { immediate: true },
);
const most = computed(() => Math.max(1, ...around.value.map((d) => d.price ?? 0)));
const least = computed(() => Math.min(...around.value.map((d) => d.price ?? Infinity)));
function goTo(day: string) {
  if (leg.value) plan.back = day;
  else {
    plan.out = day;
    if (plan.back && plan.back < day) plan.back = plusDays(day, 7);
  }
  void router.replace({ query: query() });
}

// ---- choosing ---------------------------------------------------------------------------------------------------------
const cabins = (t: Trip) =>
  (['economy', 'business'] as const).map((cabin) => {
    const own = t.families.filter((f) => family(f.family).cabin === cabin);
    return { cabin, own, price: own.length ? Math.min(...own.map((f) => f.price)) + t.charges : null, left: own[0]?.left ?? 0 };
  });
const key = (t: Trip, cabin: string) => `${t.id} ${cabin}`;
function choose(trip: Trip, name: FamilyName) {
  plan.chosen = [...plan.chosen.slice(0, leg.value), { trip, family: name }];
  if (plan.back && plan.chosen.length < 2) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  void router.push('/book');
}
const stops = (t: Trip) => {
  const second = t.flights[1]?.flight;
  if (!second) return 'direct';
  return `${duration((second.off - t.flights[0]!.flight.on) / 60)} in ${city(second.from)}`;
};
const share = (t: Trip, f: Trip['flights'][number]) => (f.flight.on - f.flight.off) / 60 / t.minutes;
const gap = (t: Trip) => (t.flights[1] ? (t.flights[1].flight.off - t.flights[0]!.flight.on) / 60 / t.minutes : 0);
const plus = (t: Trip) => {
  const [a, b] = [t.flights[0]!.flight, t.flights.at(-1)!.flight];
  return nextDays(a.off, a.off_zone, b.on, b.on_zone);
};
const kg = (n: number) => (n ? `${n} kg in the hold` : 'Cabin bag only');
const costs = (fee: number | null, what: string) =>
  fee === null
    ? `No ${what}`
    : fee === 0
      ? `Free ${what}`
      : what === 'refund'
        ? `Refund, minus ${money(fee)}`
        : `Another day for ${money(fee)}`;
</script>

<template>
  <div>
    <section class="top dark">
      <div class="wrap"><SearchForm /></div>
    </section>

    <section class="wrap page">
      <div v-if="plan.chosen[0] && leg" class="picked">
        <SkyPrint
          class="mini"
          :strip="plan.chosen[0].trip.flights[0]!.strip"
          :looking="better(plan.chosen[0].trip.flights[0]!)"
          :name="plan.chosen[0].trip.flights[0]!.flight.id"
          still
        />
        <p>
          <b>{{ city(plan.from) }} to {{ city(plan.to) }}</b> on {{ longDay(plan.out) }},
          {{ time(plan.chosen[0].trip.flights[0]!.flight.off, plan.chosen[0].trip.flights[0]!.flight.off_zone) }},
          {{ family(plan.chosen[0].family).name }}
        </p>
        <button type="button" class="link" @click="plan.chosen = []">Choose another</button>
      </div>

      <header>
        <h1>
          <template v-if="leg">Back from {{ city(from) }}</template>
          <template v-else>{{ city(from) }} to {{ city(to) }}</template>
        </h1>
        <p>{{ longDay(date) }}</p>
      </header>

      <div v-if="around.length" class="skyline" role="group" aria-label="Lowest price on the days around">
        <button
          v-for="d in around"
          :key="d.date"
          type="button"
          :disabled="d.price === null"
          :aria-pressed="d.date === date"
          :class="{ low: d.price === least }"
          @click="goTo(d.date)"
        >
          <span class="sr">{{ longDay(d.date) }}: {{ d.price ? `${money(d.price)} dirhams` : 'no flight' }}</span>
          <span class="tip mono" aria-hidden="true">{{ d.price ? money(d.price) : 'none' }}</span>
          <i :style="{ height: `${((d.price ?? 0) / most) * 100}%` }" />
          <small aria-hidden="true" :class="{ sunday: new Date(d.date).getUTCDay() % 6 === 0 }">{{
            Number(d.date.slice(8))
          }}</small>
        </button>
      </div>

      <div v-if="trips?.length" class="orders" role="group" aria-label="Order">
        <button v-for="[id, name] in ORDERS" :key="id" type="button" :aria-pressed="order === id" @click="order = id">
          {{ name }}
        </button>
      </div>

      <p v-if="trouble" class="wrong none">{{ trouble }}</p>
      <div v-else-if="trips === null" class="waiting" aria-busy="true" aria-label="Looking for flights">
        <i v-for="n in 3" :key="n" />
      </div>
      <p v-else-if="!trips.length" class="none">
        No flight has {{ seatsNeeded(plan.people) > 1 ? 'enough seats' : 'a seat' }} on this day. Try one of the days above.
      </p>

      <TransitionGroup v-else name="trips" tag="ol" class="trips">
        <li v-for="t in sorted" :key="t.id">
          <div class="times">
            <p class="clock mono">
              {{ time(t.flights[0]!.flight.off, t.flights[0]!.flight.off_zone) }}
              <Icon name="arrow" :size="20" />
              {{ time(t.flights.at(-1)!.flight.on, t.flights.at(-1)!.flight.on_zone) }}<sup v-if="plus(t)">+{{ plus(t) }}</sup>
            </p>
            <p>{{ duration(t.minutes) }}, {{ stops(t) }}</p>
            <p class="quiet">
              {{ t.flights.map((f) => `${f.flight.code}, ${plane(f.flight.craft).name.replace(/^\S+ /, '')}`).join(' and ') }}
            </p>
          </div>

          <div class="skies">
            <div class="strips">
              <template v-for="(f, i) in t.flights" :key="f.flight.id">
                <span v-if="i" class="wait" :style="{ flexGrow: Math.max(0.1, gap(t)) }">
                  <b class="code">{{ f.flight.from }}</b>
                </span>
                <span class="strip" :style="{ flexGrow: share(t, f) }">
                  <SkyPrint
                    :strip="f.strip"
                    :looking="better(f)"
                    :name="f.flight.id"
                    :moon="f.moon"
                    :span="[f.flight.off, f.flight.on]"
                  />
                </span>
              </template>
            </div>
            <p v-for="f in t.flights" :key="f.flight.id" class="say">
              <b v-if="t.flights.length > 1" class="code">{{ f.flight.from }}–{{ f.flight.to }}</b>
              {{ sky(f) }}. <span v-if="advice(f)" class="tip">{{ advice(f) }}.</span>
            </p>
          </div>

          <div class="prices">
            <button
              v-for="c in cabins(t)"
              :key="c.cabin"
              type="button"
              :disabled="c.price === null"
              :aria-expanded="open === key(t, c.cabin)"
              :class="c.cabin"
              @click="open = open === key(t, c.cabin) ? '' : key(t, c.cabin)"
            >
              <span>{{ c.cabin === 'economy' ? 'Economy' : 'Business' }}</span>
              <b v-if="c.price !== null"><small>AED</small> {{ money(c.price) }}</b>
              <b v-else>Full</b>
              <small v-if="c.price !== null && c.left < 8">{{ c.left }} left at this price</small>
            </button>
          </div>

          <div v-for="c in cabins(t).filter((c) => open === key(t, c.cabin))" :key="c.cabin" class="families">
            <article v-for="f in c.own" :key="f.family">
              <h2>{{ family(f.family).name }}</h2>
              <ul>
                <li :class="{ no: !family(f.family).bag }"><Icon name="bag" :size="19" /> {{ kg(family(f.family).bag) }}</li>
                <li :class="{ no: !family(f.family).seat }">
                  <Icon name="seat" :size="19" /> {{ family(f.family).seat ? 'Choose your seat' : 'Choosing a seat costs extra' }}
                </li>
                <li :class="{ no: family(f.family).change === null }">
                  <Icon name="swap" :size="19" /> {{ costs(family(f.family).change, 'change') }}
                </li>
                <li :class="{ no: family(f.family).refund === null }">
                  <Icon name="undo" :size="19" /> {{ costs(family(f.family).refund, 'refund') }}
                </li>
                <li v-if="family(f.family).lounge"><Icon name="lounge" :size="19" /> Lounge in Dubai</li>
              </ul>
              <button type="button" class="btn sign" @click="choose(t, f.family)">
                <span><small>AED</small> {{ money(f.price + t.charges) }}</span> <Icon name="arrow" />
              </button>
            </article>
          </div>
        </li>
      </TransitionGroup>
      <p v-if="trips?.length" class="foot quiet">
        For one adult, with everything {{ airport(from).city
        }}{{ trips[0]!.flights.length > 1 ? ' and Dubai take' : ' takes' }} at the airport. Children up to 11 pay three quarters.
      </p>
    </section>
  </div>
</template>

<style scoped>
.top {
  padding: 3.6rem 0 1.4rem;
  background: var(--night);
  color: #fff;
}
.page {
  padding-top: 2rem;
}
.picked {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-bottom: 1.6rem;
  background: var(--paper);
  border-radius: 6px;
  overflow: hidden;
  padding-inline-end: 1rem;
}
.picked .mini {
  width: 9rem;
  height: 3.4rem;
}
.picked p {
  flex: 1 1 18rem;
}
header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.3rem 2rem;
}
h1 {
  font-size: clamp(2rem, 4.4vw, 3.4rem);
}
header p {
  font-size: 1.15rem;
  font-weight: 600;
}
.skyline {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 7.6rem;
  margin-top: 1.4rem;
}
.skyline button {
  position: relative;
  flex: 1;
  display: grid;
  grid-template-rows: 1fr auto;
  align-items: end;
  height: 100%;
  min-width: 0;
}
.skyline i {
  display: block;
  background: var(--pale);
  border-radius: 2px 2px 0 0;
}
.skyline button:hover i {
  background: var(--sky);
}
.skyline .low i {
  background: var(--amber);
}
.skyline [aria-pressed='true'] i {
  background: var(--night);
}
.skyline small {
  padding-top: 0.25rem;
  font-size: 0.82rem;
  text-align: center;
  color: var(--quiet);
}
.skyline small.sunday {
  font-weight: 700;
  color: var(--ink);
}
.skyline [aria-pressed='true'] small {
  background: var(--night);
  color: #fff;
}
.skyline .tip {
  position: absolute;
  z-index: 3;
  bottom: calc(100% - 1.2rem);
  left: 50%;
  display: none;
  padding: 0.15rem 0.5rem;
  border-radius: 3px;
  background: var(--night);
  color: #fff;
  font-size: 0.85rem;
  transform: translateX(-50%);
  white-space: nowrap;
}
.skyline button:is(:hover, :focus-visible, [aria-pressed='true']) .tip {
  display: block;
}
.skyline button:first-child .tip {
  left: 0;
  transform: none;
}
.skyline button:last-child .tip {
  left: auto;
  right: 0;
  transform: none;
}
.skyline:has(button:hover) button[aria-pressed='true']:not(:hover) .tip {
  display: none;
}
.orders {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin: 1.8rem 0 0.9rem;
}
.orders button {
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 5px;
  font-weight: 600;
}
.orders button:hover {
  background: var(--mist);
}
.orders button[aria-pressed='true'] {
  background: var(--night);
  color: #fff;
}
.trips {
  display: grid;
  gap: 1rem;
}
.trips > li {
  display: grid;
  grid-template-columns: 13.5rem minmax(0, 1fr) 11rem;
  background: var(--paper);
  border-radius: 8px;
  overflow: hidden;
}
.times {
  align-self: center;
  padding: 1rem 1.2rem;
  line-height: 1.4;
}
.clock {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 1.42rem;
  font-weight: 700;
  white-space: nowrap;
}
sup {
  font-size: 0.75rem;
  color: var(--bad);
}
.times .quiet {
  font-size: 0.9rem;
}
.skies {
  min-width: 0;
  padding-bottom: 0.8rem;
}
.strips {
  display: flex;
  height: 7.4rem;
}
.strip {
  flex-basis: 0;
  min-width: 4rem;
}
.wait {
  flex-basis: 0;
  min-width: 3rem;
  display: grid;
  place-items: center;
  background: repeating-linear-gradient(135deg, var(--wash) 0 6px, var(--paper) 6px 12px);
  font-size: 0.85rem;
}
.wait b {
  padding: 0.1rem 0.3rem;
  background: var(--paper);
}
.say {
  margin: 0.55rem 1rem 0;
  font-size: 0.95rem;
  line-height: 1.4;
}
.say .code {
  margin-inline-end: 0.35rem;
  font-size: 0.85rem;
}
.say .tip {
  font-weight: 650;
}
.prices {
  display: grid;
}
.prices button {
  display: grid;
  align-content: center;
  padding: 0.7rem 1.1rem;
  background: var(--paper);
  border-inline-start: 1px solid var(--line);
  line-height: 1.3;
}
.prices button + button {
  border-top: 1px solid var(--line);
}
.prices button:hover:not(:disabled) {
  background: var(--straw);
}
.prices button[aria-expanded='true'] {
  background: var(--amber);
}
.prices button:disabled {
  color: var(--quiet);
}
.prices span {
  font-weight: 600;
}
.prices b {
  font-size: 1.35rem;
  font-weight: 750;
}
.prices b small {
  font-size: 0.8rem;
  font-weight: 600;
}
.prices button > small {
  font-size: 0.85rem;
}
.families {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  border-top: 2px solid var(--night);
}
article {
  display: grid;
  gap: 0.9rem;
  align-content: start;
  padding: 1.2rem;
}
article + article {
  border-inline-start: 1px solid var(--line);
}
article h2 {
  font-size: 1.5rem;
}
article ul {
  display: grid;
  gap: 0.45rem;
}
article li {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
article li.no {
  color: var(--quiet);
}
article .btn {
  justify-content: space-between;
  align-self: end;
  font-size: 1.15rem;
}
article .btn small {
  font-size: 0.8rem;
}
.foot {
  margin-top: 1.2rem;
  font-size: 0.95rem;
}
.none {
  padding: 3rem 0;
  font-size: 1.2rem;
}
.waiting {
  display: grid;
  gap: 1rem;
  margin-top: 1.8rem;
}
.waiting i {
  height: 9.5rem;
  border-radius: 8px;
  background: linear-gradient(90deg, var(--mist) 0 50%, var(--wash) 50%) 0 / 200% 100%;
  animation: wait 1.2s steps(12) infinite;
}
@keyframes wait {
  to {
    background-position: -200% 0;
  }
}
.trips-move {
  transition: transform 0.35s;
}
@media (max-width: 940px) {
  .trips > li {
    grid-template-columns: minmax(0, 1fr);
  }
  .skies {
    grid-row: 1;
  }
  .times {
    padding-top: 0.2rem;
  }
  .prices {
    grid-template-columns: 1fr 1fr;
    border-top: 1px solid var(--line);
  }
  .prices button + button {
    border-top: 0;
  }
  .prices button:first-child {
    border-inline-start: 0;
  }
}
@media (max-width: 620px) {
  .skyline button:nth-child(even) small {
    visibility: hidden;
  }
  .skyline {
    gap: 1px;
  }
  article + article {
    border-inline-start: 0;
    border-top: 1px solid var(--line);
  }
}
</style>
