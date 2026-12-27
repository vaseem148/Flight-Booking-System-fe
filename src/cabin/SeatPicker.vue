<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { get, keyOf, newId, order, price, why } from '../lib/api';
import { money } from '../lib/say';
import type { BookedFlight, Booking, Journey, Order, Place, Seat } from '../lib/types';
import { advice } from '../lib/words';
import { plane } from '../lib/world';
import SkyLine from '../sky/SkyLine.vue';
import WindowView from '../sky/WindowView.vue';
import { better } from '../lib/words';
import Cabin from './Cabin.vue';

const props = defineProps<{ trip: Booking; journey: Journey; booked: BookedFlight }>();
const emit = defineEmits<{ changed: []; pay: [order: Order, amount: number] }>();

const map = shallowRef<{ craft: string; taken: string; prices: number[]; own: Place[] } | null>(null);
const trouble = ref('');
const busy = ref(false);
const seated = computed(() => props.trip.people.map((p, i) => ({ ...p, i })).filter((p) => p.age !== 'infant'));
const who = ref(seated.value[0]?.i ?? 0);
const over = ref<Seat | null>(null);
const at = ref(0.45);
const flight = computed(() => props.booked.flight);
const craft = computed(() => plane(flight.value.craft));

async function load() {
  try {
    map.value = await get(`/api/flights/${flight.value.id}/seats?booking=${props.trip.reference}`, keyOf(props.trip.reference));
    trouble.value = '';
  } catch (e) {
    trouble.value = why(e);
  }
}
watch(
  () => flight.value.id,
  () => {
    map.value = null;
    who.value = seated.value[0]?.i ?? 0;
    const m = props.booked.view.moments[0];
    at.value = m ? Math.max(0, Math.min(1, (m.at - flight.value.off) / (flight.value.on - flight.value.off) - 0.02)) : 0.45;
    void load();
  },
  { immediate: true },
);

const initials = (i: number) => {
  const p = props.trip.people[i]!;
  return `${p.first[0]}${p.last[0]}`.toUpperCase();
};
const seatOf = (person: number) => map.value?.own.find((p) => p.person === person)?.seat ?? '';
const own = computed(() => Object.fromEntries((map.value?.own ?? []).map((p) => [p.seat, initials(p.person)])));
const shown = computed(() => over.value ?? craft.value.seats.find((s) => s.name === seatOf(who.value)) ?? null);
const cost = (s: Seat) => map.value?.prices[craft.value.seats.findIndex((x) => x.name === s.name)] ?? 0;
const side = computed(() => (shown.value?.kind === 'window' && shown.value.side !== 'middle' ? shown.value.side : null));
const says = computed(() => {
  const s = shown.value;
  if (!s) return '';
  const where =
    s.kind === 'window'
      ? `Window on the ${s.side}${s.wing ? ', over the wing' : ''}`
      : s.kind === 'aisle'
        ? 'On the aisle'
        : 'In the middle';
  return `${where}${s.room ? ', more room for the legs' : ''}`;
});

async function pick(s: Seat) {
  const other = map.value?.own.find((p) => p.seat === s.name);
  if (other && other.person === who.value) return;
  // Two of the same party change places.
  const picks = [{ person: who.value, seat: s.name }];
  if (other) picks.push({ person: other.person, seat: seatOf(who.value) });
  const what: Order = { do: 'seats', flight: flight.value.id, picks };
  busy.value = true;
  trouble.value = '';
  try {
    const cost = await price(props.trip.reference, what);
    if (cost.state === 'price' && cost.amount > 0) emit('pay', what, cost.amount);
    else {
      await order(props.trip.reference, what, newId());
      const next = seated.value.find((p) => p.i > who.value);
      if (next && !other) who.value = next.i;
      emit('changed');
      await load();
    }
  } catch (e) {
    trouble.value = why(e);
    await load();
  }
  busy.value = false;
}
defineExpose({ load });
</script>

