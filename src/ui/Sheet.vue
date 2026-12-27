<script setup lang="ts">
import { onMounted, ref } from 'vue';
import Icon from './Icon.vue';

defineProps<{ title: string; wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
</script>

<template>
  <dialog ref="dialog" :class="{ wide }" @close="emit('close')" @click.self="dialog?.close()">
    <div class="inside">
      <header>
        <h2>{{ title }}</h2>
        <button type="button" aria-label="Close" @click="dialog?.close()"><Icon name="close" /></button>
      </header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(30rem, calc(100vw - 1.5rem));
  max-height: calc(100dvh - 1.5rem);
  margin: auto;
  border: 0;
  border-radius: 10px;
  background: var(--paper);
  color: var(--ink);
}
dialog.wide {
  width: min(64rem, calc(100vw - 1.5rem));
}
dialog::backdrop {
  background: #0a0f2cb8;
}
.inside {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.1rem;
  padding: 1.4rem;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 1rem;
}
h2 {
  padding-top: 0.45rem;
  font-size: 1.6rem;
}
header button {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 5px;
  background: var(--wash);
}
header button:hover {
  background: var(--mist);
}
</style>
