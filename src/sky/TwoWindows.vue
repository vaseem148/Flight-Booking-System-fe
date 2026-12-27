<script setup lang="ts">
// One flight, one minute, two windows.
import { computed, ref } from 'vue';
import type { Flight, View } from '../lib/types';
import { time } from '../lib/say';
import { better } from '../lib/words';
import SkyLine from './SkyLine.vue';
import WindowView from './WindowView.vue';

const props = defineProps<{ flight: Flight; view: View; wing?: boolean; only?: 'left' | 'right' | null; start?: number }>();
const first = props.view.moments[0];
const at = ref(props.start ?? (first ? (first.at - props.flight.off) / (props.flight.on - props.flight.off) - 0.02 : 0.45));
const moment = computed(() => props.flight.off + at.value * (props.flight.on - props.flight.off));
const seen = (side: 'left' | 'right') => {
  const near = props.view.sights.filter((s) => s.side === side && Math.abs(s.at - moment.value) < 16 * 60);
  return near[0] ? `${near[0].name}, ${near[0].km} km away` : '';
};
const upper = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : '');
defineExpose({ at });
</script>

<template>
  <div class="two">
    <div class="windows">
      <figure v-for="side in ['left', 'right'] as const" :key="side" :class="{ dim: only && only !== side }">
        <WindowView :strip="view.strip" :looking="side" :at="at" :name="flight.id" :wing="wing" />
        <figcaption>
          <b>{{ side === 'left' ? 'Left' : 'Right' }} window</b>
          <span>{{ upper(seen(side)) || '\u00a0' }}</span>
        </figcaption>
      </figure>
    </div>
    <div class="scale">
      <SkyLine v-model="at" :flight="flight" :view="view" :looking="only ?? better(view)" />
    </div>
    <p class="ends mono">
      <span
        ><b class="code">{{ flight.from }}</b> {{ time(flight.off, flight.off_zone) }}</span
      >
      <span class="drag">Drag along the sky</span>
      <span
        >{{ time(flight.on, flight.on_zone) }} <b class="code">{{ flight.to }}</b></span
      >
    </p>
  </div>
</template>

<style scoped>
.windows {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: clamp(1rem, 5vw, 3.5rem);
  max-width: 34rem;
  margin: 0 auto 1.4rem;
}
figure > :first-child {
  transition: opacity 0.25s;
}
.dim > :first-child {
  opacity: 0.35;
}
figcaption {
  margin-top: 0.7rem;
  text-align: center;
  line-height: 1.3;
}
figcaption b {
  display: block;
}
figcaption span {
  font-size: 0.92rem;
}
.scale {
  height: 6.5rem;
}
.ends {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 0.4rem;
  font-size: 0.9rem;
}
.drag {
  opacity: 0.8;
}
</style>
