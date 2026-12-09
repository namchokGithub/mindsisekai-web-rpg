import { describe, expect, it } from 'vitest';
import { sanitizeElapsedMs } from '../../src/core/clock';
import { CONTENT } from '../../src/core/content';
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
        draft.nodes.starter_ore_vein.charges = -1;
        return [];
      }
    );
    expect(result.ok).toBe(false);
    expect(initial.nodes.starter_ore_vein.charges).toBe(CONTENT.nodes.starter_ore_vein.maxCharges);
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
    state.inventory.slots[0] = { kind: 'stack', itemId: 'iron_ore', quantity: 21 };
    expect(() => assertStateInvariants(state)).toThrow(/stack/i);
  });

  it('throws on invalid encounter action or mismatched activity targetId in assertStateInvariants', () => {
    const s1 = createInitialGameState({ characterName: 'Kai', saveId: 's1', nowMs: 100 });
    s1.activity = {
      status: 'running',
      kind: 'gather',
      targetId: 'smelt_iron_ingot', // recipe id on a gather activity!
      actionId: 'a1',
      repeat: 'once',
      cycleIndex: 0,
      elapsedMs: 0,
      durationMs: 5000,
      lastStopReason: null,
    };
    expect(() => assertStateInvariants(s1)).toThrow(/targetId/i);

    const s2 = createInitialGameState({ characterName: 'Kai', saveId: 's2', nowMs: 100 });
    s2.encounter = {
      encounterId: '',
      enemyId: 'green_slime',
      status: 'running',
      enemyHp: 30,
      playerAction: null,
      enemyAction: { skillId: 'enemy_attack', remainingMs: 2200 },
      enemyCooldownMs: 0,
      guardedRemainingMs: 0,
    };
    expect(() => assertStateInvariants(s2)).toThrow(/encounterId/i);
  });
});
