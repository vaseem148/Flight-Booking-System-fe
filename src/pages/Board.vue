<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { get, listen, why } from '../lib/api';
import { ahead } from '../lib/clock';
import { time } from '../lib/say';
import type { Flight, Status } from '../lib/types';
import { phase } from '../lib/words';
import { airport, city, world } from '../lib/world';
import AirportField from '../ui/AirportField.vue';
import Flap from '../ui/Flap.vue';
import Icon from '../ui/Icon.vue';

const [route, router] = [useRoute(), useRouter()];
const asked = String(route.query.airport ?? 'DXB');
const place = ref(world.value.airports.some((a) => a.code === asked) ? asked : 'DXB');
const arrivals = ref(route.query.arrivals === '1');
const rows = shallowRef<{ flight: Flight; status: Status }[]>([]);
const at = ref({ now: 0, zone: 240 });
const trouble = ref('');

async function load() {
  try {
    const b = await get<{ now: number; zone: number; rows: typeof rows.value }>(
      `/api/board?airport=${place.value}&arrivals=${arrivals.value}`,
    );
    rows.value = b.rows.slice(0, 14);
    at.value = b;
    trouble.value = '';
  } catch (e) {
    trouble.value = why(e);
  }
}
watch(
  [place, arrivals],
  () => void router.replace({ query: { airport: place.value, ...(arrivals.value ? { arrivals: '1' } : {}) } }),
);
watch([place, arrivals, ahead], load);
let [timer, quiet] = [0, () => {}];
onMounted(() => {
  void load();
  timer = window.setInterval(() => !document.hidden && void load(), 15_000);
  quiet = listen(() => void load());
});
onBeforeUnmount(() => (clearInterval(timer), quiet()));

const other = (f: Flight) => (arrivals.value ? f.from : f.to);
const plan = (r: { flight: Flight }) =>
  arrivals.value ? time(r.flight.on, r.flight.on_zone) : time(r.flight.off, r.flight.off_zone);
const what = (s: Status) => {
  if (arrivals.value && s.state !== 'cancelled' && !['landed', 'arrived'].includes(s.state))
    return s.delay > 10 ? 'Delayed' : 'Expected';
  return phase(s).en;
};
const said = (r: { flight: Flight; status: Status }) => {
  const s = r.status;
  const real = arrivals.value ? time(s.on, r.flight.on_zone) : time(s.off, r.flight.off_zone);
  // Check-in is open for a day, but nobody runs to a counter in the morning for a flight in the evening.
  if (s.state === 'checkin' && s.delay <= 10 && s.off - at.value.now > 3 * 3600) return 'On time';
  return s.delay > 10 && s.state !== 'cancelled' && !['landed', 'arrived', 'air'].includes(s.state) ? `New ${real}` : what(s);
};
const tone = (s: Status) =>
  s.state === 'cancelled' || s.delay > 10 ? 'bad' : ['boarding', 'last', 'gate'].includes(s.state) ? 'go' : '';
const gate = (r: { status: Status }) => (arrivals.value ? (r.status.belt ? `B${r.status.belt}` : '') : (r.status.gate ?? ''));
const plain = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace('ı', 'i');
const clock = computed(() => time(at.value.now, at.value.zone));
</script>

