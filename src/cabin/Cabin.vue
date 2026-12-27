<script setup lang="ts">
// The aircraft from above, nose at the top, every seat where it is.
import { computed, onMounted, ref } from 'vue';
import type { Plane, Seat } from '../lib/types';
import { money } from '../lib/say';

const props = defineProps<{
  plane: Plane;
  /** `1` for every seat that somebody has, in the order of the aircraft. */
  taken: string;
  prices: number[];
  cabin: 'economy' | 'business';
  /** Seats of this booking, with the initials of the people. */
  own: Record<string, string>;
  /** The seat of the person who is choosing right now. */
  active: string;
}>();
const emit = defineEmits<{ pick: [seat: Seat]; over: [seat: Seat | null] }>();

interface Row {
  n: number;
  cabin: 'economy' | 'business';
  cells: (Seat | null | 'aisle')[];
  exit: boolean;
  first: boolean;
}
const index = computed(() => new Map(props.plane.seats.map((s, i) => [s.name, i])));
const rows = computed<Row[]>(() =>
  props.plane.blocks.flatMap((b) => {
    const all: Row[] = [];
    for (let n = b.first; n <= b.last; n++) {
      const cells = [...b.letters].map((l) => {
        if (l === ' ') return 'aisle' as const;
        const i = index.value.get(`${n}${l}`);
        return i === undefined ? null : props.plane.seats[i]!;
      });
      if (cells.some((c) => c && c !== 'aisle')) {
        all.push({
          n,
          cabin: b.cabin,
          cells,
          exit: b.cabin === 'economy' && props.plane.exits.includes(n),
          first: n === b.first,
        });
      }
    }
    return all;
  }),
);
const wide = computed(() => Math.max(...props.plane.blocks.map((b) => b.letters.length)));
const free = (s: Seat) => props.taken[index.value.get(s.name)!] === '0';
const price = (s: Seat) => props.prices[index.value.get(s.name)!] ?? 0;
const zone = (s: Seat) => (s.cabin === 'business' ? 'business' : s.room ? 'room' : s.front ? 'front' : 'plain');
const inWing = (n: number) => n >= props.plane.wing[0] && n <= props.plane.wing[1];
const label = (s: Seat) =>
  [
    `Seat ${s.name}`,
    s.kind,
    s.wing && s.kind === 'window' ? 'over the wing' : '',
    s.room ? 'more room for the legs' : '',
    props.own[s.name]
      ? `chosen for ${props.own[s.name]}`
      : free(s)
        ? price(s)
          ? `${money(price(s))} dirhams`
          : 'included'
        : 'taken',
  ]
    .filter(Boolean)
    .join(', ');

const scroller = ref<HTMLElement>();
onMounted(() => {
  const target =
    scroller.value?.querySelector<HTMLElement>('.me') ?? scroller.value?.querySelector<HTMLElement>(`.${props.cabin}`);
  if (!target || !scroller.value) return;
  const [a, b] = [target.getBoundingClientRect(), scroller.value.getBoundingClientRect()];
  scroller.value.scrollTop = Math.max(0, a.top - b.top - b.height / 2);
});
</script>

<template>
  <div
    ref="scroller"
    class="scroller"
    tabindex="0"
    role="group"
    :aria-label="`Seats of the ${plane.name}`"
    @pointerleave="emit('over', null)"
  >
    <div class="plane" :class="{ slim: wide < 9 }" :style="{ '--wide': wide }">
      <div class="nose" aria-hidden="true" />
      <div class="body">
        <div
          v-for="r in rows"
          :key="r.n"
          class="row"
          :class="[
            r.cabin,
            { exit: r.exit, first: r.first, wing: inWing(r.n), wingtop: r.n === plane.wing[0], wingend: r.n === plane.wing[1] },
          ]"
        >
          <template v-for="(c, i) in r.cells" :key="i">
            <span v-if="c === 'aisle'" class="aisle mono" aria-hidden="true">{{ r.n }}</span>
            <span v-else-if="c === null" class="gap" />
            <button
              v-else
              type="button"
              class="seat"
              :class="[zone(c), { taken: !free(c) && !own[c.name], mine: own[c.name], me: c.name === active }]"
              :disabled="(!free(c) && !own[c.name]) || c.cabin !== cabin"
              :aria-label="label(c)"
              :aria-pressed="!!own[c.name]"
              @click="emit('pick', c)"
              @pointerenter="emit('over', c)"
              @focus="emit('over', c)"
            >
              <span aria-hidden="true">{{ own[c.name] || c.letter }}</span>
            </button>
          </template>
        </div>
      </div>
      <div class="tail" aria-hidden="true" />
    </div>
  </div>
