<script setup lang="ts">
import { computed } from 'vue';
import type { Booking, Line } from '../lib/types';
import { count, money } from '../lib/say';
import { AGES } from '../lib/words';
import { city } from '../lib/world';

const props = defineProps<{ trip: Booking }>();
const text = (l: Line) => {
  if (l.what === 'fare') return count(l.count, ...AGES[l.age!]);
  if (l.what === 'charges') return 'What airports take';
  if (l.what === 'bags') return count(l.count, 'more bag');
  if (l.what === 'seats') return count(l.count, 'chosen seat');
  return l.text ?? '';
};
const groups = computed(() =>
  props.trip.journeys
    .map((j, n) => ({ name: `${city(j.from)} to ${city(j.to)}`, lines: props.trip.lines.filter((l) => l.journey === n) }))
    .concat({ name: '', lines: props.trip.lines.filter((l) => l.journey === undefined) })
    .filter((g) => g.lines.length),
);
</script>

<template>
  <div class="bill">
    <table v-for="g in groups" :key="g.name">
      <caption v-if="g.name">
        {{
          g.name
        }}
      </caption>
      <tbody>
        <tr v-for="(l, i) in g.lines" :key="i">
          <th scope="row">{{ text(l) }}</th>
          <td class="mono">{{ money(l.amount) }}</td>
        </tr>
      </tbody>
    </table>
    <p class="total">
      <span>{{ trip.state === 'held' ? 'To pay' : 'Paid' }}</span>
      <span class="mono"><small>AED</small> {{ money(trip.state === 'held' ? trip.total : trip.paid) }}</span>
    </p>
  </div>
</template>

<style scoped>
.bill {
  display: grid;
  gap: 0.9rem;
}
table {
  width: 100%;
  border-collapse: collapse;
}
caption {
  padding-bottom: 0.2rem;
  font-weight: 700;
  text-align: start;
}
th {
  padding: 0.12rem 0;
  font-weight: 400;
  text-align: start;
}
td {
  text-align: end;
  white-space: nowrap;
}
.total {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding-top: 0.6rem;
  border-top: 2px solid var(--night);
  font-size: 1.35rem;
  font-weight: 740;
}
.total small {
  font-size: 0.8rem;
}
</style>
