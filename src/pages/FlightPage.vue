<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import Globe, { type InAir } from '../globe/Globe.vue';
import { get, listen, why } from '../lib/api';
import { ahead, now } from '../lib/clock';
import { plan, query } from '../lib/plan';
import { day, duration, time } from '../lib/say';
import type { Flight, InShort, Status, View } from '../lib/types';
import { advice, better, clockOf, moment, phase, sky } from '../lib/words';
import { city, plane } from '../lib/world';
import SkyLine from '../sky/SkyLine.vue';
import SkyPrint from '../sky/SkyPrint.vue';
import TwoWindows from '../sky/TwoWindows.vue';
import Icon from '../ui/Icon.vue';

interface One {
  flight: Flight;
  view: View;
  status: Status;
  seats: number;
  taken: number;
  sun: [number, number];
  /** What the same aircraft flies before and afterwards. */
  before: InShort | null;
  after: InShort | null;
}
const [route, router] = [useRoute(), useRouter()];
const one = shallowRef<One | null>(null);
const trouble = ref('');
const at = ref(0);

async function load() {
  try {
    const got = await get<One>(`/api/flights/${String(route.params.id)}`);
    const first = !one.value;
    one.value = got;
    const { status: s } = got;
    if (first || s.state === 'air') at.value = moment(s, got.view, now.value);
  } catch (e) {
    trouble.value = why(e);
  }
}
let [timer, quiet] = [0, () => {}];
onMounted(() => {
  void load();
  timer = window.setInterval(() => !document.hidden && void load(), 15_000);
  quiet = listen(() => void load());
});
onBeforeUnmount(() => (clearInterval(timer), quiet()));
watch(ahead, () => ((one.value = null), load()));

/** The flight as it is today, with its delay. */
const real = computed(() => (one.value ? { ...one.value.flight, off: one.value.status.off, on: one.value.status.on } : null));
const flying = computed<InAir[]>(() => {
  const o = one.value;
  return o
    ? [
        {
          flight: o.flight,
          lat: o.status.lat,
          lon: o.status.lon,
          heading: o.status.heading,
          done: o.status.done,
          off: o.status.off,
          on: o.status.on,
        },
      ]
    : [];
});
const middle = computed<[number, number]>(() => {
  const p = one.value?.view.path;
  const m = p?.[Math.floor(p.length / 2)];
  return m ? [m[1], m[0]] : [55, 25];
});
const headline = computed(() => {
  const s = one.value!.status;
  if (s.state === 'air') return `${duration(Math.max(1, (s.on - 480 - now.value) / 60))} to ${city(one.value!.flight.to)}`;
  if (s.delay > 10 && ['scheduled', 'checkin'].includes(s.state)) return `${s.delay} minutes late`;
  return phase(s).en;
});
/** What passes by, in the order in which it does. */
const events = computed(() => {
  const o = one.value;
  if (!o) return [];
  const upper = (t: string) => t[0]!.toUpperCase() + t.slice(1);
  const { off, on } = o.status;
  return [
    { at: off, what: `Leaves ${city(o.flight.from)}`, side: '', more: '' },
    ...o.view.moments.map((m) => ({ at: m.at, what: upper(m.what), side: m.side, more: '' })),
    ...o.view.sights.map((s) => ({ at: s.at, what: upper(s.name), side: s.side, more: `${s.km} km away` })),
    ...(o.view.moon
      ? [{ at: o.view.moon.from, what: 'The moon', side: o.view.moon.side, more: `${o.view.moon.lit} per cent of it lit` }]
      : []),
    {
      at: on,
      what: `Arrives in ${city(o.flight.to)}`,
      side: '',
      more: clockOf(o.flight) && `where it is ${time(on, o.flight.on_zone)}`,
    },
  ].sort((a, b) => a.at - b.at);
});
const line = computed<InShort[]>(() => {
  const o = one.value;
  return o ? [o.before, { flight: o.flight, status: o.status, strip: o.view.strip }, o.after].filter((x) => x !== null) : [];
});
/** Where the aircraft is while people wait for it at the gate. */
const whereabouts = computed(() => {
  const { before: b, flight, status } = one.value!;
  if (!b || ['taxiing', 'air', 'landed', 'arrived', 'cancelled'].includes(status.state))
    return 'One aircraft, one sky after the other.';
  const [there, here] = [city(b.flight.from), city(flight.from)];
  const same = day(b.status.on, b.flight.on_zone) === day(status.off, flight.off_zone);
  const comes = `at ${time(b.status.on, b.flight.on_zone)}${same ? '' : ` on ${day(b.status.on, b.flight.on_zone)}`}`;
  switch (b.status.state) {
    case 'cancelled':
      return `${b.flight.code} from ${there} is cancelled, so a spare aircraft goes.`;
    case 'taxiing':
    case 'air':
      return `It is on its way from ${there} and comes to the gate ${comes}.`;
    case 'landed':
    case 'arrived':
      return `It came in from ${there} ${comes}. Now it stands in ${here}.`;
    default:
      return `It comes in from ${there} ${comes}.`;
  }
});
function book() {
  const f = one.value!.flight;
  Object.assign(plan, { from: f.from, to: f.to, out: f.date, back: '', chosen: [] });
  void router.push({ path: '/flights', query: query() });
}
const later = computed(() =>
  one.value ? one.value.status.off - now.value > 5400 && one.value.status.state !== 'cancelled' : false,
);
</script>

