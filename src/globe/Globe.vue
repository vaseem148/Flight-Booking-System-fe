<script lang="ts">
import type { Flight } from '../lib/types';
export interface InAir {
  flight: Flight;
  lat: number;
  lon: number;
  heading: number;
  done: number;
  off: number;
  on: number;
}
export interface Pin {
  code: string;
  text: string;
  /** Bigger ones are drawn first and push others away. */
  worth: number;
}
</script>
<script setup lang="ts">
// The earth as it looks at this hour: flat inks, the night in four steps, and every flight on its great circle.
import { geoCircle, geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import land110 from 'world-atlas/land-110m.json';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { feature } from 'topojson-client';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { airport, world } from '../lib/world';
import { INKS } from '../sky/inks';

const props = defineProps<{
  planes?: InAir[];
  sun?: [number, number] | null;
  pins?: Pin[];
  /** Cities that are joined by lines although no aircraft is on its way. */
  from?: string;
  centre: [lon: number, lat: number];
  zoom?: number;
  still?: boolean;
}>();
const chosen = defineModel<string>('chosen', { default: '' });
const emit = defineEmits<{ pin: [code: string] }>();

const topology = land110 as unknown as Topology<{ land: GeometryCollection }>;
const land = feature(topology, topology.objects.land);
const grid = geoGraticule10();
const box = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const labels = ref<{ code: string; text: string; x: number; y: number; under: boolean }[]>([]);
const over = ref('');
const projection = geoOrthographic().clipAngle(90).precision(0.4);
let turn: [number, number] = [-props.centre[0], -props.centre[1]];
let scale = props.zoom ?? 1;
let [frame, dirty, held, spun] = [0, true, false, 0];
let watcher: ResizeObserver | undefined;
let spots: { id: string; x: number; y: number }[] = [];

const point = (code: string): [number, number] => [airport(code).lon, airport(code).lat];

function draw() {
  const c = canvas.value!;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [c.clientWidth, c.clientHeight];
  if (!w) return;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr))
    [c.width, c.height] = [Math.round(w * dpr), Math.round(h * dpr)];
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const r = (Math.min(w, h) / 2 - 10) * scale;
  projection
    .translate([w / 2, h / 2])
    .scale(r)
    .rotate([turn[0], turn[1]]);
  const path = geoPath(projection, g);
  const fill = (shape: Parameters<typeof path>[0], ink: string) => {
    g.beginPath();
    path(shape);
    g.fillStyle = ink;
    g.fill();
  };
  fill({ type: 'Sphere' }, INKS.blue);
  g.beginPath();
  path(grid);
  g.strokeStyle = '#ffffff1c';
  g.lineWidth = 1;
  g.stroke();
  fill(land, INKS.mist);

  if (props.sun) {
    const night: [number, number] = [props.sun[1] + 180, -props.sun[0]];
    for (const depth of [0, 6, 12, 18])
      fill(
        geoCircle()
          .center(night)
          .radius(90 - depth)
          .precision(3)(),
        '#0a0f2c52',
      );
  }

  const front = (at: [number, number]) => geoDistance(at, [-turn[0], -turn[1]]) < 1.54;
  // The network, faint.
  if (props.from) {
    g.strokeStyle = '#ffffff8a';
    g.lineWidth = 1;
    for (const p of props.pins ?? []) {
      g.beginPath();
      path({ type: 'LineString', coordinates: [point(props.from), point(p.code)] });
      g.stroke();
    }
  }
  const dots = new Set(
    (props.planes ?? [])
      .flatMap((p) => [p.flight.from, p.flight.to])
      .concat(
        (props.pins ?? []).map((p) => p.code),
        props.from ?? [],
      ),
  );
  for (const code of dots.size ? dots : world.value.airports.map((a) => a.code)) {
    if (!front(point(code))) continue;
    const [x, y] = projection(point(code))!;
    g.fillStyle = code === props.from || code === 'DXB' ? INKS.amber : '#fff';
    const s = code === props.from || code === 'DXB' ? 7 : 4;
    g.fillRect(x - s / 2, y - s / 2, s, s);
  }

  spots = [];
  for (const p of props.planes ?? []) {
    const [a, b] = [point(p.flight.from), point(p.flight.to)];
    const strong = p.flight.id === (over.value || chosen.value);
    const way = geoInterpolate(a, b);
    const line = (from: number, to: number) => Array.from({ length: 25 }, (_, i) => way(from + ((to - from) * i) / 24));
    g.lineWidth = strong ? 3 : 1.2;
    g.strokeStyle = strong ? INKS.amber : '#ffffffb8';
    g.beginPath();
    path({ type: 'LineString', coordinates: line(0, p.done) });
    g.stroke();
    if (strong) {
      g.setLineDash([3, 6]);
      g.beginPath();
      path({ type: 'LineString', coordinates: line(p.done, 1) });
      g.stroke();
      g.setLineDash([]);
    }
    const here: [number, number] = [p.lon, p.lat];
    if (!front(here)) continue;
    const [x, y] = projection(here)!;
    const [nx, ny] = projection(way(Math.min(1, p.done + 0.012)) as [number, number]) ?? [x, y];
    spots.push({ id: p.flight.id, x, y });
    glyph(g, x, y, Math.atan2(ny - y, nx - x), strong ? 1.7 : 1, strong ? INKS.amber : '#fff');
  }
  place(front);
}

