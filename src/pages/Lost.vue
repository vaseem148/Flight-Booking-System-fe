<script setup lang="ts">
import type { Strip } from '../lib/types';
import SkyPrint from '../sky/SkyPrint.vue';

/** An evening somewhere, made up. */
const strip: Strip = {
  sun: Array.from({ length: 48 }, (_, i) => Math.round(90 - i * 6.4)),
  side: Array(48).fill(-80),
  land: Array.from({ length: 48 }, (_, i) => Number(i > 12 && i < 39)),
};
</script>

<template>
  <section>
    <div class="wrap lost">
      <h1>This gate does not exist.</h1>
      <p>The address is wrong, or the page has moved. The evening is nice all the same.</p>
      <p>
        <RouterLink to="/" class="btn sign">Back to the start</RouterLink>
        <RouterLink to="/board" class="btn line">See the board</RouterLink>
      </p>
    </div>
    <div class="sky"><SkyPrint :strip="strip" looking="left" name="no gate" /></div>
  </section>
</template>

<style scoped>
.lost {
  display: grid;
  gap: 1.4rem;
  padding: clamp(2.5rem, 7vw, 5rem) 0 3rem;
}
p {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  font-size: 1.15rem;
}
.sky {
  height: clamp(14rem, 34vw, 26rem);
  margin-bottom: -5rem;
}
</style>
