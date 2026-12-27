<script setup lang="ts">
import { onBeforeUnmount, reactive, ref } from 'vue';
import { code, newId, order as place, why } from '../lib/api';
import { money } from '../lib/say';
import type { Order, Reply } from '../lib/types';
import Icon from './Icon.vue';

const props = defineProps<{ reference: string; order: Order; amount: number; button?: string }>();
const emit = defineEmits<{ done: [] }>();

const card = reactive({ number: '', name: '', until: '', code: '' });
const step = ref<'card' | 'bank' | 'wait'>('card');
const [busy, trouble, hint, answer] = [ref(false), ref(''), ref(''), ref('')];
let id = newId();
let timer = 0;
onBeforeUnmount(() => clearTimeout(timer));

const digits = (s: string) => s.replace(/\D/g, '');
const spaced = (s: string) =>
  digits(s)
    .slice(0, 19)
    .replace(/(.{4})(?=.)/g, '$1 ');
const slashed = (s: string) => {
  const d = digits(s).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
};
const TRIALS = [
  ['4242 4242 4242 4242', 'One that works'],
  ['4000 0025 0000 3155', 'One that asks for a code'],
  ['4000 0000 0000 9995', 'An empty one'],
] as const;
const fill = (number: string) => Object.assign(card, { number, name: card.name || 'Noor Rahman', until: '12 / 31', code: '123' });

function heard(r: Reply) {
  if (r.state === 'done') return emit('done');
  if (r.state === 'bank') {
    hint.value = r.hint;
    step.value = 'bank';
  } else if (r.state === 'declined') {
    trouble.value = r.why;
    step.value = 'card';
    // Another card is another payment.
    id = newId();
  } else if (r.state === 'wait') {
    step.value = 'wait';
    timer = window.setTimeout(send, 2500);
  }
}
async function send() {
  busy.value = true;
  trouble.value = '';
  try {
    const [month, year] = [Number(digits(card.until).slice(0, 2)), 2000 + Number(digits(card.until).slice(2))];
    heard(await place(props.reference, props.order, id, { number: card.number, name: card.name, month, year, code: card.code }));
  } catch (e) {
    trouble.value = why(e);
    if (step.value === 'wait') timer = window.setTimeout(send, 5000);
  }
  busy.value = false;
}
async function confirm() {
  busy.value = true;
  trouble.value = '';
  try {
    heard(await code(props.reference, id, answer.value));
  } catch (e) {
    trouble.value = why(e);
  }
  answer.value = '';
  busy.value = false;
}
</script>

<template>
  <form v-if="step === 'card'" class="pay" @submit.prevent="send">
    <p class="trials">
      <span>No real card, please. Take</span>
      <button v-for="[number, text] in TRIALS" :key="number" type="button" class="link" @click="fill(number)">{{ text }}</button>
    </p>
    <label class="field all">
      Card number
      <input
        class="input mono"
        inputmode="numeric"
        autocomplete="off"
        required
        placeholder="0000 0000 0000 0000"
        :value="card.number"
        @input="
          card.number = spaced(($event.target as HTMLInputElement).value);
          ($event.target as HTMLInputElement).value = card.number;
        "
      />
    </label>
    <label class="field all">
      Name on the card
      <input v-model="card.name" class="input" autocomplete="off" required />
    </label>
    <label class="field">
      Runs out
      <input
        class="input mono"
        inputmode="numeric"
        autocomplete="off"
        required
        placeholder="MM / YY"
        :value="card.until"
        @input="
          card.until = slashed(($event.target as HTMLInputElement).value);
          ($event.target as HTMLInputElement).value = card.until;
        "
      />
    </label>
    <label class="field">
      Code on the back
      <input
        v-model="card.code"
        class="input mono"
        inputmode="numeric"
        autocomplete="off"
        maxlength="4"
        required
        placeholder="123"
      />
    </label>
    <p v-if="trouble" class="wrong all" role="alert">{{ trouble }}</p>
    <button type="submit" class="btn sign all" :disabled="busy">
      <template v-if="busy">Asking the bank…</template>
      <template v-else>{{ button ?? 'Pay' }} AED {{ money(amount) }} <Icon name="arrow" /></template>
    </button>
  </form>

  <form v-else-if="step === 'bank'" class="pay bank" @submit.prevent="confirm">
    <h3 class="all">Your bank wants to know that it is you</h3>
    <p class="all">
      It has sent a code to your phone. As there is neither a bank nor a phone, here it is: <b class="mono">{{ hint }}</b>
    </p>
    <label class="field all">
      Code
      <input
        v-model="answer"
        class="input mono"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="6"
        required
        autofocus
      />
    </label>
    <p v-if="trouble" class="wrong all" role="alert">{{ trouble }}</p>
    <button type="submit" class="btn sign all" :disabled="busy">{{ busy ? 'Asking the bank…' : 'Yes, it is me' }}</button>
  </form>

  <div v-else class="pay bank" role="status">
    <h3 class="all">The bank does not answer</h3>
    <p class="all">
      We go on asking. Your seats are safe, and you cannot pay twice: the bank knows this payment by its number. You may close
      this page and come back later.
    </p>
  </div>
</template>

<style scoped>
.pay {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.95rem 1rem;
}
.all {
  grid-column: 1 / -1;
}
.trials {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 1rem;
  padding: 0.7rem 0.9rem;
  border-radius: 6px;
  background: var(--straw);
  font-size: 0.95rem;
}
.trials .link {
  min-height: 1.6rem;
}
.bank b {
  padding: 0.1rem 0.45rem;
  background: var(--straw);
  font-size: 1.15rem;
}
.btn {
  font-size: 1.1rem;
}
</style>
