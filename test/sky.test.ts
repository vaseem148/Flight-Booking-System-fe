import { describe, expect, it } from 'vitest';
import { angle, bands, ORDER, thread } from '../src/sky/inks';
import { between, seedOf, turning } from '../src/sky/print';

const heights = Array.from({ length: 801 }, (_, i) => -20 + i / 10);

describe('the inks of the sky', () => {
  it('never print over each other in the wrong order', () => {
    for (const sun of heights)
      for (const side of [0, 45, 90, 135, 180]) {
        const tops = bands(sun, side);
        expect(tops).toHaveLength(ORDER.length - 1);
        for (let i = 1; i < tops.length; i++) expect(tops[i]! - tops[i - 1]!, `${sun}°, ink ${i}`).toBeGreaterThan(-1e-9);
      }
  });
  it('change without a jump while the sun goes down', () => {
    for (const side of [0, 90, 180])
      for (let i = 1; i < heights.length; i++) {
        const [a, b] = [bands(heights[i - 1]!, side), bands(heights[i]!, side)];
        for (let k = 0; k < a.length; k++) expect(Math.abs(a[k]! - b[k]!), `${heights[i]}°`).toBeLessThan(0.03);
      }
  });
  it('are red only towards a low sun', () => {
    const ember = (sun: number, side: number) => bands(sun, side)[0]!;
    expect(ember(-3, 0)).toBeGreaterThan(0.06);
    expect([ember(-3, 180), ember(40, 0), ember(-19, 0)]).toEqual([0, 0, 0]);
  });
  it('know which window looks at the sun', () => {
    expect([angle(90, 'right'), angle(-90, 'left'), angle(90, 'left'), angle(180, 'right'), angle(-170, 'right')]).toEqual([
      0, 0, 180, 90, 100,
    ]);
  });
});

describe('a sky as thin as a line', () => {
  it('goes through one ink after the other when the sun sets', () => {
    const dusk = thread(Array.from({ length: 61 }, (_, i) => 300 - i * 10));
    // Rose and blue are only edges in the big picture. Here they would take more room than they have in the sky.
    const order = [...ORDER].filter((ink) => ![ORDER[4], ORDER[8]].includes(ink));
    const [ember, orange, amber, straw, ...cold] = order;
    const [mist, pale, sky, ...dark] = cold;
    expect(dusk.map((t) => t.ink)).toEqual([sky, pale, mist, straw, amber, orange, ember, ...dark]);
  });
  it('has no gaps and no overlaps', () => {
    for (const sun of [
      [300, -300],
      [-100, 20, -100],
      [0, 0],
      [-900, 900, -900, 900],
    ]) {
      const line = thread(sun);
      expect([line[0]!.from, line.at(-1)!.to]).toEqual([0, 1]);
      for (let i = 1; i < line.length; i++) {
        expect(line[i]!.from).toBe(line[i - 1]!.to);
        expect(line[i]!.ink).not.toBe(line[i - 1]!.ink);
      }
    }
    expect(thread([400, 410])).toHaveLength(1);
  });
});

describe('between two columns', () => {
  it('goes the short way around behind the tail', () => {
    expect(between([10, 20], 0.5)).toBe(15);
    expect(Math.abs(turning([170, -170], 0.5))).toBeCloseTo(180);
    expect(turning([-10, 10], 0.5)).toBeCloseTo(0);
  });
  it('gives every flight its own hills', () => {
    const all = Array.from({ length: 184 }, (_, i) => seedOf(`SX${i}-20270116`));
    expect(new Set(all).size).toBe(184);
  });
});
