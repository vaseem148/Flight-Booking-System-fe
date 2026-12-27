<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import Globe, { type InAir } from '../globe/Globe.vue';
import { get } from '../lib/api';
import { ahead, now } from '../lib/clock';
import { plan, query } from '../lib/plan';
import { duration, isoDay, money, plusDays, shortDay, time } from '../lib/say';
import type { Flight, FlightWithView, Seat, Status, View } from '../lib/types';
import { better, clockOf, phase, sky } from '../lib/words';
import { airport, city, plane, world } from '../lib/world';
import SkyLine from '../sky/SkyLine.vue';
import SkyPrint from '../sky/SkyPrint.vue';
import TwoWindows from '../sky/TwoWindows.vue';
import type { Looking } from '../sky/print';
import Icon from '../ui/Icon.vue';
import SearchForm from '../ui/SearchForm.vue';

interface Shown {
  flight: Flight;
  view: View;
  status: Status;
}
interface Goal {
  to: string;
  price: number;
  date: string;
  minutes: number;
  stops: number;
  flights: FlightWithView[];
}

const router = useRouter();
const day = computed(() => isoDay(now.value, 240));
const id = (number: number, more: number) => `SX${number}-${plusDays(day.value, more).replaceAll('-', '')}`;
const evening = shallowRef<Shown | null>(null);
const night = shallowRef<Shown | null>(null);
const air = shallowRef<{ planes: InAir[]; sun: [number, number] } | null>(null);
const goals = shallowRef<Goal[]>([]);
const rows = shallowRef<{ flight: Flight; status: Status }[]>([]);
const at = ref(0.5);

async function load() {
  const quietly = <T,>(p: Promise<T>) => p.catch(() => null);
  const [a, b, c, d, e] = await Promise.all([
    quietly(get<Shown>(`/api/flights/${id(5, 1)}`)),
    quietly(get<Shown>(`/api/flights/${id(411, 1)}`)),
    quietly(get<{ planes: InAir[]; sun: [number, number] }>('/api/air')),
    quietly(get<Goal[]>('/api/explore?from=DXB')),
    quietly(get<{ rows: { flight: Flight; status: Status }[] }>('/api/board?airport=DXB')),
  ]);
  evening.value = a;
  night.value = b;
  air.value = c;
  goals.value = d ?? [];
  rows.value = (e?.rows ?? []).filter((r) => r.status.off > now.value);
  if (a?.view.moments[0]) at.value = (a.view.moments[0].at - a.flight.off) / (a.flight.on - a.flight.off);
}
onMounted(load);
watch(ahead, load);
let timer = 0;
onMounted(() => {
  timer = window.setInterval(async () => {
    if (!document.hidden) air.value = await get<{ planes: InAir[]; sun: [number, number] }>('/api/air').catch(() => air.value);
  }, 20_000);
});
onBeforeUnmount(() => clearInterval(timer));

const side = computed<Looking>(() => (evening.value ? better(evening.value.view) : 'left'));
const answer = computed(() => {
  const e = evening.value;
  const m = e?.view.moments[0];
  if (!e || !m) return '';
  const where = m.side === 'middle' ? 'straight ahead' : `on the ${m.side}`;
  return `On ${e.flight.code} to ${city(e.flight.to)} tomorrow: ${where}, at ${time(m.at, e.flight.off_zone)}${clockOf(e.flight)}.`;
});

/** Eight goals with a sky worth flying for, cheap ones first. */
const cards = computed(() =>
  goals.value
    .filter((g) => g.flights[0] && (g.flights[0].moments.length || g.flights[0].sights.length > 2))
    .sort((a, b) => a.price / Math.sqrt(a.minutes) - b.price / Math.sqrt(b.minutes))
    .slice(0, 6),
);
function fly(g: Goal) {
  Object.assign(plan, { from: 'DXB', to: g.to, out: g.date, back: '', chosen: [] });
  void router.push({ path: '/flights', query: query() });
}

const wings = computed(() => plane('A359').seats.filter((s: Seat) => s.kind === 'window').length);
</script>

