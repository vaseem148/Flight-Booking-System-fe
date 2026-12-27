// What somebody is about to book: kept while they go back and forth between the pages.
import { reactive, watch } from 'vue';
import type { Age, FamilyName, Trip } from './types';

export interface Choice {
  trip: Trip;
  family: FamilyName;
}
export interface Plan {
  from: string;
  to: string;
  out: string;
  back: string;
  people: Record<Age, number>;
  chosen: Choice[];
}

const KEY = 'sama.plan';
const usual: Plan = { from: 'DXB', to: 'LHR', out: '', back: '', people: { adult: 1, child: 0, infant: 0 }, chosen: [] };
const kept = (): Plan => {
  try {
    return { ...usual, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') };
  } catch {
    return usual;
  }
};
export const plan = reactive<Plan>(kept());
watch(plan, () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(plan));
  } catch {
    // Then it is forgotten when the page is loaded again.
  }
});

export const seatsNeeded = (p: Record<Age, number>) => p.adult + p.child;
export const query = () => ({
  from: plan.from,
  to: plan.to,
  out: plan.out,
  ...(plan.back ? { back: plan.back } : {}),
  people: `${plan.people.adult}-${plan.people.child}-${plan.people.infant}`,
});
