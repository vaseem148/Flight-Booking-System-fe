<script setup lang="ts">
// Every aircraft has a line, every flight a bar in the colours of the sky it flies through. Airlines have such a plan on the
// wall, without the sky.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { get, listen, post, why } from '../lib/api';
import { ahead, now } from '../lib/clock';
import { day, duration, time } from '../lib/say';
import type { Phase } from '../lib/types';
import { PHASES } from '../lib/words';
import { city, plane, world } from '../lib/world';
import { INKS, thread } from '../sky/inks';
import Decide from '../ui/Decide.vue';
import Icon from '../ui/Icon.vue';

const DUBAI = 240;
interface Bar {
  id: string;
  code: string;
  from: string;
  to: string;
  off: number;
  on: number;
  planned: number;
  delay: number;
  state: Phase;
  tail: string;
  sun: number[];
}
interface Fleet {
  since: number;
  until: number;
  home: number[];
  planes: { craft: string; flights: Bar[] }[];
}
const fleet = shallowRef<Fleet | null>(null);
const trouble = ref('');
const told = ref('');
const open = shallowRef<Bar | null>(null);
const near = shallowRef<Bar | null>(null);
const plan = ref<HTMLElement>();

async function load() {
  try {
    fleet.value = await get<Fleet>('/api/fleet');
    trouble.value = '';
  } catch (e) {
    trouble.value = why(e);
  }
}
let [timer, quiet, soon] = [0, () => {}, 0];
onMounted(() => {
  void load();
  timer = window.setInterval(() => !document.hidden && void load(), 60_000);
  // One decision reaches many flights, and all of them say so.
  quiet = listen(() => {
    clearTimeout(soon);
    soon = window.setTimeout(load, 40);
  });
});
onBeforeUnmount(() => (clearInterval(timer), clearTimeout(soon), quiet()));
watch(ahead, load);

const part = (at: number) => {
  const f = fleet.value!;
  return Math.max(0, Math.min(1, (at - f.since) / (f.until - f.since))) * 100;
};
const DARK: string[] = [INKS.night, INKS.indigo, INKS.deep];
const colours = (sun: number[]) =>
  `linear-gradient(90deg, ${thread(sun)
    .map((t) => `${t.ink} ${(t.from * 100).toFixed(1)}% ${(t.to * 100).toFixed(1)}%`)
    .join(', ')})`;

/** What does not change with every second is worked out once. */
const types = computed(() => {
  const f = fleet.value;
  if (!f) return [];
  const drawn = f.planes.map((p) => {
    const flights = p.flights.map((b) => {
      // A flight that is on its way when the picture begins shows only the rest of its sky.
      const cut = Math.max(0, (f.since - b.off) / (b.on - b.off));
      const sun = b.sun.slice(Math.min(b.sun.length - 2, Math.round(cut * (b.sun.length - 1))));
      const [left, right] = [part(b.off), part(b.on)];
      return {
        ...b,
        background: b.state === 'cancelled' ? 'none' : colours(sun),
        white: b.state !== 'cancelled' && DARK.includes(thread(sun)[0]!.ink),
        left,
        width: right - left,
        waits: b.delay > 10 && b.state !== 'cancelled' ? part(b.planned) : left,
      };
    });
    const first = p.flights.find((b) => b.from === 'DXB' && b.planned > f.since);
    return { craft: p.craft, tail: p.flights[0]!.tail, first: first?.planned ?? Infinity, flights };
  });
  return [...new Set(drawn.map((p) => p.craft))].map((craft) => ({
    craft,
    lines: drawn.filter((p) => p.craft === craft).sort((a, b) => a.first - b.first),
  }));
});
const hours = computed(() => {
  const f = fleet.value;
  if (!f) return [];
  const step = 3 * 3600;
  const first = Math.ceil((f.since + DUBAI * 60) / step) * step - DUBAI * 60;
  return Array.from({ length: Math.ceil((f.until - first) / step) }, (_, i) => first + i * step);
});
const midnight = (at: number) => time(at, DUBAI) === '00:00';
/** An hour is written down where there is room for it next to the present and before the end. */
const legible = (at: number) => {
  const wide = (midnight(at) ? 2.7 : 1.4) * 3600;
  return at + wide < fleet.value!.until && (at > now.value + 1.4 * 3600 || at + wide < now.value);
};

