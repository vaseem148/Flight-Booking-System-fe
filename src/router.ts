import { createRouter, createWebHistory } from 'vue-router';

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, from, saved) => saved ?? (to.path === from.path ? {} : { top: 0 }),
  routes: [
    { path: '/', component: () => import('./pages/Home.vue') },
    { path: '/flights', component: () => import('./pages/Flights.vue'), meta: { title: 'Choose a flight' } },
    { path: '/book', component: () => import('./pages/Names.vue'), meta: { title: 'Who is flying?' } },
    { path: '/book/:reference', component: () => import('./pages/Checkout.vue'), meta: { title: 'Seats and payment' } },
    { path: '/trips', component: () => import('./pages/Trips.vue'), meta: { title: 'My trips' } },
    { path: '/trip/:reference', component: () => import('./pages/TripPage.vue'), meta: { title: 'My trip' } },
    { path: '/board', component: () => import('./pages/Board.vue'), meta: { title: 'Departures and arrivals' } },
    { path: '/map', component: () => import('./pages/MapPage.vue'), meta: { title: 'In the air now' } },
    { path: '/flight/:id', component: () => import('./pages/FlightPage.vue'), meta: { title: 'Flight' } },
    { path: '/desk', component: () => import('./pages/Desk.vue'), meta: { title: 'Operations desk' } },
    { path: '/fleet', component: () => import('./pages/Fleet.vue'), meta: { title: 'The fleet' } },
    { path: '/sales', component: () => import('./pages/Sales.vue'), meta: { title: 'Sales desk' } },
    { path: '/:rest(.*)*', component: () => import('./pages/Lost.vue'), meta: { title: 'Not found' } },
  ],
});
router.afterEach((to) => {
  document.title = to.meta.title ? `${String(to.meta.title)} | Sama` : 'Sama: which side has the sunset?';
});
