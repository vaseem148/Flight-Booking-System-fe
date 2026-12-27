<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { now } from '../lib/clock';
import { plan, query } from '../lib/plan';
import { count, isoDay, plusDays, shortDay } from '../lib/say';
import AirportField from './AirportField.vue';
import DayPicker from './DayPicker.vue';
import Icon from './Icon.vue';
import Stepper from './Stepper.vue';

const router = useRouter();
const form = ref<HTMLFormElement>();
const open = ref<'' | 'days' | 'people'>('');
const single = ref(!plan.back && !!plan.out);
const soon = plusDays(isoDay(now.value, 240), 1);
if (!plan.out || plan.out < soon) {
  plan.out = plusDays(soon, 13);
  if (!single.value) plan.back = plusDays(soon, 23);
}

const swap = () => ([plan.from, plan.to] = [plan.to, plan.from]);
function only(oneWay: boolean) {
  single.value = oneWay;
  plan.back = oneWay ? '' : plusDays(plan.out, 10);
}
const people = computed(() => {
  const n = plan.people.adult + plan.people.child + plan.people.infant;
  return count(n, 'traveller');
});
const full = computed(() => plan.people.adult + plan.people.child + plan.people.infant >= 9);
const away = (e: Event) => {
  if (!form.value?.contains(e.target as Node)) open.value = '';
};
onMounted(() => document.addEventListener('pointerdown', away));
onBeforeUnmount(() => document.removeEventListener('pointerdown', away));

function go() {
  open.value = '';
  plan.chosen = [];
  void router.push({ path: '/flights', query: query() });
}
</script>

<template>
  <form ref="form" class="search" aria-label="Find a flight" @submit.prevent="go" @keydown.esc="open = ''">
    <div class="ways" role="group" aria-label="Return or one way">
      <button type="button" :aria-pressed="!single" @click="only(false)">There and back</button>
      <button type="button" :aria-pressed="single" @click="only(true)">One way</button>
    </div>
    <div class="fields">
      <AirportField v-model="plan.from" class="cell" label="From" :without="plan.to" />
      <button type="button" class="swap" aria-label="Swap the two cities" @click="swap"><Icon name="swap" /></button>
      <AirportField v-model="plan.to" class="cell to" label="To" :without="plan.from" />
      <button type="button" class="cell pick" :aria-expanded="open === 'days'" @click="open = open === 'days' ? '' : 'days'">
        <span>{{ single ? 'Day' : 'Days' }}</span>
        <b
          >{{ shortDay(plan.out).slice(4)
          }}<template v-if="!single"> to {{ plan.back ? shortDay(plan.back).slice(4) : '…' }}</template></b
        >
        <small>{{ shortDay(plan.out).slice(0, 3) }}{{ plan.back ? `, back on ${shortDay(plan.back).slice(0, 3)}` : '' }}</small>
      </button>
      <button
        type="button"
        class="cell pick who"
        :aria-expanded="open === 'people'"
        @click="open = open === 'people' ? '' : 'people'"
      >
        <span>Who</span>
        <b>{{ people }}</b>
        <small>{{ plan.people.child || plan.people.infant ? 'with children' : 'grown-ups only' }}</small>
      </button>
      <button type="submit" class="btn sign go" :disabled="!single && !plan.back">Show flights <Icon name="arrow" /></button>
    </div>
    <div v-if="open === 'days'" class="drop wide">
      <DayPicker
        :from="plan.from"
        :to="plan.to"
        :out="plan.out"
        :back="plan.back"
        :single="single"
        @pick="(out, back) => ((plan.out = out), (plan.back = back))"
        @done="open = ''"
      />
    </div>
    <div v-if="open === 'people'" class="drop people">
      <p>
        <span>Adults <small>from 12 years</small></span>
        <Stepper
          v-model="plan.people.adult"
          what="adult"
          :min="Math.max(1, plan.people.infant)"
          :max="full ? plan.people.adult : 9"
        />
      </p>
      <p>
        <span>Children <small>2 to 11</small></span>
        <Stepper v-model="plan.people.child" what="child" :max="full ? plan.people.child : 8" />
      </p>
      <p>
        <span>Babies <small>on a lap</small></span>
        <Stepper v-model="plan.people.infant" what="baby" :max="full ? plan.people.infant : plan.people.adult" />
      </p>
      <button type="button" class="btn small" @click="open = ''">Done</button>
    </div>
  </form>
</template>

<style scoped>
.search {
  position: relative;
  background: var(--paper);
  color: var(--ink);
  border-radius: 8px;
}
.ways {
  position: absolute;
  bottom: 100%;
  left: 0;
  display: flex;
  gap: 2px;
}
.ways button {
  min-height: 2.75rem;
  padding: 0 1.1rem;
  border-radius: 7px 7px 0 0;
  background: #ffffffc4;
  font-weight: 600;
}
.ways button[aria-pressed='true'] {
  background: var(--paper);
  font-weight: 700;
}
.fields {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) auto minmax(0, 1.15fr) minmax(0, 1.25fr) minmax(0, 0.85fr) auto;
  align-items: stretch;
}
.cell {
  border-inline-end: 1px solid var(--line);
}
.swap {
  align-self: center;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  margin-inline: -1.4rem;
  z-index: 1;
  border-radius: 5px;
  background: var(--wash);
}
.swap:hover {
  background: var(--amber);
}
.to {
  padding-inline-start: 2rem;
}
.pick {
  display: grid;
  align-content: center;
  padding: 0.7rem 1rem 0.65rem;
}
.pick:hover,
.pick[aria-expanded='true'] {
  background: var(--wash);
}
.pick span {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--quiet);
}
.pick b {
  overflow: hidden;
  font-size: clamp(1.05rem, 1.5vw, 1.25rem);
  font-weight: 700;
  line-height: 1.75;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.pick small {
  font-size: 0.88rem;
  color: var(--quiet);
}
.go {
  margin: 0.8rem;
  min-width: 11rem;
  font-size: 1.08rem;
}
.drop {
  position: absolute;
  z-index: 20;
  top: calc(100% + 6px);
  right: 0;
  background: var(--paper);
  border: 2px solid var(--night);
  border-radius: 8px;
}
.drop.wide {
  width: min(49rem, 100%);
}
.people {
  display: grid;
  gap: 0.7rem;
  width: min(23rem, 100%);
  padding: 1.1rem;
}
.people p {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 650;
}
.people small {
  display: block;
  font-weight: 400;
  color: var(--quiet);
}
@media (max-width: 1040px) {
  .fields {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  }
  .to {
    border: 0;
  }
  .pick {
    border-top: 1px solid var(--line);
    grid-column: 1 / 3;
  }
  .who {
    grid-column: 3;
    border-inline-end: 0;
  }
  .go {
    grid-column: 1 / -1;
  }
}
@media (max-width: 560px) {
  .fields {
    grid-template-columns: 1fr;
  }
  .cell {
    border: 0;
    border-bottom: 1px solid var(--line);
  }
  .to {
    padding-inline-start: 1rem;
  }
  .swap {
    position: absolute;
    top: 4rem;
    right: 0.9rem;
    margin: 0;
  }
  .pick,
  .who {
    grid-column: 1;
    border-top: 0;
  }
}
</style>
