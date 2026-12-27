<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Strip } from '../lib/types';
import { seedOf, type Looking } from './print';
import { drawWindow } from './window';

const props = defineProps<{ strip: Strip; looking: Looking; at: number; name: string; wing?: boolean; label?: string }>();
const canvas = ref<HTMLCanvasElement>();
let watcher: ResizeObserver | undefined;
function draw() {
  const c = canvas.value;
  if (!c?.clientWidth) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [c.clientWidth, c.clientHeight];
  if (c.width !== Math.round(w * dpr)) [c.width, c.height] = [Math.round(w * dpr), Math.round(h * dpr)];
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawWindow(g, w, h, props.strip, { looking: props.looking, at: props.at, wing: !!props.wing, seed: seedOf(props.name) });
}
onMounted(() => {
  watcher = new ResizeObserver(draw);
  watcher.observe(canvas.value!);
});
onBeforeUnmount(() => watcher?.disconnect());
watch(() => [props.strip, props.looking, props.at, props.wing], draw);
</script>

<template>
  <span class="frame">
    <canvas ref="canvas" role="img" :aria-label="label ?? `Out of the ${looking} window`" />
  </span>
</template>

<style scoped>
/* The frame is cut out of the wall of the cabin: two rounded edges, one shadow, no shine. */
.frame {
  display: block;
  aspect-ratio: 0.72;
  padding: 7%;
  border-radius: 41% / 30%;
  background: #f7f9fb;
  box-shadow:
    inset 0 0 0 2px #cfd8e1,
    inset 0 0.5rem 0 #dbe3ea;
}
canvas {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 40% / 29%;
  background: var(--night);
}
</style>
