<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import { airport, search } from '../lib/world';

const model = defineModel<string>({ required: true });
const props = defineProps<{ label: string; without?: string }>();
const id = useId();
const box = ref<HTMLInputElement>();
const typed = ref('');
const open = ref(false);
const at = ref(0);
const found = computed(() => search(typed.value, props.without).slice(0, typed.value ? 7 : 60));
watch(typed, () => (at.value = 0));

function choose(code?: string) {
  if (code) model.value = code;
  open.value = false;
  typed.value = '';
  box.value?.blur();
}
function key(e: KeyboardEvent) {
  const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (move) {
    e.preventDefault();
    open.value = true;
    at.value = (at.value + move + found.value.length) % Math.max(1, found.value.length);
    void nextTick(() => document.getElementById(`${id}-${at.value}`)?.scrollIntoView({ block: 'nearest' }));
  } else if (e.key === 'Enter' && open.value) {
    e.preventDefault();
    choose(found.value[at.value]?.code);
  } else if (e.key === 'Escape') choose();
}
</script>

<template>
  <div class="airport" :class="{ open }">
    <label :for="id">{{ label }}</label>
    <input
      :id="id"
      ref="box"
      role="combobox"
      aria-autocomplete="list"
      autocomplete="off"
      spellcheck="false"
      :aria-expanded="open"
      :aria-controls="`${id}-list`"
      :aria-activedescendant="open ? `${id}-${at}` : undefined"
      :placeholder="airport(model).city"
      :value="open ? typed : airport(model).city"
      @focus="((open = true), (typed = ''))"
      @blur="open = false"
      @input="((typed = ($event.target as HTMLInputElement).value), (open = true))"
      @keydown="key"
    />
    <span class="under"
      ><b class="code">{{ model }}</b> {{ airport(model).name }}</span
    >
    <ul v-show="open" :id="`${id}-list`" role="listbox" :aria-label="label">
      <li
        v-for="(a, i) in found"
        :id="`${id}-${i}`"
        :key="a.code"
        role="option"
        :aria-selected="i === at"
        @mousedown.prevent="choose(a.code)"
        @mousemove="at = i"
      >
        <b class="code">{{ a.code }}</b>
        <span>
          {{ a.city }}
          <small>{{ a.country }}</small>
        </span>
        <span lang="ar" dir="rtl">{{ a.city_ar }}</span>
      </li>
      <li v-if="!found.length" class="none" role="option" aria-selected="false">Sama does not fly there.</li>
    </ul>
  </div>
</template>

<style scoped>
.airport {
  position: relative;
  display: grid;
  align-content: center;
  padding: 0.7rem 1rem 0.65rem;
  min-width: 0;
}
label {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--quiet);
}
input {
  width: 100%;
  border: 0;
  outline: 0;
  background: none;
  font-size: clamp(1.3rem, 2.2vw, 1.75rem);
  font-weight: 720;
  font-stretch: 112%;
  line-height: 1.2;
  letter-spacing: -0.015em;
  text-overflow: ellipsis;
}
input::placeholder {
  color: #7b859e;
}
.airport:focus-within {
  outline: 3px solid var(--blue);
  outline-offset: -3px;
  border-radius: 5px;
}
.under {
  overflow: hidden;
  font-size: 0.88rem;
  color: var(--quiet);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.under b {
  color: var(--ink);
}
ul {
  position: absolute;
  z-index: 30;
  top: calc(100% + 4px);
  left: 0;
  width: max(100%, 21rem);
  max-width: calc(100vw - 2.5rem);
  max-height: 22rem;
  overflow-y: auto;
  background: var(--paper);
  border: 2px solid var(--night);
  border-radius: 5px;
}
li {
  display: grid;
  grid-template-columns: 3.2rem 1fr auto;
  align-items: center;
  padding: 0.55rem 0.9rem;
  cursor: pointer;
  line-height: 1.25;
}
li small {
  display: block;
  color: var(--quiet);
}
li[aria-selected='true'] {
  background: var(--amber);
}
li[aria-selected='true'] small {
  color: var(--ink);
}
li + li {
  border-top: 1px solid var(--wash);
}
li.none {
  display: block;
  background: none;
  cursor: default;
}
</style>
