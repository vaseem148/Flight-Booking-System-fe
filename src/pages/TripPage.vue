<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { booking, listen, newId, order, price, why } from '../lib/api';
import SeatPicker from '../cabin/SeatPicker.vue';
import { ahead, backToNow, goTo, now } from '../lib/clock';
import { count, day, duration, money, time, until } from '../lib/say';
import type { BookedFlight, Booking, Journey, Meal, Order } from '../lib/types';
import { advice, better, MEALS, moment, phase, sky } from '../lib/words';
import { city, plane } from '../lib/world';
import SkyLine from '../sky/SkyLine.vue';
import Poster from '../sky/Poster.vue';
import TwoWindows from '../sky/TwoWindows.vue';
import Bill from '../ui/Bill.vue';
import ChangeFlight from '../ui/ChangeFlight.vue';
import CheckIn from '../ui/CheckIn.vue';
import Icon from '../ui/Icon.vue';
import PassCard from '../ui/PassCard.vue';
import PayForm from '../ui/PayForm.vue';
import Sheet from '../ui/Sheet.vue';
import Stepper from '../ui/Stepper.vue';

const [route, router] = [useRoute(), useRouter()];
const reference = String(route.params.reference);
const trip = shallowRef<Booking | null>(null);
const old = ref(false);
const trouble = ref('');

async function load() {
  try {
    const got = await booking(reference);
    if (got.it.state === 'held') return void router.replace(`/book/${reference}`);
    trip.value = got.it;
    old.value = got.old;
    trouble.value = '';
    follow();
  } catch (e) {
    trouble.value = why(e);
  }
}
let [timer, quiet] = [0, () => {}];
onMounted(() => {
  void load();
  timer = window.setInterval(() => !document.hidden && void load(), 20_000);
  quiet = listen(() => void load());
});
onBeforeUnmount(() => (clearInterval(timer), quiet()));
watch(ahead, load);

const all = computed(
  () => trip.value?.journeys.flatMap((journey, index) => journey.flights.map((booked) => ({ journey, index, booked }))) ?? [],
);
/** The flight that matters at this hour: the first one that is not over. */
const next = computed(() => all.value.find((f) => f.booked.status.on > now.value - 3 * 3600) ?? all.value.at(-1));
const f = computed(() => next.value!.booked);
const at = ref(0);
watch(
  [next, now],
  () => {
    if (!next.value) return;
    at.value = moment(f.value.status, f.value.view, now.value);
  },
  { immediate: true },
);

const headline = computed(() => {
  const { status: s, flight } = f.value;
  const to = city(flight.to);
  if (trip.value!.state === 'cancelled') return 'This trip is cancelled';
  switch (s.state) {
    case 'cancelled':
      return `${flight.code} is cancelled`;
    case 'scheduled': {
      const date = (t: number) => Math.floor((t + flight.off_zone * 60) / 86_400);
      const days = date(s.off) - date(now.value);
      return days > 1 ? `${days} days to ${to}` : `Tomorrow to ${to}`;
    }
    case 'checkin':
      return f.value.passes.some((p) => p.state === 'open') ? `Check in for ${to}` : `${to} ${until(s.off - now.value)}`;
    case 'gate':
      return `Go to gate ${s.gate}`;
    case 'boarding':
      return `Boarding at gate ${s.gate}`;
    case 'last':
      return `Last call at gate ${s.gate}`;
    case 'closed':
    case 'taxiing':
      return 'Take-off in a moment';
    case 'air':
      return `${duration(Math.max(1, Math.round((s.on - 480 - now.value) / 60)))} to ${to}`;
    default:
      return `Welcome to ${to}`;
  }
});
const under = computed(() => {
  const { status: s, flight, view } = f.value;
  if (trip.value!.state === 'cancelled') return 'What you get back is on its way to your card.';
  if (s.state === 'cancelled') return 'Choose another flight for nothing, or take all your money back.';
  if (s.state === 'air') return `${s.feet.toLocaleString('en')} feet, ${s.speed} km/h. ${sky({ flight, ...view })}.`;
  if (s.state === 'landed' || s.state === 'arrived')
    return s.belt ? `Bags come on belt ${s.belt}.` : `It is ${time(now.value, flight.on_zone)} here.`;
  if (s.delay > 10) return `${s.delay} minutes late. ${s.why} It leaves at ${time(s.off, flight.off_zone)}.`;
  return `${sky({ flight, ...view })}. ${advice(view) ? `${advice(view)}.` : ''}`;
});