<template>
  <div>
    <template v-if="one && real">
      <section class="hero dark">
        <div class="wrap">
          <p>
            <b class="code">{{ one.flight.code }}</b> {{ city(one.flight.from) }} to {{ city(one.flight.to) }},
            {{ day(one.status.off, one.flight.off_zone) }}
          </p>
          <h1>{{ headline }}</h1>
          <p v-if="one.status.why" class="why">{{ one.status.why }}</p>
        </div>
        <div class="sky">
          <SkyLine v-model="at" :flight="real" :view="one.view" :looking="better(one.view)" />
        </div>
        <dl class="wrap">
          <div>
            <dt>Leaves</dt>
            <dd class="mono">{{ time(one.status.off, one.flight.off_zone) }}</dd>
          </div>
          <div>
            <dt>Arrives</dt>
            <dd class="mono">{{ time(one.status.on, one.flight.on_zone) }}</dd>
          </div>
          <div>
            <dt>Gate</dt>
            <dd>{{ one.status.gate ?? 'later' }}</dd>
          </div>
          <div>
            <dt>Height</dt>
            <dd class="mono">{{ one.status.feet.toLocaleString('en') }} ft</dd>
          </div>
          <div>
            <dt>Speed</dt>
            <dd class="mono">{{ one.status.speed }} km/h</dd>
          </div>
          <div>
            <dt>Aircraft</dt>
            <dd>{{ plane(one.flight.craft).name }}, {{ one.status.tail }}</dd>
          </div>
          <div>
            <dt>Seats taken</dt>
            <dd class="mono">{{ one.taken }} of {{ one.seats }}</dd>
          </div>
        </dl>
      </section>

      <section class="wrap both">
        <div>
          <h2>Out of the windows</h2>
          <p>{{ sky({ flight: one.flight, ...one.view }) }}. {{ advice(one.view) ? `${advice(one.view)}.` : '' }}</p>
          <TwoWindows
            :key="one.flight.id + ahead"
            :flight="real"
            :view="one.view"
            wing
            :start="one.status.state === 'air' ? at : undefined"
          />
          <button v-if="later" type="button" class="btn sign" @click="book">Book this flight <Icon name="arrow" /></button>
        </div>
        <div>
          <h2>What passes by</h2>
          <p>{{ clockOf(one.flight) ? `All times on the clock of ${city(one.flight.from)}.` : 'Clouds not included.' }}</p>
          <ol>
            <li v-for="(e, i) in events" :key="i" :class="e.side">
              <time class="mono">{{ time(e.at, one.flight.off_zone) }}</time>
              <b>{{ e.what }}</b>
              <span>{{ [e.side === 'middle' ? 'straight ahead' : e.side, e.more].filter(Boolean).join(', ') }}</span>
            </li>
          </ol>
        </div>
      </section>

      <section class="wrap same">
        <h2>{{ one.status.tail }}, before and after</h2>
        <p>{{ whereabouts }}</p>
        <ul>
          <template v-for="(x, i) in line" :key="x.flight.id">
            <li v-if="i" class="ground">
              <b class="code">{{ x.flight.from }}</b>
              <span>{{ duration((x.status.off - line[i - 1]!.status.on) / 60) }}</span>
            </li>
            <li :class="{ here: x.flight.id === one.flight.id }" :style="{ flexGrow: x.flight.on - x.flight.off }">
              <component
                :is="x.flight.id === one.flight.id ? 'div' : RouterLink"
                :to="x.flight.id === one.flight.id ? undefined : `/flight/${x.flight.id}`"
              >
                <span class="pic">
                  <SkyPrint
                    :strip="x.strip"
                    looking="left"
                    :name="x.flight.id"
                    :span="[x.flight.off, x.flight.on]"
                    :label="`The sky of ${x.flight.code}`"
                  />
                </span>
                <b>{{ city(x.flight.from) }} to {{ city(x.flight.to) }}</b>
                <span class="mono">
                  {{ time(x.status.off, x.flight.off_zone) }} to {{ time(x.status.on, x.flight.on_zone) }},
                  {{ day(x.status.off, x.flight.off_zone) }}
                </span>
                <span>{{ x.flight.code }}, {{ phase(x.status).en.toLowerCase() }}</span>
              </component>
            </li>
          </template>
        </ul>
      </section>

      <section class="track dark">
        <Globe :planes="flying" :chosen="one.flight.id" :sun="one.sun" :centre="middle" :zoom="1.25" still />
      </section>
    </template>
    <section v-else-if="trouble" class="wrap none">
      <h1>No such flight</h1>
      <p>{{ trouble }}</p>
      <p><RouterLink class="btn sign" to="/board">See the board</RouterLink></p>
    </section>
    <div v-else class="waiting" />
  </div>
