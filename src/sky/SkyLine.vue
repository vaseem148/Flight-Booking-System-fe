<script setup lang="ts">
// The sky of a flight as a scale: whoever drags along it moves through the hours.
import { computed } from 'vue';
import type { Flight, View } from '../lib/types';
import { time } from '../lib/say';
import { clockOf } from '../lib/words';
import SkyPrint from './SkyPrint.vue';
import type { Looking } from './print';

const at = defineModel<number>({ default: 0 });
const props = defineProps<{ flight: Flight; view: View; looking: Looking; quiet?: boolean; ground?: number }>();
const moment = computed(() => props.flight.off + at.value * (props.flight.on - props.flight.off));
const where = (seconds: number) => ((seconds - props.flight.off) / (props.flight.on - props.flight.off)) * 100;
const spoken = computed(() => `${time(moment.value, props.flight.off_zone)}${clockOf(props.flight)}`);
</script>

<template>
  <div class="line" :style="{ '--at': `${at * 100}%` }">
    <SkyPrint
      :strip="view.strip"
      :looking="looking"
      :name="flight.id"
      :moon="view.moon"
      :span="[flight.off, flight.on]"
      :ground="ground"
    />
    <template v-if="!quiet">
      <i class="needle" />
      <span class="tag mono">{{ spoken }}</span>
      <span
        v-for="m in view.moments"
        :key="m.at"
        class="event"
        :class="{ flip: where(m.at) > 80 }"
        :style="{ left: `${where(m.at)}%` }"
      >
        {{ m.what }}
      </span>
      <input
        v-model.number="at"
        type="range"
        min="0"
        max="1"
        step="0.002"
        aria-label="A moment during the flight"
        :aria-valuetext="spoken"
      />
    </template>
  </div>
</template>

<style scoped>
.line {
  position: relative;
  height: 100%;
}
.needle {
  position: absolute;
  inset: 0 auto 0 var(--at);
  width: 2px;
  margin-left: -1px;
  background: #fff;
  pointer-events: none;
}
.tag {
  position: absolute;
  top: 0;
  left: var(--at);
  padding: 0.15rem 0.45rem;
  background: #fff;
  color: var(--night);
  font-size: 0.88rem;
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
  /* It leans to the other side on the way, and so it never sticks out. */
  transform: translateX(calc(var(--at) * -1));
}
.event {
  position: absolute;
  bottom: 0.3rem;
  padding-inline-start: 0.45rem;
  border-inline-start: 2px solid var(--amber);
  color: #fff;
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1.1;
  pointer-events: none;
}
.event.flip {
  transform: translateX(-100%);
  padding-inline: 0 0.45rem;
  border-inline-start: 0;
  border-inline-end: 2px solid var(--amber);
}
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: ew-resize;
}
.line:has(input:focus-visible) {
  outline: 3px solid var(--blue);
  outline-offset: 3px;
}
</style>