/** Hours worth seeing, for people who do not want to wait. */
const jumps = computed(() => {
  if (!next.value || trip.value?.state !== 'ticketed') return [];
  const { flight, status: s, view } = f.value;
  const m = view.moments[0];
  return (
    [
      ['Check-in opens', flight.off - 23.9 * 3600],
      ['Boarding', s.boarding + 120],
      ['Take-off', s.off + 16 * 60],
      ...(m ? [[m.what === 'sunset' ? 'Sunset' : 'Sunrise', m.at]] : []),
      ['Landing', s.on + 60],
    ] as [string, number][]
  )
    .filter(([, t]) => t > Date.now() / 1000)
    .sort((a, b) => a[1] - b[1]);
});
/** A delay is not known before the day. When the jump brings one to light, the boarding is later too, and so it goes on. */
let goal = '';
const hour = (name: string) => jumps.value.find(([n]) => n === name)?.[1] ?? 0;
function jump(name: string) {
  goal = name;
  goTo(hour(name));
}
function follow() {
  if (goal && hour(goal) > now.value + 30) goTo(hour(goal));
  else goal = '';
}

// ---- things to do ------------------------------------------------------------------------------------------------------
type Open =
  | { name: 'checkin'; booked: BookedFlight }
  | { name: 'seats'; index: number; booked: BookedFlight }
  | { name: 'bags' | 'meals' | 'change'; index: number }
  | { name: 'cancel'; back: number; fee: number }
  | { name: 'pay'; order: Order; amount: number }
  | { name: 'passes' | 'poster'; booked: BookedFlight };
const open = shallowRef<Open | null>(null);
const more = ref<number[]>([]);
const food = ref<Meal[]>([]);
const oops = ref('');

function bags(index: number) {
  more.value = [...trip.value!.journeys[index]!.bags];
  open.value = { name: 'bags', index };
}
function meals(index: number) {
  food.value = [...trip.value!.journeys[index]!.meals];
  open.value = { name: 'meals', index };
}
/** The kitchen begins twelve hours before take-off. */
const kitchen = (j: Journey) => j.flights[0]!.flight.off - 12 * 3600 > now.value;
const special = (j: Journey) =>
  trip.value!.people.flatMap((p, i) => (j.meals[i] === 'usual' ? [] : [`${MEALS[j.meals[i]!]} for ${p.first}`])).join(', ');
async function wish(what: Order) {
  oops.value = '';
  try {
    const p = await price(reference, what);
    if (p.state === 'price' && p.amount > 0) open.value = { name: 'pay', order: what, amount: p.amount };
    else {
      await order(reference, what, newId());
      done();
    }
  } catch (e) {
    oops.value = why(e);
  }
}
async function cancel() {
  oops.value = '';
  try {
    const p = await price(reference, { do: 'cancel' });
    if (p.state === 'price') open.value = { name: 'cancel', back: -p.amount, fee: p.fee };
  } catch (e) {
    oops.value = why(e);
  }
}
function done() {
  open.value = null;
  void load();
}
function checked(t: Booking) {
  trip.value = t;
  const booked = t.journeys.flatMap((j) => j.flights).find((b) => b.passes.some((p) => p.pass));
  open.value = booked ? { name: 'passes', booked } : null;
}
const passes = (b: BookedFlight) => b.passes.filter((p) => p.pass);
const seatsOf = (b: BookedFlight) => b.places.map((p) => p.seat).join(', ');
/** The windows on the side where they sit. */
const ownSide = computed(() => {
  const seat = plane(f.value.flight.craft).seats.find((s) => s.name === f.value.places[0]?.seat);
  return seat?.side === 'left' || seat?.side === 'right' ? seat.side : null;
});
const overWing = computed(() => !!plane(f.value.flight.craft).seats.find((s) => s.name === f.value.places[0]?.seat)?.wing);
const calm = computed(() => trip.value?.state === 'ticketed' && !old.value);
const print = () => window.print();
</script>