const late = computed(() => fleet.value?.planes.flatMap((p) => p.flights).filter((b) => b.delay > 10).length ?? 0);
const state = (b: Bar) =>
  b.state === 'cancelled'
    ? 'cancelled'
    : b.delay > 10
      ? `${duration(b.delay)} late`
      : ['scheduled', 'checkin'].includes(b.state)
        ? 'on time'
        : PHASES[b.state].en.toLowerCase();
const inWords = (b: Bar) =>
  `${b.code}, ${city(b.from)} ${time(b.off, DUBAI)} to ${city(b.to)} ${time(b.on, DUBAI)}, ${b.tail}, ${state(b)}`;

/** The arrow keys go from bar to bar; with the tab key it would take 300 steps. */
function go(e: KeyboardEvent) {
  const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
  const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
  const here = e.target;
  if ((!x && !y) || !(here instanceof HTMLButtonElement)) return;
  e.preventDefault();
  const lines = [...plan.value!.querySelectorAll('li')].map((li) => [...li.querySelectorAll('button')]);
  const line = lines.findIndex((l) => l.includes(here));
  const away = (b: HTMLElement) => Math.abs(b.offsetLeft - here.offsetLeft);
  const to = x ? lines[line]![lines[line]!.indexOf(here) + x] : lines[line + y]?.toSorted((a, b) => away(a) - away(b))[0];
  to?.focus();
}
/** The bar that the tab key stops at. */
const stop = computed(() => near.value?.id ?? types.value[0]?.lines[0]?.flights[0]?.id);

async function done(said: string) {
  told.value = said;
  open.value = null;
  await load();
}
async function clear() {
  await post('/api/desk/clear', {});
  told.value = '';
  await load();
}
</script>

<template>
  <section class="fleet">
    <div class="wrap">
      <header>
        <div>
          <h1>{{ world.aircraft }} aircraft, a day and a half</h1>
          <p>
            A line for every aircraft, a bar for every flight, in the colours of the sky on its way. Bars without a name fly home
            to Dubai. Take one and make it late: the next flight waits for the same aircraft.
          </p>
        </div>
        <RouterLink class="btn line" to="/desk"><Icon name="back" /> Flight strips</RouterLink>
      </header>
      <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>

      <div v-if="fleet" class="scroll" role="region" aria-label="Plan of the fleet">
        <div ref="plan" class="plan" @keydown="go">
          <section v-for="t in types" :key="t.craft" :aria-label="plane(t.craft).name">
            <h2>
              {{ plane(t.craft).name }} <span class="mono">{{ t.lines.length }}</span>
            </h2>
            <div class="rows">
              <div class="axis" aria-hidden="true">
                <b class="code">Dubai</b>
                <div class="track">
                  <i class="home" :style="{ background: colours(fleet.home) }" />
                  <span v-for="h in hours.filter(legible)" :key="h" class="mono" :style="{ left: `${part(h)}%` }">{{
                    midnight(h) ? day(h, DUBAI) : time(h, DUBAI)
                  }}</span>
                  <span class="mono present" :style="{ left: `${part(now)}%` }">{{ time(now, DUBAI) }}</span>
                </div>
              </div>
              <div class="grid" aria-hidden="true">
                <i v-for="h in hours" :key="h" :class="{ midnight: midnight(h) }" :style="{ left: `${part(h)}%` }" />
                <i class="now" :style="{ left: `${part(now)}%` }" />
              </div>
              <ul>
                <li v-for="l in t.lines" :key="l.tail">
                  <b class="code">{{ l.tail }}</b>
                  <div class="track">
                    <template v-for="b in l.flights" :key="b.id">
                      <i v-if="b.waits < b.left" class="waits" :style="{ left: `${b.waits}%`, width: `${b.left - b.waits}%` }" />
                      <button
                        type="button"
                        :tabindex="b.id === stop ? 0 : -1"
                        :class="{ gone: b.state === 'cancelled', white: b.white }"
                        :style="{ left: `${b.left}%`, width: `${b.width}%`, background: b.background }"
                        :aria-label="b.from === 'DXB' ? `${b.to}: ${inWords(b)}` : inWords(b)"
                        @pointerenter="near = b"
                        @focus="near = b"
                        @click="open = b"
                      >
                        <span v-if="b.from === 'DXB' && b.width > 2.7" class="code">{{ b.to }}</span>
                      </button>
                    </template>
                  </div>
                </li>
              </ul>
            </div>
          </section>
        </div>
      </div>
      <div v-else-if="!trouble" class="waiting" />

      <p class="said" :class="{ told }" role="status">
        <template v-if="told"
          >{{ told }} <button type="button" class="link" @click="clear">Undo everything I decided</button></template
        >
        <template v-else-if="near">{{ inWords(near) }}</template>
        <template v-else
          >All times are those of Dubai. {{ late }} flights are late; a red line shows how long an aircraft has kept them
          waiting.</template
        >
      </p>
    </div>
    <Decide
      v-if="open"
      :id="open.id"
      :title="`${open.code}, ${city(open.from)} to ${city(open.to)}`"
      @close="open = null"
      @done="done"
    />
  </section>
