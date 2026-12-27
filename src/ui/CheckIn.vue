<script setup lang="ts">
import { reactive, ref } from 'vue';
import { keyOf, post, why } from '../lib/api';
import type { BookedFlight, Booking } from '../lib/types';

const props = defineProps<{ trip: Booking; booked: BookedFlight }>();
const emit = defineEmits<{ done: [trip: Booking] }>();
const open = props.booked.passes.filter((p) => p.state === 'open').map((p) => p.person);
const papers = reactive(open.map((person) => ({ person, nation: '', passport: '', until: '' })));
const [busy, trouble] = [ref(false), ref('')];
/** Nobody should type in a real passport number here. */
function invent() {
  papers.forEach((p, i) => Object.assign(p, { nation: 'India', passport: `Z${4182736 + i * 1117}`, until: '2034-06-30' }));
}
async function send() {
  busy.value = true;
  trouble.value = '';
  try {
    const body = { flight: props.booked.flight.id, people: papers };
    emit('done', await post<Booking>(`/api/bookings/${props.trip.reference}/checkin`, body, keyOf(props.trip.reference)));
  } catch (e) {
    trouble.value = why(e);
  }
  busy.value = false;
}
</script>

<template>
  <form @submit.prevent="send">
    <p class="trial">
      No real passports, please. <button type="button" class="link" @click="invent">Fill in made-up ones</button>
    </p>
    <fieldset v-for="p in papers" :key="p.person">
      <legend>{{ trip.people[p.person]!.first }} {{ trip.people[p.person]!.last }}</legend>
      <label class="field">Country<input v-model="p.nation" class="input" required maxlength="60" autocomplete="off" /></label>
      <label class="field"
        >Passport number<input v-model="p.passport" class="input mono" required maxlength="15" autocomplete="off"
      /></label>
      <label class="field">Valid until<input v-model="p.until" class="input mono" type="date" required /></label>
    </fieldset>
    <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>
    <button type="submit" class="btn sign" :disabled="busy">Check in</button>
    <p class="quiet">Only the last three characters of the number are kept.</p>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: 1rem;
}
.trial {
  padding: 0.6rem 0.9rem;
  border-radius: 6px;
  background: var(--straw);
}
fieldset {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.7rem;
  border: 0;
}
legend {
  float: left;
  grid-column: 1 / -1;
  font-weight: 700;
}
@media (max-width: 620px) {
  fieldset {
    grid-template-columns: 1fr;
  }
}
</style>