</template>

<style scoped>
/* The seats are as large as the screen allows: nobody should have to push the aircraft from side to side. */
.scroller {
  container-type: inline-size;
  position: relative;
  height: min(40rem, 74vh);
  overflow: hidden auto;
  overscroll-behavior: contain;
  background: var(--sky);
  border-radius: 8px;
}
.plane {
  --skin: clamp(0.3rem, 2.2cqw, 0.75rem);
  --aisle: clamp(1rem, 5.6cqw, 1.9rem);
  --seat: min(2.05rem, (100cqw - 2 * var(--aisle) - 2 * var(--skin) - 20px) / 9);
  position: relative;
  width: max-content;
  margin: 0 auto;
  padding: 1.2rem 0 2rem;
}
.slim {
  --aisle: clamp(1.6rem, 9cqw, 2.4rem);
  --seat: min(2.3rem, (100cqw - var(--aisle) - 2 * var(--skin) - 12px) / 6);
}
.nose {
  height: 9.5rem;
  background: var(--paper);
  border-radius: 50% 50% 0 0 / 100% 100% 0 0;
}
.tail {
  height: 11rem;
  background: var(--paper);
  clip-path: polygon(0 0, 100% 0, 63% 100%, 37% 100%);
}
.body {
  position: relative;
  padding: 0 var(--skin);
  background: var(--paper);
}
.row {
  position: relative;
  display: flex;
  justify-content: center;
  gap: 2px;
  padding: 1.5px 0;
}
.row.business {
  justify-content: space-between;
  padding: 0.38rem 0.4rem;
}
.row.economy.first {
  margin-top: 1.8rem;
}
.row.exit {
  margin-top: 1.3rem;
}
/* Doors. */
.row.exit::before,
.row.exit::after {
  content: '';
  position: absolute;
  top: -1.1rem;
  width: 0.32rem;
  height: 1.9rem;
  background: var(--ember);
}
.row.exit::before {
  left: calc(var(--skin) * -1);
}
.row.exit::after {
  right: calc(var(--skin) * -1);
}
/* The wings grow out of the rows that they cover. */
.row.wingtop::before,
.row.wingtop::after {
  content: '';
  position: absolute;
  z-index: 0;
  top: 0;
  width: 40rem;
  height: calc(var(--seat) * 13);
  background: var(--mist);
  pointer-events: none;
}
.row.wingtop::before {
  right: calc(100% + var(--skin));
  clip-path: polygon(100% 0, 100% 68%, 0 118%, 0 92%);
}
.row.wingtop::after {
  left: calc(100% + var(--skin));
  clip-path: polygon(0 0, 0 68%, 100% 118%, 100% 92%);
}
.aisle {
  display: grid;
  place-items: center;
  width: var(--aisle);
  font-size: 0.78rem;
  color: var(--quiet);
}
.gap,
.seat {
  width: var(--seat);
  height: calc(var(--seat) * 1.02);
}
.seat {
  position: relative;
  display: grid;
  place-items: center;
  border-radius: 6px 6px 4px 4px;
  background: var(--mist);
  font-size: 0.8rem;
  font-weight: 650;
  line-height: 1;
}
.business .seat {
  width: calc(var(--seat) * 1.35);
  height: calc(var(--seat) * 1.6);
  border-radius: 9px 9px 5px 5px;
}
.seat.business {
  background: var(--rose);
}
.seat.front {
  background: var(--pale);
}
.seat.room {
  background: var(--straw);
}
.seat:hover:not(:disabled) {
  box-shadow: inset 0 0 0 2px var(--night);
}
.seat.taken {
  background: none;
  box-shadow: inset 0 0 0 1px var(--line);
  color: #7d889d;
}
.seat:disabled:not(.taken) {
  opacity: 0.45;
}
.seat.mine {
  background: var(--deep);
  color: #fff;
}
.seat.me {
  background: var(--night);
  color: var(--amber);
  outline: 3px solid var(--amber);
  outline-offset: 1px;
}
.scroller:focus-visible {
  outline-offset: -3px;
}
</style>
