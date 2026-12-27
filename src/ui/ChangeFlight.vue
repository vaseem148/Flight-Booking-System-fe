<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue';
import { get, newId, order, price, why } from '../lib/api';
import { duration, longDay, money, plusDays, time } from '../lib/say';
import type { Booking, Journey, Order, Trip } from '../lib/types';
import { better, sky } from '../lib/words';
import SkyPrint from '../sky/SkyPrint.vue';
import DayPicker from './DayPicker.vue';
import PayForm from './PayForm.vue';

const props = defineProps<{ trip: Booking; journey: Journey; index: number }>();
const emit = defineEmits<{ done: [] }>();
const day = ref(props.journey.flights[0]!.flight.date);
const options = shallowRef<{ trip: Trip; amount: number; fee: number }[] | null>(null);
const chosen = shallowRef<{ order: Order; amount: number } | null>(null);
const [trouble, busy] = [ref(''), ref(false)];
const seats = props.trip.people.filter((p) => p.age !== 'infant').length;

/** It begins with the day of the flight, and when nothing leaves on it any more, with the next one. */
let further = 3;
let asked = 0;
function pick(d: string) {
  further = 0;
  day.value = d;
}
watch(
  day,
  async (date) => {
    const turn = ++asked;
    options.value = null;
    trouble.value = '';
    try {
      const q = `from=${props.journey.from}&to=${props.journey.to}&date=${date}&people=${seats}`;
      const { trips } = await get<{ trips: Trip[] }>(`/api/search?${q}`);
      const old = props.journey.flights.map((f) => f.flight.id).join('+');
      const all = await Promise.all(
        trips
          .filter((t) => t.id !== old && t.families.some((f) => f.family === props.journey.family.family))
          .map(async (t) => {
            const p = await price(props.trip.reference, { do: 'change', journey: props.index, offer: t.offer }).catch((e) => {
              trouble.value = why(e);
              return null;
            });
            return p?.state === 'price' ? { trip: t, amount: p.amount, fee: p.fee } : null;
          }),
      );
      if (turn !== asked) return;
      options.value = all.filter((x) => x !== null);
      if (!options.value.length && !trouble.value && further-- > 0) day.value = plusDays(date, 1);
    } catch (e) {
      if (turn !== asked) return;
      trouble.value = why(e);
      options.value = [];
    }
  },
  { immediate: true },
);

async function choose(o: { trip: Trip; amount: number }) {
  const what: Order = { do: 'change', journey: props.index, offer: o.trip.offer };
  if (o.amount > 0) {
    chosen.value = { order: what, amount: o.amount };
    return;
  }
  busy.value = true;
  try {
    await order(props.trip.reference, what, newId());
    emit('done');
  } catch (e) {
    trouble.value = why(e);
  }
  busy.value = false;
}
const cost = (n: number) => (n > 0 ? `AED ${money(n)} more` : n < 0 ? `AED ${money(-n)} back` : 'Costs nothing');
</script>

<template>
  <div v-if="chosen">
    <PayForm :reference="trip.reference" :order="chosen.order" :amount="chosen.amount" @done="emit('done')" />
  </div>
  <div v-else class="change">
    <DayPicker :from="journey.from" :to="journey.to" :out="day" back="" single @pick="pick" />
    <h3>{{ longDay(day) }}</h3>
    <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>
    <p v-if="options === null" class="quiet">Looking for flights…</p>
    <p v-else-if="!options.length && !trouble">Nothing else flies there on this day with seats in {{ journey.family.name }}.</p>
    <ul v-else>
      <li v-for="o in options" :key="o.trip.id">
        <button type="button" :disabled="busy" @click="choose(o)">
          <span class="pic">
            <SkyPrint
              v-for="f in o.trip.flights"
              :key="f.flight.id"
              :strip="f.strip"
              :looking="better(f)"
              :name="f.flight.id"
              still
            />
          </span>
          <span>
            <b class="mono">
              {{ time(o.trip.flights[0]!.flight.off, o.trip.flights[0]!.flight.off_zone) }} –
              {{ time(o.trip.flights.at(-1)!.flight.on, o.trip.flights.at(-1)!.flight.on_zone) }}
            </b>
            <small>{{ duration(o.trip.minutes) }}. {{ sky(o.trip.flights[0]!) }}</small>
          </span>
          <strong
            >{{ cost(o.amount) }}<small v-if="o.fee">{{ money(o.fee) }} of it is the fee</small></strong
          >
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.change {
  display: grid;
  gap: 0.8rem;
}
ul {
  display: grid;
  gap: 0.5rem;
}
li button {
  display: grid;
  grid-template-columns: 10rem 1fr auto;
  align-items: center;
  gap: 1rem;
  width: 100%;
  padding-inline-end: 1rem;
  border-radius: 6px;
  overflow: hidden;
  background: var(--wash);
}
li button:hover {
  background: var(--straw);
}
.pic {
  display: flex;
  gap: 2px;
  height: 4.4rem;
}
small {
  display: block;
  font-weight: 400;
}
strong {
  text-align: end;
}
@media (max-width: 620px) {
  li button {
    grid-template-columns: 1fr auto;
    padding-bottom: 0.6rem;
  }
  .pic {
    grid-column: 1 / -1;
  }
  li button > :not(.pic) {
    padding-inline-start: 0.8rem;
  }
}
</style>
