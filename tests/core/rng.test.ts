import { describe, expect, it } from 'vitest';
import { createRngState, nextFloat, seedFromString } from '../../src/core/rng';

describe('P1 Task 2: Random Engine (mulberry32)', () => {
  it('yields identical 1,000-draw sequence for the same seed', () => {
    const a = createRngState(123456);
    const b = createRngState(123456);
    for (let i = 0; i < 1000; i += 1) {
      const va = nextFloat(a);
      const vb = nextFloat(b);
      expect(va).toBe(vb);
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
      expect(Number.isInteger(a.state) && a.state >= 0 && a.state <= 0xffffffff).toBe(true);
    }
  });

  it('produces well-distributed 35% independent hits over 20,000 draws', () => {
    const rng = createRngState(42);
    let hits = 0;
    for (let i = 0; i < 20000; i += 1) {
      if (nextFloat(rng) < 0.35) hits += 1;
    }
    const rate = hits / 20000;
    expect(rate).toBeGreaterThanOrEqual(0.33);
    expect(rate).toBeLessThanOrEqual(0.37);
  });

  it('seedFromString is stable and distinguishes different saveIds', () => {
    const s1 = seedFromString('save-a');
    const s2 = seedFromString('save-a');
    const s3 = seedFromString('save-b');
    expect(s1).toBe(s2);
    expect(s1).not.toBe(s3);
    expect(s1 >>> 0).toBe(s1);
  });

  it('structuredClone of draft RNG does not advance the original RngState', () => {
    const original = createRngState(999);
    const initialState = original.state;
    const draft = structuredClone(original);
    nextFloat(draft);
    nextFloat(draft);
    expect(original.state).toBe(initialState);
    expect(draft.state).not.toBe(initialState);
  });
});
