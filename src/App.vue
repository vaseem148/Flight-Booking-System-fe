<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { why } from './lib/api';
import { openWorld, world } from './lib/world';
import AppFooter from './ui/AppFooter.vue';
import AppHeader from './ui/AppHeader.vue';

const trouble = ref('');
async function open() {
  trouble.value = '';
  try {
    await openWorld();
  } catch (e) {
    trouble.value = why(e);
  }
}
onMounted(open);
</script>

<template>
  <a class="skip" href="#main">Skip to the content</a>
  <AppHeader />
  <main id="main">
    <p v-if="trouble" class="wrap trouble">{{ trouble }} <button type="button" class="link" @click="open">Try again</button></p>
    <RouterView v-else-if="world.airports.length" v-slot="{ Component, route }">
      <Transition name="page" mode="out-in">
        <component :is="Component" :key="route.path" />
      </Transition>
    </RouterView>
  </main>
  <AppFooter v-if="world.airports.length" />
</template>

<style scoped>
main {
  min-height: 72dvh;
}
.trouble {
  padding: 5rem 0;
  font-size: 1.2rem;
}
.skip {
  position: absolute;
  z-index: 60;
  left: 1rem;
  top: -4rem;
  padding: 0.7rem 1rem;
  background: var(--amber);
  color: var(--night);
  font-weight: 650;
}
.skip:focus {
  top: 0.5rem;
}
</style>
