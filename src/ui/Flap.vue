<script lang="ts">
// All flaps of a page turn together: one clock for hundreds of letters.
const turning = new Set<() => boolean>();
let clock = 0;
function turn(step: () => boolean) {
  turning.add(step);
  clock ||= window.setInterval(() => {
    for (const s of turning) if (s()) turning.delete(s);
    if (!turning.size) {
      clearInterval(clock);
      clock = 0;
    }
  }, 45);
}
const DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:';
</script>
<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps<{ text: string; size: number }>();
const fit = (t: string) => t.toUpperCase().slice(0, props.size).padEnd(props.size);
const shown = ref<string[]>([...' '.repeat(props.size)]);
let step: (() => boolean) | null = null;

watch(
  () => fit(props.text),
  (goal) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.value = [...goal];
      return;
    }
    if (step) turning.delete(step);
    const left = [...goal].map((c, i) => (c === shown.value[i] ? 0 : 3 + Math.floor(Math.random() * 9)));
    step = () => {
      shown.value = shown.value.map((c, i) => {
        if (!left[i]) return c;
        left[i]!--;
        return left[i] ? DRUM[Math.floor(Math.random() * DRUM.length)]! : goal[i]!;
      });
      return left.every((n) => !n);
    };
    turn(step);
  },
  { immediate: true },
);
onBeforeUnmount(() => step && turning.delete(step));
</script>

<template>
  <span class="flap" aria-hidden="true">
    <i v-for="(c, i) in shown" :key="i">{{ c }}</i>
  </span>
</template>

<style scoped>
.flap {
  display: flex;
  gap: 2px;
}
i {
  display: grid;
  place-items: center;
  width: var(--cell, 1.35rem);
  height: calc(var(--cell, 1.35rem) * 1.5);
  border-radius: 3px;
  background: linear-gradient(#1b2450 0 49%, #060a20 49% 52%, #151d45 52%);
  font: 700 calc(var(--cell, 1.35rem) * 0.96) / 1 var(--mono);
  font-style: normal;
  white-space: pre;
}
</style>
