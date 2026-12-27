<script setup lang="ts">
import { onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { bookings, keep, post, why } from '../lib/api';
import { ahead } from '../lib/clock';
import { day, list, time } from '../lib/say';
import type { Mine, Strip } from '../lib/types';
import { phase } from '../lib/words';
import { city } from '../lib/world';
import SkyPrint from '../sky/SkyPrint.vue';
import Icon from '../ui/Icon.vue';

const router = useRouter();
const mine = shallowRef<Mine[] | null>(null);
const old = ref(false);
const [reference, surname, trouble] = [ref(''), ref(''), ref('')];
async function load() {
  try {
    const all = await bookings();
    for (const m of all.it) keep(m.reference, m.key);
    mine.value = all.it;
    old.value = all.old;
  } catch (e) {
    trouble.value = why(e);
    mine.value ??= [];
  }
}
onMounted(load);
watch(ahead, load);
async function find() {
  trouble.value = '';
  try {
    const b = await post<{ reference: string; key: string }>('/api/bookings/find', {
      reference: reference.value,
      surname: surname.value,
    });
    keep(b.reference, b.key);
    await router.push(`/trip/${b.reference}`);
  } catch (e) {
    trouble.value = why(e);
  }
}
/** The side is not known here, so the brighter one is shown. */
const looking = (s: Strip) => (s.side.filter((x) => x > 0).length > s.side.length / 2 ? 'right' : 'left');
</script>

<template>
  <section class="wrap page">
    <h1>My trips</h1>
    <p v-if="old" class="old">No network. This is what we knew when you looked last time.</p>
    <ul v-if="mine?.length" class="all">
      <li v-for="m in mine" :key="m.reference">
        <RouterLink :to="`/trip/${m.reference}`" :class="{ gone: m.state === 'cancelled' }">
          <span class="strips">
            <SkyPrint
              v-for="f in m.flights"
              :key="f.flight.id"
              :strip="f.strip"
              :looking="looking(f.strip)"
              :name="f.flight.id"
            />
          </span>
          <span class="text">
            <strong>{{ city(m.from) }} to {{ city(m.to) }}</strong>
            <span
              >{{ day(m.flights[0]!.status.off, m.flights[0]!.flight.off_zone) }},
              {{ time(m.flights[0]!.status.off, m.flights[0]!.flight.off_zone) }}</span
            >
            <span>{{ list(m.people) }}</span>
            <span class="state">{{ m.state === 'cancelled' ? 'Cancelled' : phase(m.flights[0]!.status).en }}</span>
            <span class="code">{{ m.reference }}</span>
          </span>
        </RouterLink>
      </li>
    </ul>
    <p v-else-if="mine" class="lead">
      Nothing booked in this browser yet. <RouterLink to="/">Where would you like to go?</RouterLink>
    </p>

    <form @submit.prevent="find">
      <h2>Booked somewhere else?</h2>
      <label class="field"
        >Reference<input v-model="reference" class="input code" required maxlength="6" autocomplete="off" placeholder="K7QX2M"
      /></label>
      <label class="field"
        >Last name of the first traveller<input v-model="surname" class="input" required maxlength="40" autocomplete="off"
      /></label>
      <button type="submit" class="btn">Open it <Icon name="arrow" /></button>
      <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>
    </form>
  </section>
</template>

<style scoped>
.page {
  display: grid;
  gap: 1.8rem;
  padding-top: 2.8rem;
}
.lead {
  font-size: 1.15rem;
}
.old {
  padding: 0.9rem 1.1rem;
  border-radius: 8px;
  background: var(--straw);
  font-size: 1.1rem;
}
.all {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 26rem), 1fr));
  gap: 1.2rem;
}
a {
  text-decoration: none;
}
.all a {
  display: block;
  border-radius: 10px;
  background: var(--paper);
  overflow: hidden;
}
.all a:hover strong {
  text-decoration: underline;
}
.gone .strips {
  filter: grayscale(1);
}
.strips {
  display: flex;
  gap: 2px;
  height: 9rem;
}
.text {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.1rem 1rem;
  padding: 1rem 1.2rem 1.1rem;
}
strong {
  grid-column: 1 / -1;
  font-size: 1.5rem;
  font-weight: 760;
  font-stretch: 112%;
  letter-spacing: -0.015em;
}
.state {
  grid-column: 2;
  grid-row: 2;
  font-weight: 650;
}
.text .code {
  grid-column: 2;
  grid-row: 3;
  text-align: end;
}
form {
  display: grid;
  grid-template-columns: 11rem 17rem auto;
  align-items: end;
  justify-content: start;
  gap: 0.8rem;
  padding: 1.4rem;
  border-radius: 10px;
  background: var(--paper);
}
form h2,
form .wrong {
  grid-column: 1 / -1;
  font-size: 1.3rem;
}
form .wrong {
  font-size: 1rem;
}
.input.code {
  text-transform: uppercase;
}
.lead a {
  text-decoration: underline;
}
@media (max-width: 700px) {
  form {
    grid-template-columns: 1fr;
    justify-content: stretch;
  }
}
</style>