<template>
  <div>
    <section class="hero dark">
      <div class="sky">
        <SkyLine v-if="evening" v-model="at" :flight="evening.flight" :view="evening.view" :looking="side" :ground="0.09" />
      </div>
      <div class="wrap over">
        <h1>Which side has the sunset?</h1>
        <p class="answer">{{ answer || '\u00a0' }}</p>
      </div>
      <div class="wrap form"><SearchForm /></div>
    </section>

    <section class="wrap windows">
      <div class="words">
        <h2>Same flight, same minute, two windows</h2>
        <p>
          Every flight has a sky of its own. Sama works it out for the day you choose: where the sun stands, on which side of the
          aircraft, how dark it gets, and which mountains go by.
        </p>
        <p v-if="night">
          This is {{ night.flight.code }} to {{ city(night.flight.to) }} tomorrow.
          {{ sky({ flight: night.flight, ...night.view }) }}. Drag along the sky and look out of both sides.
        </p>
      </div>
      <TwoWindows v-if="night" :flight="night.flight" :view="night.view" wing />
    </section>

    <section class="air dark">
      <div class="wrap">
        <div class="words">
          <h2>In the air now</h2>
          <p v-if="air" class="big mono">{{ air.planes.length }}</p>
          <p>
            aircraft between {{ world.airports.length }} airports. The dark side of the earth is where the sun has set at this
            minute, in four steps, the way it really gets dark.
          </p>
          <ul v-if="rows.length" class="next">
            <li v-for="r in rows.slice(0, 5)" :key="r.flight.id">
              <span class="mono">{{ time(r.status.off, r.flight.off_zone) }}</span>
              <RouterLink :to="`/flight/${r.flight.id}`">{{ city(r.flight.to) }}</RouterLink>
              <span>{{ r.status.gate ? `Gate ${r.status.gate}` : '' }}</span>
              <span>{{ phase(r.status).en }}</span>
            </li>
          </ul>
          <p class="go">
            <RouterLink class="btn sign" to="/map">Open the map <Icon name="arrow" /></RouterLink>
            <RouterLink class="btn line" to="/board">Departures</RouterLink>
          </p>
        </div>
        <div class="ball">
          <Globe
            v-if="air"
            :planes="air.planes"
            :sun="air.sun"
            :centre="[52, 22]"
            @update:chosen="(id) => router.push(`/flight/${id}`)"
          />
        </div>
      </div>
    </section>

    <section class="wrap cheap">
      <h2>Skies that cost little</h2>
      <p class="quiet">From Dubai, one way, with everything the airports take. The picture is the sky of that very flight.</p>
      <ul>
        <li v-for="g in cards" :key="g.to">
          <button type="button" @click="fly(g)">
            <span class="pic">
              <SkyPrint
                :strip="g.flights[0]!.strip"
                :looking="better(g.flights[0]!)"
                :name="g.flights[0]!.flight.id"
                :moon="g.flights[0]!.moon"
                :span="[g.flights[0]!.flight.off, g.flights[0]!.flight.on]"
              />
            </span>
            <span class="name">
              <b>{{ city(g.to) }}</b>
              <span lang="ar">{{ airport(g.to).city_ar }}</span>
            </span>
            <span class="what">{{ sky(g.flights[0]!) }}</span>
            <span class="price"
              ><span><small>AED</small> {{ money(g.price) }}</span>
              <span>{{ shortDay(g.date) }}, {{ duration(g.minutes) }}</span></span
            >
          </button>
        </li>
      </ul>
    </section>

    <section class="wrap how">
      <h2>What happens behind the picture</h2>
      <dl>
        <div>
          <dt>The sun is where the almanac puts it</dt>
          <dd>
            Its height is worked out at 96 points of the great circle, with the wind, the time zone and the horizon that sinks
            away as one climbs. 44 sunrises, sunsets and twilights in eleven cities agree to the minute with the tables of the US
            Naval Observatory.
          </dd>
        </div>
        <div>
          <dt>A seat has one owner</dt>
          <dd>
            We killed the server 29 times in twelve seconds, while 24 people fought over the same seats and the bank lost every
            second answer. 550 tickets were sold, each with a seat of its own, and the bank had taken exactly what they cost.
          </dd>
        </div>
        <div>
          <dt>You need not wait for the day</dt>
          <dd>
            Put the clock at the top forward and live through it: check-in, gate, boarding, take-off, landing. All
            {{ world.flights.toLocaleString('en') }} flights of a week follow from the hour.
          </dd>
        </div>
        <div>
          <dt>You can spoil it, too</dt>
          <dd>
            At the <RouterLink to="/desk">operations desk</RouterLink> you delay a flight, move its gate or cancel it. Your
            passengers hear of it at once. So do those of the next flight, because it waits for the same aircraft: there are only
            <RouterLink to="/fleet">{{ world.aircraft }} of them</RouterLink>.
          </dd>
        </div>
      </dl>
      <p class="quiet">{{ wings }} window seats in one Airbus A350-900, and each of them has another view.</p>
    </section>
  </div>
