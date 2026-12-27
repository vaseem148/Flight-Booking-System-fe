<script setup lang="ts">
// The desk of an airline as the tower does it: one paper strip for every flight, moved from bay to bay.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { get, listen, post, why } from '../lib/api';
import { ahead, now } from '../lib/clock';
import { time } from '../lib/say';
import type { Flight, Phase, Status } from '../lib/types';
import { phase } from '../lib/words';
import { city } from '../lib/world';
import Decide from '../ui/Decide.vue';
import Icon from '../ui/Icon.vue';

interface StripOf {
  out: boolean;
  taken: number;
  seats: number;
  own: number;
  flight: Flight;
  status: Status;
  change: object | null;
}
const strips = shallowRef<StripOf[]>([]);
const trouble = ref('');
const told = ref('');
async function load() {
  try {
    strips.value = (await get<{ strips: StripOf[] }>('/api/desk')).strips;
    trouble.value = '';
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
watch(ahead, load);

const HALVES: { name: string; out: boolean; states: Phase[] }[][] = [
  [
    { name: 'At the gate', out: true, states: ['gate', 'boarding', 'last', 'closed', 'taxiing'] },
    { name: 'Next departures', out: true, states: ['scheduled', 'checkin', 'cancelled'] },
  ],
  [
    { name: 'Landed', out: false, states: ['landed', 'arrived'] },
    {
      name: 'On their way to Dubai',
      out: false,
      states: ['air', 'taxiing', 'boarding', 'last', 'closed', 'gate', 'scheduled', 'checkin', 'cancelled'],
    },
  ],
];
/** Bays with nothing in them go to the end. */
const halves = computed(() =>
  HALVES.map((half) =>
    half
      .map((b) => ({
        ...b,
        all: strips.value
          .filter((s) => s.out === b.out && b.states.includes(s.status.state))
          .sort((x, y) => (b.out ? x.status.off - y.status.off : x.status.on - y.status.on))
          .slice(0, 14),
      }))
      .sort((x, y) => Number(!x.all.length) - Number(!y.all.length)),
  ),
);
const late = computed(() => strips.value.filter((s) => s.status.delay > 10).length);
const people = computed(() => strips.value.reduce((n, s) => n + s.taken, 0));

const open = shallowRef<StripOf | null>(null);
async function done(said: string) {
  told.value = said;
  open.value = null;
  await load();
}
async function clear() {
  await post('/api/desk/clear', {});
  told.value = 'A new day. All your decisions are undone.';
  await load();
}
const changed = computed(() => strips.value.some((s) => s.change));
</script>

<template>
  <section class="desk">
    <div class="wrap">
      <header>
        <div>
          <h1>Operations desk</h1>
          <p>
            Every flight of the next hours has a strip, as in the tower. Take one, and make somebody’s day worse. What you decide
            is true for you only; book a seat first, and hear of it as a passenger.
          </p>
          <p>
            <RouterLink class="btn sign" to="/fleet">Which aircraft flies what <Icon name="arrow" /></RouterLink>
          </p>
        </div>
        <dl>
          <div>
            <dt>Dubai</dt>
            <dd class="mono">{{ time(now, 240) }}</dd>
          </div>
          <div>
            <dt>On the desk</dt>
            <dd class="mono">{{ strips.length }}</dd>
          </div>
          <div>
            <dt>Late</dt>
            <dd class="mono">{{ late }}</dd>
          </div>
          <div>
            <dt>People</dt>
            <dd class="mono">{{ people.toLocaleString('en') }}</dd>
          </div>
        </dl>
      </header>
      <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>
      <p v-if="told || changed" class="told" role="status">
        {{ told }}
        <button v-if="changed" type="button" class="link" @click="clear">Undo everything I decided</button>
      </p>

      <div class="bays">
        <div v-for="(half, h) in halves" :key="h" class="half">
          <section v-for="b in half" :key="b.name" :aria-label="b.name">
            <h2>
              {{ b.name }} <span class="mono">{{ b.all.length }}</span>
            </h2>
            <TransitionGroup v-if="b.all.length" name="strip" tag="ul">
              <li v-for="s in b.all" :key="s.flight.id">
                <button
                  type="button"
                  class="strip"
                  :class="{ in: !s.out, late: s.status.delay > 10, gone: s.status.state === 'cancelled', own: s.own }"
                  @click="((open = s), (told = ''))"
                >
                  <span class="call"
                    ><b>{{ s.flight.code }}</b
                    ><small>{{ s.status.tail }}</small></span
                  >
                  <span class="craft">{{ s.flight.craft }}</span>
                  <span class="way"
                    ><b>{{ s.out ? s.flight.to : s.flight.from }}</b
                    ><small>{{ city(s.out ? s.flight.to : s.flight.from) }}</small></span
                  >
                  <span class="time"
                    ><s v-if="s.status.delay > 10">{{ s.out ? time(s.flight.off, 240) : time(s.flight.on, 240) }}</s
                    ><b>{{ s.out ? time(s.status.off, 240) : time(s.status.on, 240) }}</b></span
                  >
                  <span class="gate">{{ s.status.gate ?? '' }}</span>
                  <span class="load"
                    ><i :style="{ width: `${(s.taken / s.seats) * 100}%` }" /><small>{{ s.taken }}/{{ s.seats }}</small></span
                  >
                  <span class="state"
                    >{{ phase(s.status).en }}<small v-if="s.own">{{ s.own }} of yours</small></span
                  >
                </button>
              </li>
            </TransitionGroup>
            <p v-if="!b.all.length" class="empty">Nothing here at the moment.</p>
          </section>
        </div>
      </div>
    </div>

    <Decide
      v-if="open"
      :id="open.flight.id"
      :title="`${open.flight.code} to ${city(open.flight.to)}`"
      @close="open = null"
      @done="done"
    />
  </section>
</template>

<style scoped>
.desk {
  padding-top: 2.6rem;
}
header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1.2rem 3rem;
  align-items: end;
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
  flex-wrap: wrap;
  gap: 0.6rem 1.8rem;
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
.told {
  margin-top: 1.2rem;
  padding: 0.8rem 1.1rem;
  border-radius: 8px;
  background: var(--straw);
  font-weight: 600;
}
.bays {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2rem 1.6rem;
  margin-top: 1.8rem;
}
.half {
  display: grid;
  align-content: start;
  gap: 1.6rem;
}
.bays h2 {
  padding-bottom: 0.7rem;
  font-size: 1.35rem;
}
.bays h2 span {
  margin-inline-start: 0.35rem;
  color: var(--quiet);
}
.bays ul {
  position: relative;
  display: grid;
  gap: 4px;
  padding: 0.6rem;
  border-radius: 6px;
  background: var(--night);
}
/* The strip sits in a holder; its colour says which way it flies. */
.strip {
  display: grid;
  grid-template-columns: 5rem 3rem minmax(0, 1.3fr) 4.2rem 2.9rem minmax(0, 0.9fr) minmax(0, 1.15fr);
  width: 100%;
  min-height: 3.1rem;
  border-inline-start: 0.7rem solid var(--sky);
  border-radius: 2px;
  background: #fffdf4;
  font-size: 0.9rem;
  line-height: 1.15;
}
.strip.in {
  border-color: var(--orange);
}
.strip:hover {
  background: #fff;
  outline: 2px solid var(--amber);
}
.strip > span {
  display: grid;
  align-content: center;
  padding: 0.15rem 0.5rem;
  border-inline-end: 1px solid #b9b49c;
  overflow: hidden;
  white-space: nowrap;
}
.strip > span:last-child {
  border: 0;
}
.strip b {
  font-weight: 750;
  font-size: 1.02rem;
}
.strip small {
  font-size: 0.75rem;
  color: #565b6b;
  text-overflow: ellipsis;
  overflow: hidden;
}
.craft,
.gate,
.call b,
.way b {
  font-family: var(--mono);
  letter-spacing: -0.03em;
}
.time {
  font-variant-numeric: tabular-nums;
}
.time s {
  font-size: 0.78rem;
  color: #565b6b;
}
.load i {
  height: 0.4rem;
  background: var(--sky);
}
.strip.late .time b,
.strip.late .state {
  color: var(--bad);
}
.strip.gone {
  background: #f3dcd8;
}
.strip.gone .call b,
.strip.gone .way b {
  text-decoration: line-through;
}
.strip.own {
  background: var(--straw);
}
.state {
  font-weight: 650;
}
.empty {
  padding: 1rem 0;
  color: var(--quiet);
}
.strip-move {
  transition: transform 0.4s;
}
@media (max-width: 1000px) {
  .bays,
  header {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 620px) {
  .strip {
    grid-template-columns: 4.4rem minmax(0, 1fr) 3.9rem 2.7rem;
  }
  .strip .craft,
  .strip .load {
    display: none;
  }
  .strip .state {
    grid-column: 1 / -1;
    border-top: 1px solid #b9b49c;
    display: flex;
    justify-content: space-between;
  }
  dl {
    gap: 0.6rem 1.2rem;
  }
}
</style>