<template>
  <section class="board dark">
    <div class="wrap">
      <header>
        <h1 class="sign">
          <Icon name="plane" :size="46" />
          <span>{{ arrivals ? 'Arrivals' : 'Departures' }}</span>
          <span lang="ar" dir="rtl">{{ arrivals ? 'القادمون' : 'المغادرون' }}</span>
        </h1>
        <p class="clock mono" aria-label="Local time">{{ clock }}</p>
      </header>
      <div class="tools">
        <AirportField v-model="place" class="where" label="At" />
        <div class="switch" role="group" aria-label="Departures or arrivals">
          <button type="button" :aria-pressed="!arrivals" @click="arrivals = false">Departures</button>
          <button type="button" :aria-pressed="arrivals" @click="arrivals = true">Arrivals</button>
        </div>
      </div>
      <p v-if="trouble" class="wrong">{{ trouble }}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col" class="code-col">Flight</th>
            <th scope="col">{{ arrivals ? 'From' : 'To' }}</th>
            <th scope="col" class="arabic"><span class="sr">In Arabic</span></th>
            <th scope="col">{{ arrivals ? 'Belt' : 'Gate' }}</th>
            <th scope="col">Now</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in rows" :key="i" :class="tone(r.status)" @click="router.push(`/flight/${r.flight.id}`)">
            <td>
              <Flap :text="plan(r)" :size="5" /><span class="sr">{{ plan(r) }}</span>
            </td>
            <td class="code-col">
              <Flap :text="r.flight.code" :size="6" /><span class="sr">{{ r.flight.code }}</span>
            </td>
            <td class="to">
              <RouterLink :to="`/flight/${r.flight.id}`" @click.stop>
                <Flap :text="plain(city(other(r.flight)))" :size="15" /><span class="sr">{{ city(other(r.flight)) }}</span>
              </RouterLink>
            </td>
            <td class="arabic" lang="ar" dir="rtl">{{ airport(other(r.flight)).city_ar }}</td>
            <td>
              <Flap :text="gate(r)" :size="3" /><span class="sr">{{ gate(r) }}</span>
            </td>
            <td class="state">
              <Flap :text="said(r)" :size="13" /><span class="sr">{{ said(r) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!rows.length && !trouble" class="none">Nothing for a while. Even an airport sleeps.</p>
    </div>
  </section>
</template>

<style scoped>
.board {
  background: var(--night);
  color: #fff;
  padding: 2rem 0 4rem;
  margin-bottom: -5rem;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}
.sign {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 1.1rem;
  padding: 0.7rem 1.4rem 0.7rem 1rem;
  border-radius: 6px;
  background: var(--amber);
  color: var(--night);
  font-size: clamp(1.7rem, 4.4vw, 3.2rem);
}
.sign [lang] {
  font-size: 0.78em;
  font-weight: 700;
}
.clock {
  font-size: clamp(1.7rem, 4.4vw, 3.2rem);
  font-weight: 700;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
  margin: 1.3rem 0 1.6rem;
}
.where {
  flex: 0 1 21rem;
  border-radius: 6px;
  background: var(--paper);
  color: var(--ink);
}
.switch {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}
.switch button {
  min-height: 2.9rem;
  padding: 0 1.1rem;
  border-radius: 5px;
  background: #ffffff1f;
  font-weight: 650;
}
.switch button[aria-pressed='true'] {
  background: var(--amber);
  color: var(--night);
}
table {
  --cell: clamp(0.78rem, 1.52vw, 1.34rem);
  width: 100%;
  border-collapse: collapse;
}
th {
  padding-bottom: 0.6rem;
  text-align: start;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--pale);
}
td {
  padding: 0.22rem 0;
  vertical-align: middle;
}
tbody tr {
  cursor: pointer;
}
tbody tr:hover td {
  background: #ffffff14;
}
a {
  text-decoration: none;
}
.arabic {
  padding-inline: 0.8rem;
  font-size: 1.05rem;
  color: var(--amber);
}
.go .state {
  color: var(--amber);
}
.bad .state {
  color: #ff9d8f;
}
.none {
  padding: 3rem 0;
  font-size: 1.2rem;
}
@media (max-width: 860px) {
  .arabic,
  .code-col {
    display: none;
  }
  table {
    --cell: clamp(0.8rem, 2.2vw, 1.2rem);
  }
}
/* On a telephone the state goes into a second line, in ordinary letters. */
@media (max-width: 640px) {
  thead {
    display: none;
  }
  table,
  tbody {
    display: block;
  }
  tr {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 0.15rem 0.7rem;
    padding: 0.55rem 0;
    border-top: 1px solid #ffffff2b;
  }
  td {
    display: block;
  }
  table {
    --cell: min(0.82rem, 3.3vw);
  }
  .to :deep(i:nth-child(n + 13)) {
    display: none;
  }
  .state {
    grid-column: 2;
    font-weight: 650;
  }
  .state .flap {
    display: none;
  }
  .state .sr {
    position: static;
    width: auto;
    height: auto;
    clip-path: none;
  }
}
</style>
