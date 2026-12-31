import { describe, expect, it } from 'vitest';
import { clamp, clamp01, smoothstep } from '../numbers';

describe('keeping a number within limits', () => {
  it('leaves what is inside alone and stops the rest at the edge', () => {
    expect([-5, 0, 3, 10, 12].map((v) => clamp(v, 0, 10))).toEqual([0, 0, 3, 10, 10]);
    expect([-0.1, 0.4, 1.1].map(clamp01)).toEqual([0, 0.4, 1]);
  });
});

describe('easing from one value to another', () => {
  it('is nothing before, everything after, half in the middle, and never goes back', () => {
    expect([1, 2, 3, 4, 5].map((v) => smoothstep(2, 4, v))).toEqual([0, 0, 0.5, 1, 1]);
    const steps = Array.from({ length: 50 }, (_, i) => smoothstep(0, 49, i));
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });

  it('gives a number, not a hole, when both ends are the same day', () => {
    expect([1, 2, 3].map((v) => smoothstep(2, 2, v)).every(Number.isFinite)).toBe(true);
  });
});
