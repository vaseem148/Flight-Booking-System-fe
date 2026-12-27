<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { keep, post, why } from '../lib/api';
import { plan } from '../lib/plan';
import { duration, longDay, money, time } from '../lib/say';
import type { Age } from '../lib/types';
import { AGES, better, route } from '../lib/words';
import { family } from '../lib/world';
import SkyPrint from '../sky/SkyPrint.vue';
import Icon from '../ui/Icon.vue';

const router = useRouter();
const ready = computed(() => plan.chosen.length === (plan.back ? 2 : 1));
const kinds: Age[] = (['adult', 'child', 'infant'] as const).flatMap((a) => Array.from({ length: plan.people[a] }, () => a));
const people = reactive(kinds.map((age) => ({ age, first: '', last: '' })));
const contact = reactive({ email: '', phone: '' });
const trouble = ref('');
const busy = ref(false);

const share = (fare: number, age: Age) =>
  age === 'adult'
    ? fare
    : age === 'child'
      ? Math.floor((fare * 3) / 4 / 500 + 0.5) * 500
      : Math.floor(fare / 10 / 500 + 0.5) * 500;
const cost = (n: number) => {
  const c = plan.chosen[n]!;
  const fare = c.trip.families.find((f) => f.family === c.family)?.price ?? 0;
  return kinds.reduce((sum, age) => sum + share(fare, age) + (age === 'infant' ? 0 : c.trip.charges), 0);
};
const total = computed(() => plan.chosen.reduce((sum, _, n) => sum + cost(n), 0));
/** Families mostly share a name. It is there before one comes to the field, or it would be typed a second time. */
watch(
  () => people[0]?.last,
  (now = '', before) => {
    for (const p of people.slice(1)) if (!p.last || p.last === before) p.last = now;
  },
);

async function book() {
  busy.value = true;
  trouble.value = '';
  try {
    const b = await post<{ reference: string; key: string }>('/api/bookings', {
      journeys: plan.chosen.map((c) => ({ offer: c.trip.offer, family: c.family })),
      people,
      contact,
    });
    keep(b.reference, b.key);
    await router.push(`/book/${b.reference}`);
  } catch (e) {
    trouble.value = why(e);
  }
  busy.value = false;
}
</script>

<template>
  <section class="wrap page">
    <template v-if="!ready">
      <h1>No flight chosen yet</h1>
      <p><RouterLink class="btn sign" to="/">Find a flight</RouterLink></p>
    </template>
    <template v-else>
      <h1>Who is flying?</h1>
      <div class="columns">
        <form @submit.prevent="book">
          <p class="lead">Names as they stand in the passport, in Latin letters.</p>
          <fieldset v-for="(p, i) in people" :key="i">
            <legend>
              {{ p.age === 'adult' ? `Adult ${i + 1}` : AGES[p.age][0][0]!.toUpperCase() + AGES[p.age][0].slice(1) }}
            </legend>
            <label class="field">
              First name
              <input v-model="p.first" class="input" required maxlength="40" autocomplete="off" />
            </label>
            <label class="field">
              Last name
              <input v-model="p.last" class="input" required maxlength="40" autocomplete="off" />
            </label>
          </fieldset>
          <fieldset>
            <legend>Where the ticket goes</legend>
            <label class="field">
              Email
              <input v-model="contact.email" class="input" type="email" required maxlength="120" autocomplete="email" />
            </label>
            <label class="field">
              Mobile, if you like
              <input v-model="contact.phone" class="input" type="tel" maxlength="24" autocomplete="tel" />
            </label>
          </fieldset>
          <p v-if="trouble" class="wrong" role="alert">{{ trouble }}</p>
          <button type="submit" class="btn sign" :disabled="busy">Keep these seats and go on <Icon name="arrow" /></button>
          <p class="quiet">Nothing is paid yet. The seats are kept for 20 minutes.</p>
        </form>

        <aside aria-label="Your flights">
          <div v-for="(c, n) in plan.chosen" :key="n" class="one">
            <div class="strips">
              <SkyPrint
                v-for="f in c.trip.flights"
                :key="f.flight.id"
                :strip="f.strip"
                :looking="better(f)"
                :name="f.flight.id"
                :moon="f.moon"
                :span="[f.flight.off, f.flight.on]"
              />
            </div>
            <h2>{{ route(c.trip.flights[0]!.flight.from, c.trip.flights.at(-1)!.flight.to) }}</h2>
            <p>
              {{ longDay(c.trip.flights[0]!.flight.date) }},
              {{ time(c.trip.flights[0]!.flight.off, c.trip.flights[0]!.flight.off_zone) }}
            </p>
            <p class="quiet">{{ duration(c.trip.minutes) }}, {{ family(c.family).name }}</p>
            <p class="cost">
              <small>AED</small> <b>{{ money(cost(n)) }}</b>
            </p>
          </div>
          <p v-if="plan.chosen.length > 1" class="total">
            Together <span><small>AED</small> {{ money(total) }}</span>
          </p>
        </aside>
      </div>
    </template>
  </section>
</template>

<style scoped>
.page {
  display: grid;
  gap: 1.4rem;
  padding-top: 2.6rem;
}
h1 {
  font-size: clamp(2.2rem, 5vw, 3.8rem);
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 22rem;
  gap: 3rem;
  align-items: start;
}
form {
  display: grid;
  gap: 1.2rem;
}
.lead {
  font-size: 1.1rem;
}
fieldset {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9rem 1rem;
  padding: 1.2rem;
  border: 0;
  border-radius: 8px;
  background: var(--paper);
}
legend {
  float: left;
  width: 100%;
  grid-column: 1 / -1;
  font-size: 1.25rem;
  font-weight: 730;
  font-stretch: 110%;
}
form .btn {
  justify-self: start;
  font-size: 1.1rem;
}
aside {
  display: grid;
  gap: 1rem;
}
.one {
  padding-bottom: 1rem;
  background: var(--paper);
  border-radius: 8px;
  overflow: hidden;
}
.strips {
  display: flex;
  gap: 3px;
  height: 7rem;
}
.one > :not(.strips) {
  margin-inline: 1.1rem;
}
.one h2 {
  margin-top: 0.9rem;
  font-size: 1.35rem;
}
.cost {
  margin-top: 0.5rem;
  font-size: 1.25rem;
}
.cost small,
.total small {
  font-size: 0.8rem;
}
.total {
  display: flex;
  justify-content: space-between;
  padding-top: 0.7rem;
  border-top: 2px solid var(--night);
  font-size: 1.3rem;
  font-weight: 700;
}
@media (max-width: 940px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
  aside {
    grid-row: 1;
  }
}
@media (max-width: 560px) {
  fieldset {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
