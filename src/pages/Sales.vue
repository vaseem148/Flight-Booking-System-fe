<script setup lang="ts">
// How full the airline is: one line for every city, one square for every day.
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { get, post, why } from '../lib/api';
import { ahead } from '../lib/clock';
import { plan, query } from '../lib/plan';
import { money, shortDay } from '../lib/say';
import { airport, city } from '../lib/world';
import Icon from '../ui/Icon.vue';

interface Line {
  city: string;
  cells: [load: number | null, price: number | null][];
  sold: number;
  seats: number;
  percent: number;
}
const router = useRouter();
const days = shallowRef<string[]>([]);
const lines = shallowRef<Line[]>([]);
const trouble = ref('');
const chosen = ref('LHR');
const order = ref<'load' | 'name'>('load');

async function load() {
  try {
    const got = await get<{ days: string[]; routes: Line[] }>('/api/sales');
    days.value = got.days;
    lines.value = got.routes;
    trouble.value = '';
  } catch (e) {
    trouble.value = why(e);
  }
}
onMounted(load);
watch(ahead, load);

const full = (l: Line) => l.sold / Math.max(1, l.seats);
const sorted = computed(() =>
  [...lines.value].sort((a, b) => (order.value === 'load' ? full(b) - full(a) : city(a.city).localeCompare(city(b.city)))),
);
/** Six inks of one blue, light for empty and dark for full. */
const STEPS = [40, 55, 68, 80, 90];
const INK = ['var(--mist)', 'var(--pale)', 'var(--sky)', 'var(--blue)', 'var(--deep)', 'var(--night)'];
const ink = (n: number | null) => (n === null ? 'transparent' : INK[STEPS.filter((s) => n >= s).length]);

const line = computed(() => lines.value.find((l) => l.city === chosen.value));
const wish = ref(0);
watch(line, (l) => (wish.value = l?.percent ?? 0), { immediate: true });
/** The bars have room to grow: the highest one is the dearest day with 60 per cent on top. */
const usual = (price: number) => price / (1 + (line.value?.percent ?? 0) / 100);
const most = computed(() => Math.max(1, ...(line.value?.cells.map((c) => usual(c[1] ?? 0)) ?? [])) * 1.6);
const mean = computed(() => {
  const all = (line.value?.cells ?? []).map((c) => c[1]).filter((p) => p !== null);
  return all.length ? Math.round(all.reduce((a, b) => a + b, 0) / all.length / 100) * 100 : 0;
});
const over = ref<{ city: string; i: number } | null>(null);
const seen = computed(() => {
  const l = lines.value.find((l) => l.city === (over.value?.city ?? chosen.value)) ?? lines.value[0]!;
  const i = over.value?.i ?? 0;
  return { city: l.city, day: days.value[i]!, load: l.cells[i]![0], price: l.cells[i]![1] };
});
const total = computed(() => {
  const [sold, seats] = lines.value.reduce(([a, b], l) => [a + l.sold, b + l.seats], [0, 0] as [number, number]);
  return { sold, seats, percent: seats ? Math.round((sold / seats) * 100) : 0 };
});

let timer = 0;
function move() {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    try {
      await post(`/api/sales/${chosen.value}`, { percent: wish.value });
      await load();
    } catch (e) {
      trouble.value = why(e);
    }
  }, 250);
}
function look(i: number) {
  Object.assign(plan, { from: 'DXB', to: chosen.value, out: days.value[i], back: '', chosen: [] });
  void router.push({ path: '/flights', query: query() });
}
</script>

