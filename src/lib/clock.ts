// The time machine. Everything about a flight follows from the hour, so a visitor may put the clock forward and see the
// day of departure today. The server believes it, for this visitor only.
import { computed, ref } from 'vue';

const KEY = 'sama.ahead';
const kept = () => {
  try {
    return Math.max(0, Number(localStorage.getItem(KEY)) || 0);
  } catch {
    return 0;
  }
};

/** Seconds that this browser lives in the future. */
export const ahead = ref(kept());
const tick = ref(Math.floor(Date.now() / 1000));
if (typeof document !== 'undefined') {
  setInterval(() => {
    if (!document.hidden) tick.value = Math.floor(Date.now() / 1000);
  }, 1000);
}
export const now = computed(() => tick.value + ahead.value);

export function goTo(at: number) {
  ahead.value = Math.max(0, Math.round(at - Date.now() / 1000));
  tick.value = Math.floor(Date.now() / 1000);
  try {
    localStorage.setItem(KEY, String(ahead.value));
  } catch {
    // A browser that keeps nothing starts in the present again.
  }
}
export const backToNow = () => goTo(0);
