<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Globe, { type InAir, type Pin } from '../globe/Globe.vue';
import { get, listen } from '../lib/api';
import { ahead } from '../lib/clock';
import { plan, query } from '../lib/plan';
import { count, duration, money, shortDay, time } from '../lib/say';
import type { FlightWithView } from '../lib/types';
import { better, sky } from '../lib/words';
import { airport, city } from '../lib/world';
import SkyPrint from '../sky/SkyPrint.vue';
import AirportField from '../ui/AirportField.vue';
import Icon from '../ui/Icon.vue';

interface Goal {
  to: string;
  price: number;
  date: string;
  minutes: number;
  stops: number;
  flights: FlightWithView[];
}
const [route, router] = [useRoute(), useRouter()];
const mode = ref<'air' | 'goals'>(route.query.to === 'anywhere' ? 'goals' : 'air');
const globe = ref<InstanceType<typeof Globe>>();
const air = shallowRef<{ planes: InAir[]; sun: [number, number] } | null>(null);
const goals = shallowRef<Goal[]>([]);
const from = ref('DXB');
const most = ref(2500);
const chosen = ref('');
const goal = ref('');

async function load() {
  air.value = await get<{ planes: InAir[]; sun: [number, number] }>('/api/air').catch(() => air.value);
}
async function explore() {
  goals.value = await get<Goal[]>(`/api/explore?from=${from.value}`).catch(() => []);
}
let [timer, quiet] = [0, () => {}];
onMounted(() => {
  void load();
  if (mode.value === 'goals') void explore();
  timer = window.setInterval(() => !document.hidden && void load(), 12_000);
  quiet = listen(() => void load());
});
onBeforeUnmount(() => (clearInterval(timer), quiet()));
watch(ahead, () => (load(), explore()));
watch([mode, from], () => {
  if (mode.value === 'goals') void explore();
  goal.value = '';
});

const plane = computed(() => air.value?.planes.find((p) => p.flight.id === chosen.value));
const planes = computed(() => (mode.value === 'air' ? (air.value?.planes ?? []) : []));
const reachable = computed(() => goals.value.filter((g) => g.price <= most.value * 100).sort((a, b) => a.price - b.price));
const pins = computed<Pin[] | undefined>(() =>
  mode.value === 'goals' ? reachable.value.map((g) => ({ code: g.to, text: money(g.price), worth: -g.price })) : undefined,
);
const picked = computed(() => goals.value.find((g) => g.to === goal.value));
const sorted = computed(() => [...planes.value].sort((a, b) => a.on - b.on));
function look(code: string) {
  goal.value = code;
  globe.value?.look([airport(code).lon, airport(code).lat]);
}
function show(p: InAir) {
  chosen.value = p.flight.id;
  globe.value?.look([p.lon, p.lat]);
}
function fly(g: Goal) {
  Object.assign(plan, { from: from.value, to: g.to, out: g.date, back: '', chosen: [] });
  void router.push({ path: '/flights', query: query() });
}
</script>

