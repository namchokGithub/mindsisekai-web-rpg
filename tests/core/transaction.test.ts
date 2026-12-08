import { describe, expect, it } from 'vitest';
import { sanitizeElapsedMs } from '../../src/core/clock';
import { assertStateInvariants } from '../../src/core/invariants';
import { createInitialGameState } from '../../src/core/initial-state';
import { executeTransaction } from '../../src/core/transaction';

describe('P0-02 Core Execution', () => {
  it('clamps invalid or negative elapsed deltas to 0', () => {
    expect(sanitizeElapsedMs(-50)).toBe(0);
    expect(sanitizeElapsedMs(Number.NaN)).toBe(0);
    expect(sanitizeElapsedMs(Number.POSITIVE_INFINITY)).toBe(0);
    expect(sanitizeElapsedMs(125.9)).toBe(125);
  });

  it('rejects invariant violations without mutating original state', () => {
    const initial = createInitialGameState({ characterName: 'Kai', saveId: 's1', nowMs: 100 });
    const result = executeTransaction(
      initial,
      { type: 'TICK', deltaMs: 100 },
      200,
      (draft) => {
        draft.miningNode.charges = -1;
        return [];
      }
    );
    expect(result.ok).toBe(false);
    expect(initial.miningNode.charges).toBe(2);
    expect(initial.revision).toBe(0);
  });

  it('increments revision and returns staged state and events on valid transaction', () => {
    const initial = createInitialGameState({ characterName: 'Kai', saveId: 's1', nowMs: 100 });
    const result = executeTransaction(
      initial,
      { type: 'TICK', deltaMs: 500 },
      600,
      (draft) => {
        draft.lastUpdatedAtMs = 600;
        return [{ type: 'SYSTEM_NOTE', message: 'tick', timestampMs: 600 }];
      }
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.nextState.revision).toBe(1);
      expect(initial.revision).toBe(0);
      expect(result.events).toHaveLength(1);
    }
  });

  it('throws on invalid inventory stack count in assertStateInvariants', () => {
    const state = createInitialGameState({ characterName: 'Kai', saveId: 's1', nowMs: 100 });
    state.inventory.slots[0] = { itemId: 'iron_ore', quantity: 11 };
    expect(() => assertStateInvariants(state)).toThrow(/stack/i);
  });
});
