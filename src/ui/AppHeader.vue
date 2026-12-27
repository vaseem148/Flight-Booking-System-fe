<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import Icon from './Icon.vue';
import TimeMachine from './TimeMachine.vue';

const route = useRoute();
const open = ref(false);
watch(
  () => route.path,
  () => (open.value = false),
);
const LINKS = [
  ['/trips', 'My trips'],
  ['/board', 'Departures'],
  ['/map', 'Map'],
  ['/desk', 'Operations'],
  ['/sales', 'Sales'],
] as const;
</script>

<template>
  <header class="dark" :class="{ open }">
    <div class="wrap">
      <RouterLink to="/" class="home">
        <img src="/icon.svg" alt="" width="34" height="34" />
        <b>Sama</b>
        <span lang="ar">سماء</span>
        <span class="sr">, start page</span>
      </RouterLink>
      <nav aria-label="Pages">
        <RouterLink
          v-for="[to, text] in LINKS"
          :key="to"
          :to="to"
          :class="{ 'router-link-active': to === '/desk' && route.path === '/fleet' }"
          >{{ text }}</RouterLink
        >
      </nav>
      <TimeMachine />
      <button type="button" class="more" :aria-expanded="open" aria-label="Pages" @click="open = !open">
        <Icon :name="open ? 'close' : 'down'" />
      </button>
    </div>
  </header>
</template>

<style scoped>
header {
  position: relative;
  z-index: 40;
  background: var(--night);
  color: #fff;
}
.wrap {
  display: flex;
  align-items: center;
  gap: 0.4rem 1.6rem;
  min-height: 4rem;
}
.home {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.45rem;
  font-stretch: 122%;
  letter-spacing: -0.02em;
  text-decoration: none;
}
.home b {
  font-weight: 800;
}
.home span {
  font-size: 1rem;
  opacity: 0.75;
}
nav {
  display: flex;
  gap: 0.2rem;
  margin-inline-start: auto;
}
nav a {
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 0.85rem;
  border-radius: 5px;
  font-weight: 600;
  text-decoration: none;
}
nav a:hover {
  background: #ffffff24;
}
nav a.router-link-active {
  box-shadow: inset 0 -3px 0 var(--amber);
  border-radius: 0;
}
.more {
  display: none;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 5px;
}
@media (max-width: 860px) {
  .wrap {
    flex-wrap: wrap;
  }
  .home {
    margin-inline-end: auto;
  }
  .more {
    display: grid;
  }
  nav {
    display: none;
    order: 5;
    width: 100%;
    margin: 0;
    padding-bottom: 0.8rem;
    flex-wrap: wrap;
  }
  .open nav {
    display: flex;
  }
}
@media (max-width: 460px) {
  .home span {
    display: none;
  }
  .wrap {
    gap: 0.4rem;
  }
}
@media (max-width: 380px) {
  .home {
    gap: 0.4rem;
    font-size: 1.3rem;
  }
}
</style>