<template>
  <div>
    <template v-if="trip && next">
      <section class="hero dark">
        <div class="wrap words">
          <p class="where">
            <span class="code">{{ f.flight.from }}</span> {{ city(f.flight.from) }} to {{ city(f.flight.to) }}
            <span class="code">{{ f.flight.to }}</span>
          </p>
          <h1>{{ headline }}</h1>
          <p class="under">{{ under }}</p>
        </div>
        <div class="sky">
          <SkyLine
            v-model="at"
            :flight="{ ...f.flight, off: f.status.off, on: f.status.on }"
            :view="f.view"
            :looking="better(f.view)"
          />
        </div>
      </section>

      <div v-if="jumps.length && !old" class="jumps dark">
        <p class="wrap">
          <span>Do not wait for the day. Go to</span>
          <button v-for="[name] in jumps" :key="name" type="button" @click="jump(name)">{{ name }}</button>
          <button v-if="ahead > 60" type="button" class="now" @click="backToNow()"><Icon name="undo" :size="18" /> Now</button>
        </p>
      </div>

      <div class="wrap columns">
        <div class="main">
          <p v-if="route.query.new" class="fresh">
            <Icon name="check" />
            <span
              >It is booked. The reference is <b class="code">{{ trip.reference }}</b>.</span
            >
          </p>
          <p v-if="old" class="fresh">No network. This is what we knew when you looked last time.</p>
          <p v-if="oops" class="wrong" role="alert">{{ oops }}</p>

          <section v-for="(j, n) in trip.journeys" :key="n" class="journey">
            <header>
              <h2>{{ city(j.from) }} to {{ city(j.to) }}</h2>
              <p>{{ j.family.name }}</p>
            </header>
            <article v-for="b in j.flights" :key="b.flight.id" :class="{ off: b.status.state === 'cancelled' }">
              <div class="times">
                <p class="big mono">{{ time(b.status.off, b.flight.off_zone) }}</p>
                <p>
                  <b>{{ city(b.flight.from) }}</b><br />{{ day(b.status.off, b.flight.off_zone) }}
                </p>
                <Icon name="arrow" :size="26" />
                <p class="big mono">{{ time(b.status.on, b.flight.on_zone) }}</p>
                <p>
                  <b>{{ city(b.flight.to) }}</b><br />{{ day(b.status.on, b.flight.on_zone) }}
                </p>
              </div>
              <dl>
                <div>
                  <dt>Flight</dt>
                  <dd>
                    <RouterLink :to="`/flight/${b.flight.id}`">{{ b.flight.code }}</RouterLink>
                  </dd>
                </div>
                <div>
                  <dt>{{ b.places.length === 1 ? 'Seat' : 'Seats' }}</dt>
                  <dd class="mono">{{ seatsOf(b) || '–' }}</dd>
                </div>
                <div>
                  <dt>Gate</dt>
                  <dd>{{ b.status.gate ?? 'later' }}</dd>
                </div>
                <div>
                  <dt>Aircraft</dt>
                  <dd>{{ plane(b.flight.craft).name }}</dd>
                </div>
                <div>
                  <dt>Now</dt>
                  <dd>{{ phase(b.status).en }}</dd>
                </div>
              </dl>
              <p v-if="calm" class="todo">
                <button
                  v-if="passes(b).length"
                  type="button"
                  class="btn small sign"
                  @click="open = { name: 'passes', booked: b }"
                >
                  {{ passes(b).length > 1 ? 'Boarding passes' : 'Boarding pass' }}
                </button>
                <button
                  v-if="b.status.state === 'checkin' && b.passes.some((p) => p.state === 'open')"
                  type="button"
                  class="btn small sign"
                  @click="open = { name: 'checkin', booked: b }"
                >
                  Check in
                </button>
                <button
                  v-if="['scheduled', 'checkin'].includes(b.status.state)"
                  type="button"
                  class="btn small line"
                  @click="open = { name: 'seats', index: n, booked: b }"
                >
                  Other seats
                </button>
              </p>
            </article>
            <p v-if="special(j)" class="food">{{ special(j) }}</p>
            <footer v-if="calm && (!j.started || j.ours)">
              <button v-if="!j.started" type="button" class="link" @click="bags(n)">More bags</button>
              <button v-if="kitchen(j)" type="button" class="link" @click="meals(n)">Meals</button>
              <button type="button" class="link" @click="open = { name: 'change', index: n }">
                {{ j.ours ? 'Another flight, for nothing' : 'Fly another day' }}
              </button>
            </footer>
          </section>

          <section v-if="trip.state === 'ticketed' && now < f.status.on" class="look">
            <header>
              <h2>{{ ownSide ? `You sit on the ${ownSide}` : 'You sit in the middle' }}</h2>
              <button type="button" class="btn small line" @click="open = { name: 'poster', booked: f }">
                Hang it on the wall
              </button>
            </header>
            <TwoWindows
              :key="f.flight.id + ahead"
              :flight="{ ...f.flight, off: f.status.off, on: f.status.on }"
              :view="f.view"
              :only="ownSide"
              :wing="overWing"
              :start="f.status.state === 'air' ? at : undefined"
            />
          </section>

          <p v-if="calm && trip.journeys.some((j) => !j.started || j.ours)">
            <button type="button" class="link" @click="cancel">Cancel the whole trip</button>
          </p>
        </div>

        <aside>
          <section aria-label="Messages">
            <h2>What has happened</h2>
            <ol>
              <li v-for="(m, i) in trip.messages" :key="i" :class="m.kind">
                <time class="mono">{{ day(m.at, 240) }}, {{ time(m.at, 240) }}</time>
                <b>{{ m.title }}</b>
                <p>{{ m.text }}</p>
              </li>
            </ol>
          </section>
          <section aria-label="Payment">
            <Bill :trip="trip" />
            <p v-for="p in trip.payments.filter((p) => p.state === 'approved')" :key="p.id" class="quiet paid">
              AED {{ money(p.amount) }}, {{ p.card }}<template v-if="p.back">, {{ money(p.back) }} given back</template>
            </p>
          </section>
        </aside>
      </div>
    </template>

    <section v-else-if="trouble" class="wrap none">
      <h1>We cannot open this trip</h1>
      <p>{{ trouble }}</p>
      <p><RouterLink class="btn sign" to="/trips">Find it with the reference</RouterLink></p>
    </section>
    <div v-else class="waiting" />

    <Sheet v-if="open?.name === 'checkin'" :title="`Check in to ${open.booked.flight.code}`" wide @close="open = null">
      <CheckIn :trip="trip!" :booked="open.booked" @done="checked" />
    </Sheet>
    <Sheet
      v-if="open?.name === 'passes'"
      :title="count(passes(open.booked).length, 'boarding pass', 'boarding passes')"
      wide
      @close="open = null"
    >
      <div class="passes">
        <PassCard v-for="p in passes(open.booked)" :key="p.person" :trip="trip!" :booked="open.booked" :pass="p" />
      </div>
      <p>
        <button type="button" class="btn small line" @click="print"><Icon name="print" /> Print</button>
      </p>
    </Sheet>
    <Sheet v-if="open?.name === 'seats'" :title="`Seats on ${open.booked.flight.code}`" wide @close="open = null">
      <SeatPicker
        :trip="trip!"
        :journey="trip!.journeys[open.index]!"
        :booked="open.booked"
        @changed="load"
        @pay="(o, amount) => (open = { name: 'pay', order: o, amount })"
      />
    </Sheet>
    <Sheet v-if="open?.name === 'bags'" title="More bags" @close="open = null">
      <ul class="bags">
        <li v-for="(p, i) in trip!.people" :key="i">
          <span>{{ p.first }} {{ p.last }}</span>
          <Stepper v-model="more[i]!" :min="trip!.journeys[open.index]!.bags[i]" :max="3" what="bag" />
        </li>
      </ul>
      <p>Each up to 23 kg, AED {{ money(trip!.journeys[open.index]!.bag) }}.</p>
      <p v-if="oops" class="wrong">{{ oops }}</p>
      <button type="button" class="btn sign" @click="wish({ do: 'bags', journey: open.index, bags: more })">
        Take them along
      </button>
    </Sheet>
    <Sheet v-if="open?.name === 'meals'" title="What would you like to eat?" @close="open = null">
      <ul class="bags">
        <li v-for="(p, i) in trip!.people.filter((p) => p.age !== 'infant')" :key="i">
          <label :for="`meal-${i}`">{{ p.first }} {{ p.last }}</label>
          <select :id="`meal-${i}`" v-model="food[trip!.people.indexOf(p)]" class="input">
            <option v-for="(name, id) in MEALS" :key="id" :value="id">{{ name }}</option>
          </select>
        </li>
      </ul>
      <p>None of them costs anything. You can change your mind until twelve hours before the flight.</p>
      <p v-if="oops" class="wrong">{{ oops }}</p>
      <button type="button" class="btn sign" @click="wish({ do: 'meals', journey: open.index, meals: food })">
        Tell the kitchen
      </button>
    </Sheet>
    <Sheet v-if="open?.name === 'change'" title="Which flight instead?" wide @close="open = null">
      <ChangeFlight :trip="trip!" :journey="trip!.journeys[open.index]!" :index="open.index" @done="done" />
    </Sheet>
    <Sheet v-if="open?.name === 'pay'" title="Payment" @close="open = null">
      <PayForm :reference="reference" :order="open.order" :amount="open.amount" @done="done" />
    </Sheet>
    <Sheet v-if="open?.name === 'poster'" title="Your sky, for the wall" wide @close="open = null">
      <Poster :trip="trip!" :booked="open.booked" />
    </Sheet>
    <Sheet v-if="open?.name === 'cancel'" title="Cancel the trip?" @close="open = null">
      <p class="back">
        You get back <b class="mono">AED {{ money(open.back) }}</b>
      </p>
      <p>
        {{
          open.fee
            ? `AED ${money(open.fee)} stay with us, as the fare says.`
            : open.back === trip!.paid
              ? 'That is all of it.'
              : 'That is what the airports would have taken. The fare itself cannot be given back.'
        }}
      </p>
      <p v-if="oops" class="wrong">{{ oops }}</p>
      <button type="button" class="btn" @click="wish({ do: 'cancel' })">Cancel it</button>
    </Sheet>
  </div>
