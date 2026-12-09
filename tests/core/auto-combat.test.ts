import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import type { GameState } from '../../src/core/types';

function mustDispatch(
  state: GameState,
  cmd: Parameters<typeof dispatchGameCommand>[1],
  nowMs: number
) {
  const res = dispatchGameCommand(state, cmd, nowMs);
  expect(res.ok, res.ok ? '' : res.reason).toBe(true);
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe('P2 Task 3: Online Auto Combat', () => {
  it('auto combat uses D8 priority (guard if HP<40% -> slash -> basic_attack) without bypassing cooldowns', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'ac1', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'SET_AUTO_COMBAT', enabled: true, stopRules: { minHpRatio: 0.2 } },
      0
    ).nextState;
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'ac-e1' },
      0
    ).nextState;

    // First tick queues slash (since HP 100% >= 40% and slash off cooldown)
    state = mustDispatch(state, { type: 'TICK', deltaMs: 100 }, 100).nextState;
    expect(state.encounter?.playerAction?.skillId).toBe('slash');

    // Finish slash (1700ms more -> t=1800) -> slash goes on 5000ms CD, next tick queues basic_attack
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1700 }, 1800).nextState;
    expect(state.cooldowns.slash).toBe(5000);
    state = mustDispatch(state, { type: 'TICK', deltaMs: 100 }, 1900).nextState;
    expect(state.encounter?.playerAction?.skillId).toBe('basic_attack');

    // Drop HP below 40% (18/50 = 36%) and clear playerAction -> next tick chooses guard
    state.character.currentHp = 18;
    state.encounter!.playerAction = null;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 100 }, 2000).nextState;
    expect(state.encounter?.playerAction?.skillId).toBe('guard');
  });

  it('auto combat stops when HP falls below minHpRatio stop rule', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'ac2', nowMs: 0, rngSeed: 1 });
    state = mustDispatch(
      state,
      { type: 'SET_AUTO_COMBAT', enabled: true, stopRules: { minHpRatio: 0.5 } },
      0
    ).nextState;
    state.character.currentHp = 20; // 40% < 50%
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'ac-e2' },
      0
    ).nextState;

    const hpBefore = state.character.currentHp;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 10_000 }, 10_000).nextState;
    expect(state.autoCombat.enabled).toBe(false);
    expect(state.autoCombat.lastStopReason).toBe('low_hp');
    expect(state.encounter?.playerAction).toBeNull();
    // The fight is paused, not left running without player control.
    expect(state.encounter?.status).toBe('paused');
    expect(state.character.currentHp).toBe(hpBefore);
  });

  it('auto combat disables when pending loot is created on victory', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 'ac3', nowMs: 0, rngSeed: 1 });
    state.inventory.slots = Array.from({ length: 8 }, () => ({
      kind: 'stack' as const,
      itemId: 'oak_wood' as const,
      quantity: 20,
    }));
    state = mustDispatch(
      state,
      { type: 'SET_AUTO_COMBAT', enabled: true, stopRules: { stopOnPendingLoot: true } },
      0
    ).nextState;
    state = mustDispatch(
      state,
      { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'ac-e3' },
      0
    ).nextState;

    state = mustDispatch(state, { type: 'TICK', deltaMs: 10000 }, 10000).nextState;
    expect(state.encounter).toBeNull();
    expect(state.pendingLoot).not.toBeNull();
    expect(state.autoCombat.enabled).toBe(false);
    expect(state.autoCombat.lastStopReason).toBe('pending_loot_unclaimed');
  });
});
