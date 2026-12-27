<script setup lang="ts">
// A boarding pass. The code holds the text of IATA resolution 792, so a real gate could read it.
import { computed } from 'vue';
import { encode } from 'uqr';
import { day, time } from '../lib/say';
import type { BookedFlight, Booking, Pass } from '../lib/types';
import { better } from '../lib/words';
import { airport, city, plane } from '../lib/world';
import SkyPrint from '../sky/SkyPrint.vue';

const props = defineProps<{ trip: Booking; booked: BookedFlight; pass: Pass }>();
const f = computed(() => props.booked.flight);
const s = computed(() => props.booked.status);
const person = computed(() => props.trip.people[props.pass.person]!);
const holder = computed(() => person.value.lap ?? props.pass.person);
const seat = computed(() => props.booked.places.find((p) => p.person === holder.value)?.seat ?? '');
const side = computed(() => {
  const info = plane(f.value.craft).seats.find((x) => x.name === seat.value);
  return info?.side === 'left' || info?.side === 'right' ? info.side : better(props.booked.view);
});
const qr = computed(() => {
  const { data, size } = encode(props.pass.pass?.code ?? '', { ecc: 'M', border: 0 });
  let d = '';
  data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
  return { d, size };
});
</script>

<template>
  <div class="pass" role="group" :aria-label="`Boarding pass of ${person.first} ${person.last}`">
    <div class="sky">
      <SkyPrint
        :strip="booked.view.strip"
        :looking="side"
        :name="f.id"
        :moon="booked.view.moon"
        :span="[f.off, f.on]"
        :label="`The sky from the ${side} side`"
        :ground="0.3"
        still
      />
      <p>
        <b>Sama</b> <span>{{ f.code }}</span>
      </p>
    </div>
    <div class="way">
      <p>
        <strong>{{ f.from }}</strong>
        <span>{{ city(f.from) }}</span>
        <span lang="ar">{{ airport(f.from).city_ar }}</span>
      </p>
      <p>
        <strong>{{ f.to }}</strong>
        <span>{{ city(f.to) }}</span>
        <span lang="ar">{{ airport(f.to).city_ar }}</span>
      </p>
    </div>
    <h3>{{ person.first }} {{ person.last }}</h3>
    <dl>
      <div>
        <dt>Seat</dt>
        <dd>{{ person.lap != null ? 'Lap' : seat }}</dd>
      </div>
      <div>
        <dt>Gate</dt>
        <dd>{{ s.gate ?? '–' }}</dd>
      </div>
      <div>
        <dt>Boarding</dt>
        <dd>{{ time(s.boarding, f.off_zone) }}</dd>
      </div>
      <div>
        <dt>Group</dt>
        <dd>{{ pass.pass?.group }}</dd>
      </div>
    </dl>
    <div class="code">
      <svg :viewBox="`0 0 ${qr.size} ${qr.size}`" role="img" aria-label="Code for the gate"><path :d="qr.d" /></svg>
      <p>
        {{ day(s.off, f.off_zone) }}, {{ time(s.off, f.off_zone) }}<br />
        Terminal {{ s.terminal }}<br />
        <span class="mono">{{ pass.ticket }}</span><br />
        No. <span class="mono">{{ pass.pass?.sequence }}</span>
      </p>
    </div>
  </div>
</template>

<style scoped>
.pass {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: min(23rem, 100%);
  background: var(--paper);
  border-radius: 14px;
  overflow: hidden;
  break-inside: avoid;
}
.sky {
  position: relative;
  height: 8.5rem;
}
.sky p {
  position: absolute;
  inset: auto 1.2rem 0.55rem;
  display: flex;
  justify-content: space-between;
  color: #fff;
  font-weight: 650;
}
.sky b {
  font-stretch: 122%;
  font-weight: 800;
}
.way {
  display: flex;
  justify-content: space-between;
  padding: 1rem 1.2rem 0;
}
.way p {
  display: grid;
  line-height: 1.25;
}
.way p:last-child {
  text-align: end;
}
strong {
  font-size: min(3.1rem, 12vw);
  font-weight: 820;
  font-stretch: 116%;
  line-height: 0.95;
  letter-spacing: -0.03em;
}
.way [lang] {
  font-size: 0.9rem;
  color: var(--quiet);
}
h3 {
  padding: 1rem 1.2rem 0;
  font-size: 1.2rem;
}
dl {
  display: grid;
  grid-template-columns: repeat(4, auto);
  justify-content: space-between;
  padding: 0.8rem 1.2rem 1rem;
}
dt {
  font-size: 0.85rem;
  color: var(--quiet);
}
dd {
  font-size: 1.45rem;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}
.code {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.8rem 1.1rem;
  padding: 1.1rem 1.2rem 1.3rem;
  border-top: 2px dashed var(--line);
  font-family: var(--text);
  letter-spacing: 0;
  line-height: 1.45;
}
.code p {
  white-space: nowrap;
  font-size: 0.97rem;
}
.code svg {
  flex: none;
  width: min(8.6rem, 31vw);
  fill: var(--night);
  shape-rendering: crispEdges;
}
</style>

<!-- Not scoped: on paper there are the passes and nothing else. -->
<style>
@media print {
  body:has(dialog .pass) {
    #app > :not(main),
    main > div > :not(dialog),
    dialog header,
    dialog .btn {
      display: none !important;
    }
    dialog {
      position: absolute;
      inset: 0;
      width: 100%;
      max-width: none;
      max-height: none;
      margin: 0;
      overflow: visible;
    }
    .inside,
    .passes {
      margin: 0;
      padding: 0;
      background: none;
    }
    .pass {
      zoom: 0.85;
      border: 1px solid #000;
      print-color-adjust: exact;
    }
  }
}
</style>
