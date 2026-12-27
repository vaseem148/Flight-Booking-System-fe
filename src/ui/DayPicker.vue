<script setup lang="ts">
// A calendar that knows what every day costs.
import { computed, ref, watch } from 'vue';
import { get } from '../lib/api';
import { now } from '../lib/clock';
import { isoDay, money, month, plusDays } from '../lib/say';
import Icon from './Icon.vue';

const props = defineProps<{ from: string; to: string; out: string; back: string; single: boolean }>();
const emit = defineEmits<{ pick: [out: string, back: string]; done: [] }>();

const today = computed(() => isoDay(now.value, 240));
const first = (iso: string) => `${iso.slice(0, 7)}-01`;
const next = (iso: string) => first(plusDays(first(iso), 31));
const shown = ref(first(props.out || today.value));
const months = computed(() => [shown.value, next(shown.value)]);
const choosingBack = ref(false);

const prices = ref(new Map<string, number | null>());
async function load() {
  const [from, to] = props.single || !choosingBack.value ? [props.from, props.to] : [props.to, props.from];
  prices.value = new Map();
  try {
    const all = await get<{ date: string; price: number | null }[]>(
      `/api/calendar?from=${from}&to=${to}&since=${shown.value}&days=62`,
    );
    prices.value = new Map(all.map((d) => [d.date, d.price]));
  } catch {
    // Without prices it is still a calendar.
  }
}
watch([shown, choosingBack, () => props.from, () => props.to], load, { immediate: true });
const low = computed(() => {
  const all = [...prices.value.values()].filter((p) => p !== null).sort((a, b) => a - b);
  return all[Math.floor(all.length * 0.2)] ?? 0;
});

/** Weeks begin on Monday. */
const days = (m: string) => {
  const lead = (new Date(`${m}T00:00:00Z`).getUTCDay() + 6) % 7;
  const all: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = m; d.slice(0, 7) === m.slice(0, 7); d = plusDays(d, 1)) all.push(d);
  return all;
};
const last = computed(() => plusDays(today.value, 325));

function pick(d: string) {
  if (props.single) {
    emit('pick', d, '');
    return emit('done');
  }
  if (!choosingBack.value || d < props.out) {
    emit('pick', d, props.back > d ? props.back : '');
    choosingBack.value = true;
  } else {
    emit('pick', props.out, d);
    choosingBack.value = false;
    emit('done');
  }
}
</script>

<template>
  <div class="days">
    <p class="head">
      <button type="button" aria-label="Earlier" :disabled="shown <= first(today)" @click="shown = first(plusDays(shown, -1))">
        <Icon name="back" />
      </button>
      <strong>{{ single ? 'When do you fly?' : choosingBack ? 'When do you fly back?' : 'When do you leave?' }}</strong>
      <button type="button" aria-label="Later" @click="shown = next(shown)"><Icon name="arrow" /></button>
    </p>
    <div class="two">
      <table v-for="m in months" :key="m">
        <caption>
          {{
            month(m)
          }}
        </caption>
        <thead>
          <tr>
            <th v-for="d in ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']" :key="d" scope="col">{{ d }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="w in Math.ceil(days(m).length / 7)" :key="w">
            <td v-for="(d, i) in days(m).slice(w * 7 - 7, w * 7)" :key="i">
              <button
                v-if="d"
                type="button"
                :disabled="d < today || d > last || prices.get(d) === null"
                :class="{ on: d === out || d === back, between: d > out && d < back, low: (prices.get(d) ?? Infinity) <= low }"
                :aria-pressed="d === out || d === back"
                @click="pick(d)"
              >
                {{ Number(d.slice(8)) }}
                <small class="mono">{{
                  prices.get(d) ? money(Math.round(prices.get(d)! / 100) * 100) : d < today ? '' : '·'
                }}</small>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="hint">Lowest price of the day for one adult, in dirhams. Yellow days are the cheapest fifth.</p>
  </div>
</template>

<style scoped>
.days {
  padding: 1rem;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.head button {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 5px;
}
.head button:hover:not(:disabled) {
  background: var(--wash);
}
.head button:disabled {
  opacity: 0.3;
}
.two {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1.5rem;
}
table {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  align-self: start;
}
caption {
  padding: 0.3rem 0 0.5rem;
  font-weight: 700;
}
th {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--quiet);
}
td {
  padding: 1px;
}
td button {
  display: grid;
  place-items: center;
  align-content: center;
  width: 100%;
  min-width: 2.7rem;
  height: 3.1rem;
  border-radius: 4px;
  font-weight: 650;
  line-height: 1.15;
}
td small {
  font-size: 0.68rem;
  font-weight: 400;
  color: var(--quiet);
}
td button.low {
  background: var(--straw);
}
td button.low small {
  color: var(--ink);
}
td button:hover:not(:disabled) {
  box-shadow: inset 0 0 0 2px var(--night);
}
td button.between {
  background: var(--mist);
}
td button.on {
  background: var(--night);
  color: #fff;
}
td button.on small {
  color: #fff;
}
td button:disabled {
  color: #a3adbf;
}
.hint {
  margin-top: 0.7rem;
  font-size: 0.85rem;
  color: var(--quiet);
}
@media (max-width: 700px) {
  .days {
    padding: 0.7rem;
  }
  .two {
    grid-template-columns: 1fr;
    gap: 0.6rem;
  }
  td button {
    min-width: 0;
  }
}
</style>
