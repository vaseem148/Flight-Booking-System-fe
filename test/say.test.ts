import { describe, expect, it } from 'vitest';
import { day, duration, list, longDay, money, nextDays, plusDays, time, until } from '../src/lib/say';

const at = (iso: string) => Date.parse(iso) / 1000;

describe('numbers and times in words', () => {
  it('shows fils only when there are any', () => {
    expect([128_500, 128_550, 5, -45_000, 0].map(money)).toEqual(['1,285', '1,285.50', '0.05', '−450', '0']);
  });
  it('reads the clock of the place', () => {
    const t = at('2027-01-16T15:47:00Z');
    expect([time(t, 240), time(t, 0), time(t, 345)]).toEqual(['19:47', '15:47', '21:32']);
    expect(day(at('2026-12-31T21:00:00Z'), 240)).toBe('Fri 1 Jan');
  });
  it('does not say sixty minutes', () => {
    expect([59.6, 60, 119.9, 435, 0.2].map(duration)).toEqual(['1 h', '1 h', '2 h', '7 h 15', '0 min']);
  });
  it('counts the nights on the way', () => {
    const off = at('2027-01-10T18:30:00Z');
    expect(nextDays(off, 240, off + 8 * 3600, 540)).toBe(1);
    expect(nextDays(off, 240, off + 3600, 240)).toBe(0);
  });
  it('goes from one year into the next', () => {
    expect(plusDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(longDay('2027-01-02')).toBe('Saturday 2 January');
  });
  it('says how long it takes', () => {
    expect([20, 600, 5400, 86_400 * 5].map(until)).toEqual(['now', 'in 10 min', 'in 1 h 30', 'in 5 days']);
    expect([list([]), list(['a']), list(['a', 'b', 'c'])]).toEqual(['', 'a', 'a, b and c']);
  });
});
