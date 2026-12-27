<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ahead, backToNow, goTo, now } from '../lib/clock';
import { day, isoDay, time, until } from '../lib/say';
import Icon from './Icon.vue';

const open = ref(false);
const box = ref<HTMLElement>();
const DUBAI = 240;
const HOUR = 3600;
const jumps = [
  ['6 hours', 6 * HOUR],
  ['1 day', 24 * HOUR],
  ['1 week', 7 * 24 * HOUR],
] as const;
const field = computed(() => `${isoDay(now.value, DUBAI)}T${time(now.value, DUBAI)}`);
function typed(e: Event) {
  const at = Date.parse(`${(e.target as HTMLInputElement).value}:00+04:00`) / 1000;
  if (at > Date.now() / 1000) goTo(at);
}
const away = (e: Event) => {
  if (!box.value?.contains(e.target as Node)) open.value = false;
};
onMounted(() => document.addEventListener('pointerdown', away));
onBeforeUnmount(() => document.removeEventListener('pointerdown', away));
</script>

<template>
  <div ref="box" class="machine" @keydown.esc="open = false">
    <button type="button" class="clock" :class="{ ahead: ahead > 60 }" :aria-expanded="open" @click="open = !open">
      <Icon name="clock" :size="20" />
      <span
        ><span class="mono">{{ time(now, DUBAI) }}</span> <small>{{ ahead > 60 ? day(now, DUBAI) : 'Dubai' }}</small></span
      >
    </button>
    <div v-if="open" class="panel">
      <h2>Put the clock forward</h2>
      <p>
        The whole airline follows from the hour. Jump ahead to check in, to board, or to land, without waiting for the day. Only
        you travel in time; everybody else stays where they are.
      </p>
      <p class="jumps">
        <button v-for="[name, by] in jumps" :key="name" type="button" class="btn small line" @click="goTo(now + by)">
          + {{ name }}
        </button>
      </p>
      <label class="field">
        In Dubai it is
        <input class="input mono" type="datetime-local" :value="field" @change="typed" />
      </label>
      <button v-if="ahead > 60" type="button" class="btn small sign" @click="backToNow()">
        <Icon name="undo" :size="18" /> Back to the present
      </button>
      <p v-if="ahead > 60" class="quiet">You are {{ until(ahead).replace('in ', '') }} ahead.</p>
    </div>
  </div>
</template>

<style scoped>
.machine {
  position: relative;
}
.clock {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding: 0 0.8rem;
  border-radius: 5px;
  font-weight: 600;
  white-space: nowrap;
}
.clock:hover {
  background: #ffffff24;
}
.clock.ahead {
  background: var(--amber);
  color: var(--night);
}
small {
  font-size: 0.88rem;
  font-weight: 500;
}
.panel {
  position: absolute;
  z-index: 50;
  right: 0;
  top: calc(100% + 6px);
  display: grid;
  gap: 0.9rem;
  width: min(23rem, calc(100vw - 2rem));
  padding: 1.2rem;
  border: 2px solid var(--night);
  border-radius: 8px;
  background: var(--paper);
  color: var(--ink);
  font-size: 0.96rem;
}
.panel h2 {
  font-size: 1.35rem;
}
.jumps {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
@media (max-width: 380px) {
  .clock {
    padding: 0 0.5rem;
  }
  .clock svg {
    display: none;
  }
  .clock > span {
    display: grid;
    line-height: 1.15;
    text-align: start;
  }
}
</style>
