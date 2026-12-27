<script setup lang="ts">
// One decision of the operations desk: later, at another gate, or not at all.
import { computed, onMounted, reactive, ref, shallowRef } from 'vue';
import { get, post, remove, why } from '../lib/api';
import { count, duration, list, time } from '../lib/say';
import type { InShort } from '../lib/types';
import { phase } from '../lib/words';
import { city } from '../lib/world';
import Icon from './Icon.vue';
import Sheet from './Sheet.vue';

const props = defineProps<{ id: string; title: string }>();
const emit = defineEmits<{ close: []; done: [said: string] }>();

interface Strip extends Omit<InShort, 'strip'> {
  change: { delay: number; gate: string | null; cancelled: boolean; why: string } | null;
  own: { name: string; seat: string; reference: string }[];
  taken: number;
  next: InShort | null;
}
const strip = shallowRef<Strip | null>(null);
const wish = reactive({ delay: 0, gate: '', cancelled: false, why: '' });
const trouble = ref('');
const REASONS = [
  'Fog over the runway.',
  'A strike at the airport.',
  'A part has to be changed.',
  'The crew has been on duty too long.',
];
onMounted(async () => {
  try {
    const s = await get<Strip>(`/api/desk/${props.id}`);
    const c = s.change;
    Object.assign(wish, { delay: c?.delay ?? 0, gate: c?.gate ?? '', cancelled: c?.cancelled ?? false, why: c?.why ?? '' });
    strip.value = s;
  } catch (e) {
    trouble.value = why(e);
  }
});
const gone = computed(() => ['taxiing', 'air', 'landed', 'arrived'].includes(strip.value!.status.state));
const ground = computed(() => duration((strip.value!.next!.status.off - strip.value!.status.on) / 60));

/** What the decision does to the flights that wait for the same aircraft. */
function inWords({ told, later }: { told: number; later: InShort[] }): string {
  const waits = ({ flight, status }: InShort) => {
    const how =
      status.state === 'cancelled'
        ? 'is cancelled'
        : status.delay > 10
          ? `is ${duration(status.delay)} late`
          : 'is on time again';
    return `${flight.code} from ${city(flight.from)} ${how}`;
  };
  const heard = told ? ` ${count(told, 'booking')} of yours heard of it.` : '';
  if (!later.length) return `Done. No other flight feels it.${heard}`;
  const more = later.length - 3;
  const names = [...later.slice(0, 3).map(waits), ...(more > 0 ? [`${count(more, 'more flight')} after that`] : [])];
  return `Done. That is felt later on, too: ${list(names)}.${heard}`;
}
async function send(job: () => Promise<{ told: number; later: InShort[] }>) {
  try {
    emit('done', inWords(await job()));
  } catch (e) {
    trouble.value = why(e);
  }
}
const decide = () =>
  send(() =>
    post(`/api/desk/${props.id}`, {
      ...wish,
      gate: wish.gate || null,
      why: wish.why || (wish.cancelled || wish.delay ? REASONS[0] : ''),
    }),
  );
const undo = () => send(() => remove(`/api/desk/${props.id}`));
</script>

<template>
  <Sheet :title="title" @close="emit('close')">
    <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>
    <template v-if="strip">
      <p>
        {{ time(strip.status.off, strip.flight.off_zone) }} from {{ city(strip.flight.from) }},
        {{ count(strip.taken, 'passenger') }}. {{ phase(strip.status).en }}. {{ strip.status.why }}
        <RouterLink :to="`/flight/${id}`">See the flight</RouterLink>
      </p>
      <p v-if="gone">It has left already. There is nothing to decide any more.</p>
      <form v-else @submit.prevent="decide">
        <p v-if="strip.next && strip.status.state !== 'cancelled'" class="next">
          {{ strip.status.tail }} stands in {{ city(strip.flight.to) }} for {{ ground }} and then flies
          {{ strip.next.flight.code }} to {{ city(strip.next.flight.to) }}.
        </p>
        <fieldset :disabled="wish.cancelled">
          <legend>Later by</legend>
          <div class="chips">
            <button
              v-for="m in [0, 30, 60, 120, 240]"
              :key="m"
              type="button"
              :aria-pressed="wish.delay === m"
              @click="wish.delay = m"
            >
              {{ m === 0 ? 'on time' : m < 60 ? `${m} min` : `${m / 60} h` }}
            </button>
          </div>
        </fieldset>
        <label class="field">Another gate<input v-model="wish.gate" class="input code" maxlength="4" placeholder="B12" /></label>
        <label class="check"><input v-model="wish.cancelled" type="checkbox" /> Cancel the flight</label>
        <label class="field">
          What do we tell the passengers?
          <input v-model="wish.why" class="input" maxlength="120" list="reasons" :placeholder="REASONS[0]" />
          <datalist id="reasons"><option v-for="r in REASONS" :key="r" :value="r" /></datalist>
        </label>
        <button type="submit" class="btn sign">Decide</button>
        <button v-if="strip.change" type="button" class="btn line" @click="undo"><Icon name="undo" :size="18" /> Undo</button>
      </form>
      <div v-if="strip.own.length" class="own">
        <h3>Yours on board</h3>
        <p v-for="p in strip.own" :key="p.seat">
          <b class="mono">{{ p.seat }}</b> {{ p.name }}
          <RouterLink :to="`/trip/${p.reference}`" class="code">{{ p.reference }}</RouterLink>
        </p>
      </div>
    </template>
  </Sheet>
</template>

<style scoped>
form {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 1rem;
}
form > :not(.btn) {
  grid-column: 1 / -1;
}
.next {
  padding: 0.7rem 0.9rem;
  border-inline-start: 4px solid var(--amber);
  background: var(--wash);
}
fieldset {
  border: 0;
}
legend {
  padding-bottom: 0.4rem;
  font-weight: 600;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.chips button {
  min-height: 2.75rem;
  padding: 0 0.9rem;
  border-radius: 5px;
  background: var(--wash);
  font-weight: 600;
}
.chips button[aria-pressed='true'] {
  background: var(--night);
  color: #fff;
}
.check {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.75rem;
  font-weight: 600;
}
.check input {
  width: 1.4rem;
  height: 1.4rem;
  accent-color: var(--ember);
}
form .line {
  justify-self: start;
}
.input.code {
  text-transform: uppercase;
}
.own {
  padding-top: 1rem;
  border-top: 2px solid var(--night);
}
</style>