<template>
  <section class="map dark">
    <div class="ball">
      <Globe
        ref="globe"
        v-model:chosen="chosen"
        :planes="planes"
        :sun="air?.sun"
        :pins="pins"
        :from="mode === 'goals' ? from : undefined"
        :centre="[56, 20]"
        :zoom="1.08"
        :still="mode === 'goals' || !!chosen"
        @pin="look"
      />
      <p class="zoom">
        <button type="button" aria-label="Closer" @click="globe?.zoomBy(1.35)"><Icon name="plus" /></button>
        <button type="button" aria-label="Further away" @click="globe?.zoomBy(0.74)"><Icon name="minus" /></button>
      </p>
    </div>
    <div class="side">
      <div class="switch" role="group" aria-label="What the map shows">
        <button type="button" :aria-pressed="mode === 'air'" @click="mode = 'air'">In the air now</button>
        <button type="button" :aria-pressed="mode === 'goals'" @click="mode = 'goals'">Where could I go?</button>
      </div>

      <template v-if="mode === 'air'">
        <h1 class="sr">In the air now</h1>
        <article v-if="plane" class="one">
          <button type="button" class="shut" aria-label="Close" @click="chosen = ''"><Icon name="close" /></button>
          <h2>{{ city(plane.flight.from) }} to {{ city(plane.flight.to) }}</h2>
          <p>
            {{ plane.flight.code }}. {{ time(plane.off, plane.flight.off_zone) }} to {{ time(plane.on, plane.flight.on_zone) }},
            lands in {{ duration(Math.max(1, (plane.on - 480 - (air ? Date.now() / 1000 + ahead : 0)) / 60)) }}.
          </p>
          <progress :value="plane.done" max="1" :aria-label="`${Math.round(plane.done * 100)} per cent of the way`" />
          <RouterLink class="btn sign small" :to="`/flight/${plane.flight.id}`"
            >Look out of its windows <Icon name="arrow"
          /></RouterLink>
        </article>
        <p v-else class="lead">
          <b>{{ count(planes.length, 'aircraft', 'aircraft') }}</b> on their way. Touch one.
        </p>
        <ul class="list">
          <li v-for="p in sorted" :key="p.flight.id">
            <button type="button" :aria-pressed="chosen === p.flight.id" @click="show(p)">
              <span class="code">{{ p.flight.from }}–{{ p.flight.to }}</span>
              <span>{{ city(p.flight.to === 'DXB' ? p.flight.from : p.flight.to) }}</span>
              <span class="mono">{{ time(p.on, p.flight.on_zone) }}</span>
            </button>
          </li>
        </ul>
      </template>

      <template v-else>
        <h1 class="sr">Where could I go?</h1>
        <AirportField v-model="from" class="where" label="From" />
        <label class="field">
          <span
            >For up to <b class="mono">AED {{ most.toLocaleString('en') }}</b
            >, one way, within two months</span
          >
          <input v-model.number="most" type="range" min="200" max="6000" step="50" />
        </label>
        <article v-if="picked" class="one">
          <button type="button" class="shut" aria-label="Close" @click="goal = ''"><Icon name="close" /></button>
          <div class="strips">
            <SkyPrint
              v-for="f in picked.flights"
              :key="f.flight.id"
              :strip="f.strip"
              :looking="better(f)"
              :name="f.flight.id"
              :moon="f.moon"
              :span="[f.flight.off, f.flight.on]"
            />
          </div>
          <h2>{{ city(picked.to) }}</h2>
          <p>
            {{ shortDay(picked.date) }}, {{ duration(picked.minutes) }}{{ picked.stops ? ', by way of Dubai' : ', direct' }}.
            {{ sky(picked.flights.at(-1)!) }}.
          </p>
          <button type="button" class="btn sign small" @click="fly(picked)">
            AED {{ money(picked.price) }} <Icon name="arrow" />
          </button>
        </article>
        <p v-else class="lead">
          <b>{{ count(reachable.length, 'city', 'cities') }}</b> for that.
        </p>
        <ul class="list">
          <li v-for="g in reachable" :key="g.to">
            <button type="button" :aria-pressed="goal === g.to" @click="look(g.to)">
              <span class="code">{{ g.to }}</span>
              <span>{{ city(g.to) }}</span>
              <span class="mono">{{ money(g.price) }}</span>
            </button>
          </li>
        </ul>
      </template>
    </div>
  </section>
</template>

<style scoped>
.map {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 25rem;
  height: calc(100dvh - 4rem);
  min-height: 38rem;
  margin-bottom: -5rem;
  background: var(--indigo);
  color: #fff;
}
.ball {
  position: relative;
  min-height: 0;
}
.zoom {
  position: absolute;
  left: 1rem;
  bottom: 1rem;
  display: grid;
  gap: 0.3rem;
}
.zoom button {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 5px;
  background: var(--night);
}
.side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-height: 0;
  padding: 1.2rem;
  background: var(--night);
}
.switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.3rem;
}
.switch button {
  min-height: 2.9rem;
  border-radius: 5px;
  background: #ffffff1f;
  font-weight: 650;
  text-align: center;
}
.switch button[aria-pressed='true'] {
  background: var(--amber);
  color: var(--night);
}
.lead {
  font-size: 1.15rem;
}
.lead b {
  color: var(--amber);
}
.where {
  border-radius: 6px;
  background: var(--paper);
  color: var(--ink);
}
.field {
  font-weight: 500;
}
.field b {
  color: var(--amber);
}
input[type='range'] {
  width: 100%;
  height: 2rem;
  accent-color: var(--amber);
}
.one {
  position: relative;
  display: grid;
  gap: 0.7rem;
  padding: 1rem;
  border-radius: 8px;
  background: var(--paper);
  color: var(--ink);
}
.one h2 {
  padding-inline-end: 2.6rem;
  font-size: 1.45rem;
}
.shut {
  position: absolute;
  z-index: 2;
  top: 0.6rem;
  right: 0.6rem;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 5px;
  background: var(--wash);
}
.strips {
  display: flex;
  gap: 2px;
  height: 7rem;
  margin: -1rem -1rem 0;
  border-radius: 8px 8px 0 0;
  overflow: hidden;
}
.one .btn {
  justify-self: start;
}
progress {
  width: 100%;
  height: 0.6rem;
  appearance: none;
  border: 0;
  background: var(--mist);
}
progress::-webkit-progress-bar {
  background: var(--mist);
}
progress::-webkit-progress-value {
  background: var(--orange);
}
progress::-moz-progress-bar {
  background: var(--orange);
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.list button {
  display: grid;
  grid-template-columns: 5.6rem 1fr auto;
  gap: 0.8rem;
  align-items: center;
  width: 100%;
  min-height: 2.75rem;
  padding: 0 0.6rem;
  border-top: 1px solid #ffffff2b;
}
.list button:hover {
  background: #ffffff1a;
}
.list button[aria-pressed='true'] {
  background: var(--amber);
  color: var(--night);
}
@media (max-width: 900px) {
  .map {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: min(94vw, 58vh) auto;
    height: auto;
  }
  .list {
    max-height: 24rem;
  }
}
</style>