</template>

<style scoped>
.fleet {
  padding-top: 2.6rem;
}
header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: end;
  gap: 1.2rem 3rem;
}
header > div {
  display: grid;
  gap: 0.8rem;
}
header p {
  max-width: 42rem;
}
.scroll {
  margin-top: 0.6rem;
  overflow-x: auto;
}
.plan {
  --name: 5rem;
  position: relative;
  min-width: 66rem;
  padding-bottom: 0.6rem;
}
.rows,
.track {
  position: relative;
}
.axis,
li {
  display: grid;
  grid-template-columns: var(--name) minmax(0, 1fr);
  align-items: center;
}
.axis {
  height: 3.1rem;
}
/* As high as the line, so that no hour looks out from under the name when the plan is pushed aside. */
.axis b.code {
  align-self: stretch;
  padding-top: 0.45rem;
}
.axis .track {
  align-self: start;
  height: 100%;
}
.home {
  position: absolute;
  inset: 0.9rem 0 auto;
  height: 0.6rem;
}
.axis span {
  position: absolute;
  top: 1.65rem;
  padding-inline-start: 0.25rem;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
}
.axis .present {
  color: var(--bad);
  font-weight: 700;
}
/* The hours lie behind the bars, the present lies in front of them. */
.grid {
  position: absolute;
  inset: 1.5rem 0 0 var(--name);
  pointer-events: none;
}
.grid i {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--line);
}
.grid .midnight {
  width: 2px;
  background: #8fa0b5;
}
.grid .now {
  z-index: 2;
  top: -1rem;
  width: 2px;
  background: var(--ember);
}
h2 {
  position: sticky;
  left: 0;
  width: max-content;
  margin-top: 1.6rem;
  font-size: 1.2rem;
}
h2 span {
  color: var(--quiet);
}
li {
  height: 1.7rem;
}
b.code {
  position: sticky;
  left: 0;
  z-index: 3;
  padding-inline-end: 0.5rem;
  background: var(--wash);
  font-size: 0.8rem;
  line-height: 1.7rem;
}
li .track {
  height: 1.5rem;
}
.track button {
  position: absolute;
  inset-block: 0;
  overflow: hidden;
  padding: 0 0.3rem;
  border-radius: 2px;
  color: var(--night);
  transition:
    left 0.9s cubic-bezier(0.3, 0.1, 0.2, 1),
    width 0.9s;
}
.track button:hover {
  outline: 2px solid var(--night);
  outline-offset: 1px;
  z-index: 1;
}
.track button.white {
  color: #fff;
}
.track button span {
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.5rem;
}
.track .gone {
  border: 2px dashed var(--bad);
  color: var(--bad);
  text-decoration: line-through;
}
.track .gone span {
  line-height: 1.25rem;
}
.waits {
  position: absolute;
  top: calc(50% - 1px);
  height: 2px;
  background: var(--bad);
}
.said {
  position: sticky;
  bottom: 0;
  z-index: 5;
  margin-top: 0.6rem;
  padding: 0.8rem 1.1rem;
  border-radius: 8px 8px 0 0;
  background: var(--night);
  color: #fff;
}
.said.told {
  background: var(--straw);
  color: var(--night);
  font-weight: 600;
}
.waiting {
  min-height: 80vh;
}
@media (max-width: 620px) {
  .plan {
    --name: 4.4rem;
  }
}
</style>
