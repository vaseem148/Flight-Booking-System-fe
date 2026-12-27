<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { booking, newId, order, why } from '../lib/api';
import SeatPicker from '../cabin/SeatPicker.vue';
import { plan } from '../lib/plan';
import { money, time } from '../lib/say';
import type { Booking, Meal } from '../lib/types';
import { better, MEALS } from '../lib/words';
import { city } from '../lib/world';
import SkyPrint from '../sky/SkyPrint.vue';
import Bill from '../ui/Bill.vue';
import Icon from '../ui/Icon.vue';
import PayForm from '../ui/PayForm.vue';
import Stepper from '../ui/Stepper.vue';

const [route, router] = [useRoute(), useRouter()];
const reference = String(route.params.reference);
const trip = shallowRef<Booking | null>(null);
const trouble = ref('');
const step = ref<'seats' | 'bags' | 'pay'>('seats');
const at = ref(0);
const until = ref(0);
const tick = ref(Date.now());

async function load() {
  try {
    const { it: t } = await booking(reference);
    if (t.state === 'ticketed' || t.state === 'cancelled') return void router.replace(`/trip/${reference}`);
    trip.value = t;
    until.value = Date.now() + t.seconds * 1000;
  } catch (e) {
    trouble.value = why(e);
  }
}
let timer = 0;
onMounted(() => {
  void load();
  timer = window.setInterval(() => {
    tick.value = Date.now();
    if (trip.value?.state === 'held' && until.value && tick.value > until.value + 1500) void load();
  }, 1000);
});
onBeforeUnmount(() => clearInterval(timer));
const left = computed(() => {
  const s = Math.max(0, Math.round((until.value - tick.value) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
});

const flights = computed(
  () => trip.value?.journeys.flatMap((journey) => journey.flights.map((booked) => ({ journey, booked }))) ?? [],
);
const current = computed(() => flights.value[at.value]);
const STEPS = [
  ['seats', 'Seats'],
  ['bags', 'Bags and meals'],
  ['pay', 'Payment'],
] as const;
function next() {
  if (step.value === 'seats' && at.value < flights.value.length - 1) at.value++;
  else step.value = step.value === 'seats' ? 'bags' : 'pay';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function bags(journey: number, person: number, n: number) {
  const all = [...trip.value!.journeys[journey]!.bags];
  all[person] = n;
  try {
    await order(reference, { do: 'bags', journey, bags: all }, newId());
    await load();
  } catch (e) {
    trouble.value = why(e);
  }
}
async function meals(journey: number, person: number, e: Event) {
  const all = [...trip.value!.journeys[journey]!.meals];
  all[person] = (e.target as HTMLSelectElement).value as Meal;
  try {
    await order(reference, { do: 'meals', journey, meals: all }, newId());
    await load();
  } catch (e) {
    trouble.value = why(e);
  }
}
function paid() {
  plan.chosen = [];
  void router.replace({ path: `/trip/${reference}`, query: { new: '1' } });
}
</script>

<template>
  <section class="wrap page">
    <template v-if="trip?.state === 'expired'">
      <h1>The seats are free again</h1>
      <p>We kept them for 20 minutes. Nothing was paid, and nothing is lost: search again, they may still be there.</p>
      <p><RouterLink class="btn sign" to="/">Search again</RouterLink></p>
    </template>
    <template v-else-if="trip">
      <header>
        <ol>
          <li v-for="[id, name] in STEPS" :key="id">
            <button type="button" :aria-current="step === id ? 'step' : undefined" @click="step = id">{{ name }}</button>
          </li>
        </ol>
        <p class="kept" role="timer">
          <Icon name="clock" :size="20" /> Kept for you for <b class="mono">{{ left }}</b>
        </p>
      </header>

      <div class="columns">
        <div class="main">
          <template v-if="step === 'seats' && current">
            <h1>{{ city(current.booked.flight.from) }} to {{ city(current.booked.flight.to) }}: where would you like to sit?</h1>
            <div v-if="flights.length > 1" class="tabs" role="group" aria-label="Flights">
              <button v-for="(f, i) in flights" :key="f.booked.flight.id" type="button" :aria-pressed="at === i" @click="at = i">
                <span class="tab"
                  ><SkyPrint :strip="f.booked.view.strip" :looking="better(f.booked.view)" :name="f.booked.flight.id" still
                /></span>
                <span class="code">{{ f.booked.flight.from }}–{{ f.booked.flight.to }}</span>
              </button>
            </div>
            <SeatPicker :trip="trip" :journey="current.journey" :booked="current.booked" @changed="load" />
            <button type="button" class="btn sign" @click="next">
              {{ at < flights.length - 1 ? 'Next flight' : 'Bags and meals' }} <Icon name="arrow" />
            </button>
          </template>

          <template v-else-if="step === 'bags'">
            <h1>Bags and meals</h1>
            <div v-for="(j, n) in trip.journeys" :key="n" class="bags">
              <h2>{{ city(j.from) }} to {{ city(j.to) }}</h2>
              <p>
                {{
                  j.family.bag
                    ? `${j.family.bag} kg each are included in ${j.family.name}.`
                    : `${j.family.name} comes with a cabin bag only.`
                }}
                Every other bag of up to 23 kg costs AED {{ money(j.bag) }}.
              </p>
              <ul>
                <li class="heads" aria-hidden="true"><span></span><span>Meal, free</span><span>More bags</span></li>
                <li v-for="(p, i) in trip.people" :key="i">
                  <span>{{ p.first }} {{ p.last }}</span>
                  <label v-if="p.age !== 'infant'">
                    <span class="sr">Meal for {{ p.first }}</span>
                    <select class="input" :value="j.meals[i]" @change="meals(n, i, $event)">
                      <option v-for="(name, id) in MEALS" :key="id" :value="id">{{ name }}</option>
                    </select>
                  </label>
                  <span v-else class="quiet">Warm milk on request</span>
                  <Stepper :model-value="j.bags[i] ?? 0" :max="3" what="bag" @update:model-value="(v) => bags(n, i, v)" />
                </li>
              </ul>
            </div>
            <button type="button" class="btn sign" @click="next">Payment <Icon name="arrow" /></button>
          </template>

          <template v-else>
            <h1>Pay by card</h1>
            <div class="card">
              <PayForm :key="trip.total" :reference="reference" :order="{ do: 'buy' }" :amount="trip.total" @done="paid" />
            </div>
          </template>
          <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>
        </div>

        <aside aria-label="What it costs">
          <div v-for="(j, n) in trip.journeys" :key="n" class="strips">
            <SkyPrint
              v-for="f in j.flights"
              :key="f.flight.id"
              :strip="f.view.strip"
              :looking="better(f.view)"
              :name="f.flight.id"
              :moon="f.view.moon"
              :span="[f.flight.off, f.flight.on]"
              still
            />
            <p>
              <b class="code">{{ j.from }}</b> {{ time(j.flights[0]!.flight.off, j.flights[0]!.flight.off_zone) }}
              <span
                >{{ time(j.flights.at(-1)!.flight.on, j.flights.at(-1)!.flight.on_zone) }} <b class="code">{{ j.to }}</b></span
              >
            </p>
          </div>
          <Bill :trip="trip" />
        </aside>
      </div>
    </template>
    <p v-else-if="trouble" class="wrong">{{ trouble }}</p>
  </section>
</template>

<style scoped>
.page {
  display: grid;
  gap: 1.3rem;
  padding-top: 1.6rem;
}
header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem 2rem;
}
ol {
  display: flex;
  gap: 0.3rem;
}
ol button {
  min-height: 2.75rem;
  padding: 0 1rem;
  border-bottom: 4px solid var(--line);
  font-weight: 650;
}
ol button[aria-current] {
  border-color: var(--night);
}
.kept {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 18rem;
  gap: 2.4rem;
  align-items: start;
}
.main {
  display: grid;
  gap: 1.1rem;
}
.main > .btn {
  justify-self: start;
  font-size: 1.1rem;
}
h1 {
  font-size: clamp(1.8rem, 3.4vw, 2.7rem);
}
.tabs {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
}
.tabs button {
  flex: 0 0 9.5rem;
  display: grid;
  gap: 0.35rem;
  padding: 0.35rem;
  border-radius: 7px;
  background: var(--paper);
  text-align: center;
}
.tab {
  height: 2.6rem;
  border-radius: 4px;
  overflow: hidden;
}
.tabs button[aria-pressed='true'] {
  background: var(--night);
  color: #fff;
}
.bags,
.card {
  display: grid;
  gap: 0.7rem;
  padding: 1.3rem;
  border-radius: 8px;
  background: var(--paper);
}
.bags h2 {
  font-size: 1.35rem;
}
.bags li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 13rem) auto;
  gap: 0.4rem 1rem;
  align-items: center;
  padding: 0.5rem 0;
  border-top: 1px solid var(--line);
  font-weight: 600;
}
.bags li.heads {
  padding: 0.4rem 0 0.2rem;
  border: 0;
  font-size: 0.88rem;
  font-weight: 500;
  color: var(--quiet);
}
.bags li.heads span:last-child {
  width: 7.9rem;
}
.card {
  max-width: 34rem;
}
aside {
  position: sticky;
  top: 1rem;
  display: grid;
  gap: 1rem;
  padding: 1.1rem;
  border-radius: 8px;
  background: var(--paper);
}
.strips {
  display: grid;
  grid-auto-flow: column;
  gap: 2px;
}
.strips :deep(.print) {
  height: 3.6rem;
}
.strips p {
  grid-row: 2;
  grid-column: 1 / -1;
  display: flex;
  gap: 0.4rem;
  font-size: 0.95rem;
}
.strips p span {
  margin-inline-start: auto;
}
@media (max-width: 1080px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
  aside {
    position: static;
  }
}
@media (max-width: 620px) {
  .bags li {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .bags li > :first-child {
    grid-column: 1 / -1;
  }
  .bags .heads > :first-child {
    display: none;
  }
}
@media (max-width: 380px) {
  ol button {
    padding: 0 0.6rem;
    font-size: 0.92rem;
    white-space: nowrap;
  }
}
</style>