/** An aircraft from above, small enough for sixty of them. */
function glyph(g: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, ink: string) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(size, size);
  g.beginPath();
  const half: [number, number][] = [
    [8, 0],
    [5, 1.2],
    [2.4, 1.3],
    [-2.2, 7.4],
    [-3.8, 7.4],
    [-1.4, 1.3],
    [-5, 1.1],
    [-6.6, 3.2],
    [-7.8, 3.2],
    [-6.9, 0],
  ];
  half.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  [...half].reverse().forEach(([px, py]) => g.lineTo(px, -py));
  g.closePath();
  g.fillStyle = ink;
  g.strokeStyle = INKS.night;
  g.lineWidth = 1.6;
  g.stroke();
  g.fill();
  g.restore();
}

/** Price tags keep out of each other's way: the cheaper one stays. */
function place(front: (at: [number, number]) => boolean) {
  if (!props.pins) return;
  const kept: typeof labels.value = [];
  const w = canvas.value!.clientWidth;
  for (const p of [...props.pins].sort((a, b) => b.worth - a.worth)) {
    const at = point(p.code);
    if (!front(at) || geoDistance(at, [-turn[0], -turn[1]]) > 1.38) continue;
    const [x, y] = projection(at)!;
    const wide = p.text.length * 7.6 + 18;
    if (x < wide / 2 || x > w - wide / 2) continue;
    if (kept.some((k) => Math.abs(k.x - x) < (wide + k.text.length * 7.6 + 18) / 2 && Math.abs(k.y - y) < 32)) continue;
    kept.push({ code: p.code, text: p.text, x, y, under: false });
  }
  labels.value = kept;
}

function loop() {
  frame = requestAnimationFrame(loop);
  if (!props.still && !held && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (++spun % 2) return;
    turn = [turn[0] + 0.05, turn[1]];
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    draw();
  }
}

let grip: { x: number; y: number; turn: [number, number]; moved: boolean } | null = null;
function down(e: PointerEvent) {
  grip = { x: e.clientX, y: e.clientY, turn: [...turn], moved: false };
  held = true;
  canvas.value!.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  const rect = canvas.value!.getBoundingClientRect();
  if (grip) {
    const k = 57 / projection.scale();
    const [dx, dy] = [e.clientX - grip.x, e.clientY - grip.y];
    if (Math.abs(dx) + Math.abs(dy) > 5) grip.moved = true;
    turn = [grip.turn[0] + dx * k, Math.max(-75, Math.min(75, grip.turn[1] - dy * k))];
    dirty = true;
    return;
  }
  const [x, y] = [e.clientX - rect.left, e.clientY - rect.top];
  const near = spots.map((s) => ({ ...s, d: Math.hypot(s.x - x, s.y - y) })).sort((a, b) => a.d - b.d)[0];
  const next = near && near.d < 22 ? near.id : '';
  if (next !== over.value) {
    over.value = next;
    dirty = true;
  }
}
function up() {
  if (grip && !grip.moved && over.value) chosen.value = over.value;
  grip = null;
}
function wheel(e: WheelEvent) {
  if (!e.ctrlKey) return;
  e.preventDefault();
  zoomBy(e.deltaY < 0 ? 1.12 : 0.89);
}
function zoomBy(f: number) {
  scale = Math.max(0.9, Math.min(6, scale * f));
  dirty = true;
}
function look([lon, lat]: [number, number]) {
  const [from, start] = [[...turn] as [number, number], performance.now()];
  const to: [number, number] = [from[0] + ((((-lon - from[0]) % 360) + 540) % 360) - 180, Math.max(-60, Math.min(60, -lat))];
  held = true;
  const step = (t: number) => {
    const f = Math.min(1, (t - start) / 900);
    const s = f * f * (3 - 2 * f);
    turn = [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s];
    dirty = true;
    if (f < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
defineExpose({ zoomBy, look });

onMounted(() => {
  watcher = new ResizeObserver(() => (dirty = true));
  watcher.observe(box.value!);
  loop();
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  watcher?.disconnect();
});
watch(
  () => [props.planes, props.sun, props.pins, props.from, chosen.value],
  () => (dirty = true),
);
</script>

<template>
  <div ref="box" class="globe" :class="{ aim: over }">
    <canvas
      ref="canvas"
      role="img"
      aria-label="The earth at this hour with the flights of Sama. The same flights are listed next to it."
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointerleave="over = ''"
      @wheel="wheel"
    />
    <button
      v-for="l in labels"
      :key="l.code"
      type="button"
      class="pin mono"
      tabindex="-1"
      aria-hidden="true"
      :style="{ transform: `translate(${l.x}px, ${l.y}px) translate(-50%, 7px)` }"
      @click="emit('pin', l.code)"
    >
      {{ l.text }}
    </button>
  </div>
</template>

<style scoped>
.globe {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: pan-y;
}
canvas:active {
  cursor: grabbing;
}
.aim canvas {
  cursor: pointer;
}
.pin {
  position: absolute;
  left: 0;
  top: 0;
  padding: 0.12rem 0.5rem;
  border-radius: 3px;
  background: var(--amber);
  color: var(--night);
  font-size: 0.8rem;
  font-weight: 700;
  white-space: nowrap;
}
.pin:hover {
  background: #fff;
  z-index: 2;
}
</style>
