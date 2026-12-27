<script setup lang="ts">
// Something to hang on the wall afterwards.
import { computed, onMounted, ref, watch } from 'vue';
import type { BookedFlight, Booking } from '../lib/types';
import { better } from '../lib/words';
import { plane } from '../lib/world';
import Icon from '../ui/Icon.vue';
import type { Looking } from './print';
import { drawPoster } from './poster';

const props = defineProps<{ trip: Booking; booked: BookedFlight }>();
const canvas = ref<HTMLCanvasElement>();
const own = computed(() => {
  const seat = plane(props.booked.flight.craft).seats.find((s) => s.name === props.booked.places[0]?.seat);
  return seat?.side === 'left' || seat?.side === 'right' ? seat.side : better(props.booked.view);
});
const side = ref<Looking>(own.value);
const about = computed(() => ({
  name: `${props.trip.people[0]!.first} ${props.trip.people[0]!.last}`,
  seat: props.booked.places.map((p) => p.seat).join(' '),
}));
const draw = () => canvas.value && drawPoster(canvas.value, props.booked, side.value, { wide: 1000, ...about.value });
onMounted(draw);
watch(side, draw);

async function save() {
  const big = document.createElement('canvas');
  await drawPoster(big, props.booked, side.value, { wide: 3000, ...about.value });
  const blob = await new Promise<Blob | null>((r) => big.toBlob(r, 'image/png'));
  if (!blob) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `sama-${props.booked.flight.id.toLowerCase()}-${side.value}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
</script>

<template>
  <div class="poster">
    <canvas ref="canvas" role="img" :aria-label="`Poster of the sky of ${booked.flight.code}`" />
    <div>
      <p>
        The sky you fly through, on 50 by 70 centimetres. Nobody else has this picture: another day, another hour or the other
        side of the aircraft would look different.
      </p>
      <p class="sides" role="group" aria-label="Which window">
        <button v-for="s in ['left', 'right'] as const" :key="s" type="button" :aria-pressed="side === s" @click="side = s">
          {{ s === 'left' ? 'Left' : 'Right' }} window
        </button>
      </p>
      <button type="button" class="btn sign" @click="save"><Icon name="print" /> Save it for the printer</button>
      <p class="quiet">PNG, 3000 by 4200 points.</p>
    </div>
  </div>
</template>

<style scoped>
.poster {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.9fr);
  gap: 2rem;
  align-items: center;
}
canvas {
  width: 100%;
  max-height: 74vh;
  object-fit: contain;
  background: var(--mist);
  padding: 1.2rem;
  border-radius: 6px;
}
.poster > div {
  display: grid;
  gap: 1rem;
  justify-items: start;
}
.sides {
  display: flex;
  gap: 0.35rem;
}
.sides button {
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 5px;
  background: var(--wash);
  font-weight: 600;
}
.sides button[aria-pressed='true'] {
  background: var(--night);
  color: #fff;
}
@media (max-width: 760px) {
  .poster {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