<template>
  <section class="wrap sales">
    <header>
      <div>
        <h1>Sales desk</h1>
        <p>
          Every square is a day, every line a city. The darker, the fuller. Choose a city and move its price: the search shows it
          to you at once, and to nobody else.
        </p>
      </div>
      <dl v-if="total.seats">
        <div>
          <dt>Seats in four weeks</dt>
          <dd class="mono">{{ total.seats.toLocaleString('en') }}</dd>
        </div>
        <div>
          <dt>Sold</dt>
          <dd class="mono">{{ total.percent }}%</dd>
        </div>
      </dl>
    </header>
    <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>

    <div v-if="lines.length" class="columns">
      <div>
        <div class="tools">
          <p role="group" aria-label="Order">
            <button type="button" :aria-pressed="order === 'load'" @click="order = 'load'">Fullest first</button>
            <button type="button" :aria-pressed="order === 'name'" @click="order = 'name'">By name</button>
          </p>
          <ul class="legend" aria-label="Seats sold">
            <li v-for="(c, i) in INK" :key="c">
              <i :style="{ background: c }" />{{
                i === 0 ? `under ${STEPS[0]}%` : i === INK.length - 1 ? `${STEPS[i - 1]}% and more` : `${STEPS[i - 1]}`
              }}
            </li>
          </ul>
        </div>
        <p class="now" aria-live="polite">
          <b>{{ city(seen.city) }}</b> <span>{{ shortDay(seen.day) }}</span>
          <span>{{ seen.load === null ? 'no flight' : `${seen.load}% sold` }}</span>
          <span v-if="seen.price">from AED {{ money(seen.price) }}</span>
        </p>
        <div class="map" @pointerleave="over = null">
          <table>
            <thead>
              <tr>
                <th scope="col"><span class="sr">City</span></th>
                <th v-for="(d, i) in days" :key="d" scope="col" :class="{ off: i > 9, end: new Date(d).getUTCDay() % 6 === 0 }">
                  {{ Number(d.slice(8)) }}
                </th>
                <th scope="col">Price</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in sorted" :key="l.city" :class="{ on: l.city === chosen }" @click="chosen = l.city">
                <th scope="row">
                  <button type="button" :aria-pressed="l.city === chosen">{{ city(l.city) }}</button>
                </th>
                <td v-for="(c, i) in l.cells" :key="i" :class="{ off: i > 9 }" @pointerenter="over = { city: l.city, i }">
                  <i :style="{ background: ink(c[0]) }" /><span class="sr">{{ c[0] === null ? 'no flight' : `${c[0]}%` }}</span>
                </td>
                <td class="mono change">{{ l.percent > 0 ? `+${l.percent}%` : l.percent < 0 ? `−${-l.percent}%` : '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <aside v-if="line" aria-label="Price of a city">
        <h2>
          {{ city(line.city) }} <span lang="ar">{{ airport(line.city).city_ar }}</span>
        </h2>
        <p>{{ Math.round(full(line) * 100) }}% of {{ line.seats.toLocaleString('en') }} seats are sold.</p>
        <div class="skyline" aria-hidden="true">
          <button
            v-for="(c, i) in line.cells"
            :key="i"
            type="button"
            tabindex="-1"
            :disabled="!c[1]"
            @click="look(i)"
            @pointerenter="over = { city: line.city, i }"
          >
            <i :style="{ height: `${((c[1] ?? 0) / most) * 100}%` }" />
          </button>
        </div>
        <p class="ends">
          <span>{{ shortDay(days[0]!).slice(4) }}</span>
          <span>on average AED {{ money(mean) }}</span>
          <span>{{ shortDay(days.at(-1)!).slice(4) }}</span>
        </p>
        <label class="field">
          <span
            >Price <b class="mono">{{ wish > 0 ? `+${wish}%` : wish < 0 ? `−${-wish}%` : 'as it is' }}</b></span
          >
          <input v-model.number="wish" type="range" min="-40" max="60" step="5" @input="move" />
        </label>
        <p class="go">
          <button type="button" class="btn sign small" @click="look(6)">See it in the search <Icon name="arrow" /></button>
          <button v-if="wish" type="button" class="btn line small" @click="((wish = 0), move())">
            <Icon name="undo" :size="18" /> Undo
          </button>
        </p>
      </aside>
    </div>
    <div v-else class="waiting" />
  </section>
</template>

<style scoped>
.sales {
  padding-top: 2.6rem;
}
header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 1.2rem 3rem;
}
header > div {
  display: grid;
  gap: 0.8rem;
}
header p {
  max-width: 40rem;
}
dl {
  display: flex;
  gap: 1.8rem;
}
dt {
  font-size: 0.9rem;
  color: var(--quiet);
}
dd {
  font-size: 1.9rem;
  font-weight: 750;
  line-height: 1.1;
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20rem;
  gap: 2.4rem;
  align-items: start;
  margin-top: 2rem;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem 2rem;
  margin-bottom: 0.8rem;
}
.tools button {
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 5px;
  font-weight: 600;
}
.tools button[aria-pressed='true'] {
  background: var(--night);
  color: #fff;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.9rem;
  font-size: 0.86rem;
}
.legend li {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.legend i {
  width: 1rem;
  height: 1rem;
  border-radius: 2px;
}
.map {
  padding: 0.5rem 1rem 1.1rem;
  border-radius: 0 0 8px 8px;
  background: var(--paper);
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
thead th {
  position: sticky;
  top: 2.7rem;
  z-index: 1;
  padding: 0.3rem 0;
  background: var(--paper);
  font-size: 0.76rem;
  font-weight: 500;
  text-align: center;
  color: var(--quiet);
}
thead th.end {
  font-weight: 750;
  color: var(--ink);
}
thead th:first-child {
  width: 8.8rem;
}
thead th:last-child {
  width: 3.4rem;
  text-align: end;
}
tbody th {
  text-align: start;
}
tbody tr {
  cursor: pointer;
}
tbody th button {
  width: 100%;
  min-height: 1.75rem;
  overflow: hidden;
  font-size: 0.94rem;
  font-weight: 550;
  white-space: nowrap;
  text-overflow: ellipsis;
}
tbody tr:hover th button {
  text-decoration: underline;
}
tbody tr.on {
  background: var(--straw);
}
tbody tr.on th button {
  font-weight: 750;
}
td {
  padding: 1px;
}
td i {
  display: block;
  height: 1.45rem;
  border-radius: 2px;
}
td:hover i {
  outline: 2px solid var(--orange);
}
td.change {
  font-size: 0.88rem;
  font-weight: 700;
  text-align: end;
}
aside {
  position: sticky;
  top: 1rem;
  display: grid;
  gap: 0.9rem;
  padding: 1.2rem;
  border-radius: 8px;
  background: var(--paper);
}
aside h2 {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 1.7rem;
}
aside h2 [lang] {
  font-size: 1.1rem;
}
.now {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.4rem;
  padding: 0.6rem 1rem;
  border-radius: 8px 8px 0 0;
  background: var(--night);
  color: #fff;
}
.skyline {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 6rem;
}
.skyline button {
  flex: 1;
  display: flex;
  align-items: flex-end;
  height: 100%;
}
.skyline i {
  width: 100%;
  background: var(--sky);
  border-radius: 2px 2px 0 0;
  transition: height 0.25s;
}
.skyline button:hover i {
  background: var(--amber);
}
.ends {
  display: flex;
  justify-content: space-between;
  margin-top: -0.5rem;
  font-size: 0.86rem;
  color: var(--quiet);
}
.field > span {
  display: flex;
  justify-content: space-between;
  font-size: 1.05rem;
}
input[type='range'] {
  width: 100%;
  height: 2rem;
  accent-color: var(--night);
}
.go {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.waiting {
  height: 40rem;
}
@media (max-width: 1040px) {
  .columns,
  header {
    grid-template-columns: minmax(0, 1fr);
  }
  aside {
    position: static;
    grid-row: 1;
  }
}
@media (max-width: 700px) {
  .off {
    display: none;
  }
  thead th:first-child {
    width: 6.6rem;
  }
  .map {
    padding: 0.6rem;
  }
}
</style>