</template>

<style scoped>
.hero {
  position: relative;
  display: grid;
  grid-template-rows: 1fr auto;
  min-height: min(46rem, calc(100dvh - 4rem));
  padding: clamp(2.2rem, 6vh, 4.6rem) 0 3.4rem;
  background: var(--night);
  color: #fff;
}
.sky {
  position: absolute;
  inset: 0;
}
/* Printed on the day side of the sky, in the darkest ink. */
.over {
  position: relative;
  pointer-events: none;
  color: var(--night);
}
h1 {
  max-width: 11ch;
  font-size: clamp(2.9rem, 8.2vw, 7rem);
  line-height: 0.94;
}
.answer {
  margin-top: 1.1rem;
  max-width: 26rem;
  font-size: clamp(1.1rem, 1.7vw, 1.4rem);
  font-weight: 600;
  line-height: 1.35;
}
.form {
  position: relative;
  margin-top: 5.6rem;
  z-index: 2;
}
.windows {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: clamp(1.5rem, 5vw, 5rem);
  align-items: center;
  padding: clamp(3.5rem, 9vw, 7rem) 0;
}
.words {
  display: grid;
  gap: 1.1rem;
  font-size: 1.1rem;
}
.air {
  background: var(--indigo);
  color: #fff;
  overflow: hidden;
}
.air .wrap {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: clamp(1rem, 4vw, 4rem);
  align-items: center;
}
.air .words {
  padding: clamp(2.5rem, 6vw, 5rem) 0;
}
.big {
  font-size: clamp(4rem, 9vw, 7.5rem);
  font-weight: 700;
  line-height: 0.85;
  color: var(--amber);
}
.ball {
  height: clamp(22rem, 52vw, 44rem);
  margin-block: 1.5rem;
}
.next {
  font-size: 1rem;
}
.next li {
  display: grid;
  grid-template-columns: 3.6rem 1fr auto 7rem;
  gap: 0.8rem;
  padding: 0.5rem 0;
  border-top: 1px solid #ffffff3b;
}
.next li :last-child {
  text-align: end;
}
.go {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.cheap {
  padding-top: clamp(3.5rem, 9vw, 7rem);
}
.cheap ul {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.6rem 1.4rem;
  margin-top: 1.6rem;
}
.cheap li button {
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  width: 100%;
  height: 100%;
}
.pic {
  height: 10.5rem;
  overflow: hidden;
  border-radius: 6px;
}
.name {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-top: 0.8rem;
  font-size: 1.5rem;
  font-stretch: 112%;
  letter-spacing: -0.015em;
}
.name [lang] {
  font-size: 1.05rem;
}
.cheap li button:hover .name b {
  text-decoration: underline;
}
.what {
  color: var(--quiet);
}
.price {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-top: 0.55rem;
  padding-top: 0.55rem;
  border-top: 2px solid var(--night);
  font-weight: 600;
}
.price > :first-child {
  font-size: 1.3rem;
  font-weight: 750;
}
.price small {
  font-size: 0.85rem;
  font-weight: 600;
}
.how {
  display: grid;
  gap: 1.6rem;
  padding-top: clamp(3.5rem, 9vw, 7rem);
}
dl {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 3rem;
}
dl div {
  padding: 1.3rem 0 1.5rem;
  border-top: 2px solid var(--night);
}
dt {
  font-size: 1.3rem;
  font-weight: 730;
  font-stretch: 110%;
  letter-spacing: -0.012em;
}
dd {
  margin-top: 0.4rem;
}
@media (max-width: 900px) {
  .windows,
  .air .wrap {
    grid-template-columns: minmax(0, 1fr);
  }
  .air .words {
    padding-bottom: 0;
  }
  .cheap ul {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
/* A telephone is too narrow to print on: there the words stand above the picture. */
@media (max-width: 620px) {
  .hero {
    background: var(--pale);
    grid-template-rows: auto auto auto;
    min-height: 0;
  }
  .sky {
    position: relative;
    order: 1;
    height: 13rem;
    margin-top: 1.6rem;
  }
  .form {
    order: 2;
  }
  .cheap ul,
  dl {
    grid-template-columns: minmax(0, 1fr);
  }
  .form {
    margin-top: 0.8rem;
    padding-top: 2.75rem;
  }
  .next li {
    grid-template-columns: 3.2rem minmax(0, 1fr) auto;
    gap: 0.6rem;
  }
  .next li :nth-child(3) {
    display: none;
  }
  .hero {
    padding-bottom: 1.25rem;
  }
}
</style>