<template>
  <div class="picker" :aria-busy="busy">
    <div class="people" role="group" aria-label="Who sits where">
      <button v-for="p in seated" :key="p.i" type="button" :aria-pressed="who === p.i" @click="who = p.i">
        {{ p.first }} <b class="mono">{{ seatOf(p.i) || '…' }}</b>
      </button>
    </div>
    <p v-if="advice(booked.view)" class="advice">{{ advice(booked.view) }}.</p>
    <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>

    <div v-if="map" class="stage">
      <figure class="left" :class="{ dim: side === 'right' }">
        <WindowView
          :strip="booked.view.strip"
          looking="left"
          :at="at"
          :name="flight.id"
          :wing="side === 'left' && !!shown?.wing"
        />
        <figcaption>Left</figcaption>
      </figure>
      <Cabin
        :plane="craft"
        :taken="map.taken"
        :prices="map.prices"
        :cabin="journey.family.cabin"
        :own="own"
        :active="seatOf(who)"
        @pick="pick"
        @over="over = $event"
      />
      <figure class="right" :class="{ dim: side === 'left' }">
        <WindowView
          :strip="booked.view.strip"
          looking="right"
          :at="at"
          :name="flight.id"
          :wing="side === 'right' && !!shown?.wing"
        />
        <figcaption>Right</figcaption>
      </figure>
      <div class="about">
        <p v-if="shown">
          <strong class="mono">{{ shown.name }}</strong>
          <span>{{ says }}</span>
          <b class="mono">{{ own[shown.name] ? 'yours' : cost(shown) ? `AED ${money(cost(shown))}` : 'included' }}</b>
        </p>
      </div>
    </div>
    <div v-else class="stage empty" />

    <div class="scale">
      <SkyLine v-model="at" :flight="flight" :view="booked.view" :looking="side ?? better(booked.view)" />
    </div>
    <ul class="legend">
      <li class="plain">Seat</li>
      <li v-if="journey.family.cabin === 'economy'" class="front">Close to the door</li>
      <li v-if="journey.family.cabin === 'economy'" class="room">More room for the legs</li>
      <li class="taken">Taken</li>
    </ul>
  </div>
</template>

<style scoped>
.picker {
  display: grid;
  gap: 0.9rem;
}
.people {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.people button {
  min-height: 2.9rem;
  padding: 0 1rem;
  border-radius: 5px;
  background: var(--paper);
  font-weight: 600;
}
.people button[aria-pressed='true'] {
  background: var(--night);
  color: #fff;
}
.people b {
  margin-inline-start: 0.3rem;
}
.people button[aria-pressed='true'] b {
  color: var(--amber);
}
.advice {
  font-size: 1.1rem;
  font-weight: 650;
}
.stage {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 32rem) minmax(0, 1fr);
  gap: clamp(0.7rem, 2.4vw, 2rem);
  align-items: center;
}
.stage.empty {
  height: min(40rem, 74vh);
  border-radius: 8px;
  background: var(--mist);
}
figure {
  width: 100%;
  max-width: 10.5rem;
}
figure > :first-child {
  transition: opacity 0.2s;
}
figure.left {
  justify-self: end;
}
.dim > :first-child {
  opacity: 0.3;
}
figcaption {
  margin-top: 0.5rem;
  text-align: center;
  font-weight: 650;
}
.about {
  position: absolute;
  z-index: 2;
  left: 50%;
  bottom: 0.7rem;
  transform: translateX(-50%);
  pointer-events: none;
}
.about p {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.5rem 0.9rem;
  border-radius: 6px;
  background: var(--night);
  color: #fff;
  white-space: nowrap;
}
.about strong {
  font-size: 1.35rem;
  color: var(--amber);
}
.scale {
  height: 5.5rem;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 1.3rem;
  font-size: 0.92rem;
}
.legend li {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.legend li::before {
  content: '';
  width: 1.05rem;
  height: 1.05rem;
  border-radius: 4px 4px 2px 2px;
  background: var(--mist);
}
.legend .front::before {
  background: var(--pale);
}
.legend .room::before {
  background: var(--straw);
}
.legend .taken::before {
  background: none;
  box-shadow: inset 0 0 0 1px #9aa6b8;
}
@media (max-width: 860px) {
  .stage {
    grid-template-columns: 1fr 1fr;
  }
  .stage > :deep(.scroller) {
    grid-column: 1 / -1;
    grid-row: 2;
    height: 30rem;
  }
  figure {
    max-width: 8.5rem;
    justify-self: center !important;
  }
  .about p {
    gap: 0.5rem;
    padding: 0.4rem 0.7rem;
    font-size: 0.9rem;
  }
}
</style>
