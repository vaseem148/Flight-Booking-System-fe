<script setup lang="ts">
import Icon from './Icon.vue';
const model = defineModel<number>({ required: true });
defineProps<{ min?: number; max?: number; what: string }>();
</script>

<template>
  <span class="stepper">
    <button type="button" :disabled="model <= (min ?? 0)" :aria-label="`One ${what} less`" @click="model--">
      <Icon name="minus" />
    </button>
    <b class="mono" aria-live="polite">{{ model }}</b>
    <button type="button" :disabled="model >= (max ?? 9)" :aria-label="`One ${what} more`" @click="model++">
      <Icon name="plus" />
    </button>
  </span>
</template>

<style scoped>
.stepper {
  display: inline-flex;
  align-items: center;
}
button {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 5px;
  background: var(--wash);
}
button:hover:not(:disabled) {
  background: var(--mist);
}
button:disabled {
  opacity: 0.35;
}
b {
  min-width: 2.4rem;
  text-align: center;
  font-size: 1.1rem;
}
</style>