</template>

<style scoped>
.hero {
  position: relative;
  background: var(--night);
  color: #fff;
}
.words {
  padding: 2.6rem 0 1.6rem;
}
.where {
  font-weight: 600;
}
.where .code {
  color: var(--amber);
}
h1 {
  margin: 0.5rem 0 0.7rem;
}
.under {
  max-width: 46rem;
  font-size: 1.15rem;
}
.sky {
  height: clamp(11rem, 24vw, 19rem);
}
.jumps {
  background: var(--indigo);
  color: #fff;
}
.jumps p {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  padding: 0.7rem 0;
}
.jumps span {
  margin-inline-end: 0.6rem;
}
.jumps button {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.75rem;
  padding: 0 0.95rem;
  border-radius: 5px;
  background: #ffffff24;
  font-weight: 600;
}
.jumps button:hover,
.jumps .now {
  background: var(--amber);
  color: var(--night);
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 21rem;
  gap: 2.6rem;
  align-items: start;
  padding-top: 2rem;
}
.main {
  display: grid;
  gap: 1.3rem;
}
.fresh {
  display: flex;
  align-items: start;
  gap: 0.5rem;
  padding: 0.9rem 1.1rem;
  border-radius: 8px;
  background: var(--straw);
  font-size: 1.1rem;
}
.journey {
  border-radius: 10px;
  background: var(--paper);
  overflow: hidden;
}
.journey header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
  padding: 1.2rem 1.3rem 0.4rem;
}
.journey h2 {
  font-size: 1.6rem;
}
article {
  padding: 0.9rem 1.3rem 1.2rem;
}
article + article {
  border-top: 1px solid var(--line);
}
article.off .big {
  text-decoration: line-through;
}
.times {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.9rem;
  line-height: 1.25;
}
.big {
  font-size: 2.3rem;
  font-weight: 750;
  letter-spacing: -0.02em;
}
.times svg {
  margin-inline: 0.4rem;
}
dl {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.9rem;
  margin-top: 0.9rem;
}
dt {
  font-size: 0.86rem;
  color: var(--quiet);
}
dd {
  font-weight: 650;
}
.todo {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
}
.food {
  padding: 0 1.3rem 0.9rem;
}
.journey footer {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 1.6rem;
  padding: 0.8rem 1.3rem;
  background: #f6f9fb;
}
.look {
  display: grid;
  gap: 1.4rem;
  padding: 1.3rem;
  border-radius: 10px;
  background: var(--paper);
}
.look header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem;
}
.look h2 {
  font-size: 1.6rem;
}
.link {
  min-height: 1.8rem;
}
aside {
  display: grid;
  gap: 1.6rem;
}
aside h2 {
  font-size: 1.35rem;
}
aside ol {
  display: grid;
  gap: 1rem;
  margin-top: 0.9rem;
  max-height: 34rem;
  overflow-y: auto;
}
aside li {
  padding-inline-start: 0.9rem;
  border-inline-start: 4px solid var(--pale);
  line-height: 1.4;
}
aside li:is(.late, .broken) {
  border-color: var(--ember);
}
aside li:is(.gate, .boarding, .checkin, .aircraft) {
  border-color: var(--amber);
}
aside li time {
  display: block;
  font-size: 0.86rem;
  color: var(--quiet);
}
aside section:last-child {
  padding: 1.1rem;
  border-radius: 8px;
  background: var(--paper);
}
.paid {
  margin-top: 0.6rem;
  font-size: 0.92rem;
}
.passes {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 1.2rem;
  padding: 1rem;
  margin-inline: -1rem;
  border-radius: 8px;
  background: var(--mist);
}
.bags li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.2rem 1rem;
  padding: 0.4rem 0;
}
.bags label {
  flex: 1 1 9rem;
}
.bags .input {
  flex: 1 1 13rem;
}
.back {
  font-size: 1.2rem;
}
.back b {
  display: block;
  font-size: 2.3rem;
  font-weight: 760;
}
.none {
  display: grid;
  gap: 1.2rem;
  padding: 5rem 0;
}
.waiting {
  height: 30rem;
  background: var(--night);
}
@media (max-width: 960px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 520px) {
  .times > svg {
    display: none;
  }
  .times {
    display: grid;
    grid-template-columns: auto 1fr;
  }
}
</style>
<style>
/* On paper there are only the passes. */
</style>
