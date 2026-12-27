<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Moon, Strip } from '../lib/types';
import { drawPrint, seedOf, type Looking } from './print';

const props = defineProps<{
  strip: Strip;
  looking: Looking;
  /** The same name always gives the same stars and hills. */
  name: string;
  moon?: Moon | null;
  span?: [number, number];
  ground?: number;
  label?: string;
  still?: boolean;
}>();

const canvas = ref<HTMLCanvasElement>();
const shown = ref(false);
let watcher: ResizeObserver | undefined;

function draw() {
  const c = canvas.value;
  if (!c || !c.clientWidth) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [c.clientWidth, c.clientHeight];
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  drawPrint(g, w, h, props.strip, {
    looking: props.looking,
    seed: seedOf(props.name),
    moon: props.moon,
    span: props.span,
    ground: props.ground,
  });
  shown.value = true;
}

onMounted(() => {
  watcher = new ResizeObserver(draw);
  watcher.observe(canvas.value!);
});
onBeforeUnmount(() => watcher?.disconnect());
watch(() => [props.strip, props.looking, props.name], draw);
const text = computed(() => props.label ?? `The sky along the flight, from the ${props.looking} windows`);
</script>

<template>
  <canvas ref="canvas" class="print" :class="{ shown, still }" role="img" :aria-label="text" />
</template>

<style scoped>
.print {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--night);
  clip-path: inset(0 100% 0 0);
}
/* It appears the way it is flown. */
.print.shown {
  clip-path: inset(0);
  transition: clip-path 1.1s cubic-bezier(0.3, 0.1, 0.2, 1);
}
.print.still {
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .print.shown {
    transition: none;
  }
}
</style>