</template>

<style scoped>
.hero {
  background: var(--night);
  color: #fff;
  padding-top: 2.4rem;
}
.hero .code {
  color: var(--amber);
}
h1 {
  margin: 0.5rem 0 1.2rem;
}
.why {
  margin: -0.6rem 0 1.2rem;
}
.sky {
  height: clamp(12rem, 27vw, 22rem);
}
dl {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem 2.4rem;
  padding: 1.3rem 0 1.5rem;
}
dt {
  font-size: 0.88rem;
  color: var(--pale);
}
dd {
  font-size: 1.15rem;
  font-weight: 650;
}
.both {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: clamp(2rem, 6vw, 5rem);
  padding: clamp(2.5rem, 6vw, 5rem) 0;
}
.both > div {
  display: grid;
  gap: 1.1rem;
  align-content: start;
}
.both .btn {
  justify-self: start;
}
ol li {
  display: grid;
  grid-template-columns: 4.2rem 1fr;
  gap: 0 0.8rem;
  padding: 0.7rem 0 0.8rem;
  border-top: 2px solid var(--night);
}
ol time {
  grid-row: span 2;
  font-weight: 700;
}
ol b {
  font-size: 1.1rem;
  line-height: 1.3;
}
ol b::first-letter {
  text-transform: uppercase;
}
.same {
  display: grid;
  gap: 1rem;
  padding-bottom: clamp(2.5rem, 6vw, 5rem);
}
.same ul {
  display: flex;
  margin-top: 0.6rem;
}
/* As long as the flight takes, so that it is one long sky with pieces of ground in between. */
.same li {
  flex: 1 1 11rem;
  min-width: 0;
}
.same li > * {
  display: grid;
  line-height: 1.4;
  text-decoration: none;
}
.same .pic {
  height: 8.5rem;
  margin-bottom: 0.7rem;
}
.same b {
  font-size: 1.1rem;
}
.same a:hover b {
  text-decoration: underline;
}
.same .here .pic {
  outline: 4px solid var(--amber);
}
.same .ground {
  flex: 0 0 5.2rem;
  display: grid;
  align-content: center;
  justify-items: center;
  height: 8.5rem;
  font-size: 0.9rem;
}
@media (max-width: 760px) {
  .same ul {
    display: grid;
  }
  .same .ground {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    height: 3.4rem;
  }
}
.track {
  height: clamp(24rem, 60vw, 46rem);
  margin-bottom: -5rem;
  background: var(--indigo);
}
.none {
  display: grid;
  gap: 1.2rem;
  padding: 5rem 0;
}
.waiting {
  height: 34rem;
  background: var(--night);
}
@media (max-width: 860px) {
  .both {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
