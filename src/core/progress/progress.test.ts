import { describe, expect, it } from 'vitest';
import { overallProgress } from './progress';

describe('overallProgress', () => {
  it('is 0 without any attempts', () => {
    expect(overallProgress(undefined, 5)).toBe(0);
    expect(overallProgress({}, 0)).toBe(0);
  });
  it('averages over all levels, unpractised ones count as 0', () => {
    expect(overallProgress({ 1: { attempts: 2, last20: [1, 1] } }, 2)).toBe(0.5);
    expect(overallProgress({ 2: { attempts: 2, last20: [0.4, 0.8] } }, 2)).toBeCloseTo(0.3);
  });
});
