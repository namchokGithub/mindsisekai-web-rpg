import { describe, expect, it } from 'vitest';
import { P0_DEFINITIONS } from '../../src/core/definitions';
import { createInitialGameState } from '../../src/core/initial-state';
import { addItemToInventory, canAddItem } from '../../src/core/inventory';
import { dispatchGameCommand } from '../../src/core/mining';
import type { GameState } from '../../src/core/types';

function mustDispatch(state: GameState, cmd: Parameters<typeof dispatchGameCommand>[1], nowMs: number) {
  const res = dispatchGameCommand(state, cmd, nowMs);
  expect(res.ok, res.ok ? '' : res.reason).toBe(true);
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe('P0-03 Playable Mining Domain', () => {
  it('stacks items up to 10 across 2 slots and rejects when full', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0 });
    expect(canAddItem(state.inventory, P0_DEFINITIONS.oreItemId, 1)).toBe(true);
    for (let i = 0; i < 20; i += 1) {
      addItemToInventory(state.inventory, P0_DEFINITIONS.oreItemId, 1);
    }
    expect(state.inventory.slots).toEqual([
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
    ]);
    expect(canAddItem(state.inventory, P0_DEFINITIONS.oreItemId, 1)).toBe(false);
  });

  it('starts mining, does not complete at 4999ms, and completes accurately at 5000ms', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 1000 });
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'act-1' }, 1000).nextState;
    expect(state.activity.status).toBe('running');
    expect(state.activity.actionId).toBe('act-1');
    expect(state.activity.elapsedMs).toBe(0);

    state = mustDispatch(state, { type: 'TICK', deltaMs: 4999 }, 5999).nextState;
    expect(state.activity.status).toBe('running');
    expect(state.activity.elapsedMs).toBe(4999);
    expect(state.inventory.slots[0]).toBeNull();
    expect(state.miningNode.charges).toBe(2);

    const completed = mustDispatch(state, { type: 'TICK', deltaMs: 1 }, 6000);
    state = completed.nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.activity.actionId).toBeNull();
    expect(state.activity.elapsedMs).toBe(0);
    expect(state.activity.lastStopReason).toBe('completed');
    expect(state.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 1 });
    expect(state.character.exp).toBe(10);
    expect(state.skills.mining.exp).toBe(5);
    expect(state.miningNode.charges).toBe(1);
    expect(state.completedActionIds).toContain('act-1');
    expect(completed.events.some((e) => e.type === 'MINING_COMPLETED')).toBe(true);
  });

  it('Review Focus #1: oversized elapsed delta (15000ms) completes Once only without auto-repeat', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 1000 });
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'act-once' }, 1000).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 15000 }, 16000).nextState;

    expect(state.activity.status).toBe('idle');
    expect(state.activity.elapsedMs).toBe(0);
    expect(state.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 1 });
    expect(state.character.exp).toBe(10);
    expect(state.skills.mining.exp).toBe(5);
    expect(state.miningNode.charges).toBe(1);
  });

  it('depletes node after 2 charges, blocks start while depleted, and respawns after 10000ms without reward', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0 });
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'a1' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 5000).nextState;
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'a2' }, 5000).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 10000).nextState;

    expect(state.miningNode.charges).toBe(0);
    expect(state.miningNode.respawnRemainingMs).toBe(10000);

    const blocked = dispatchGameCommand(state, { type: 'START_MINING', actionId: 'a3' }, 10000);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toContain('node_depleted');
    }

    state = mustDispatch(state, { type: 'TICK', deltaMs: 9999 }, 19999).nextState;
    expect(state.miningNode.charges).toBe(0);
    expect(state.miningNode.respawnRemainingMs).toBe(1);

    const respawned = mustDispatch(state, { type: 'TICK', deltaMs: 1 }, 20000);
    state = respawned.nextState;
    expect(state.miningNode.charges).toBe(2);
    expect(state.miningNode.respawnRemainingMs).toBe(0);
    expect(state.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 2 });
    expect(state.character.exp).toBe(20);
    expect(respawned.events.some((e) => e.type === 'NODE_RESPAWNED')).toBe(true);
  });

  it('Review Focus #2: full inventory at completion boundary does not consume charge or award EXP', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0 });
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'a-full' }, 0).nextState;
    // Simulate inventory becoming full before completion boundary
    state.inventory.slots = [
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
    ];

    const res = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 5000);
    state = res.nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.activity.lastStopReason).toBe('inventory_full');
    expect(state.miningNode.charges).toBe(2);
    expect(state.character.exp).toBe(0);
    expect(state.skills.mining.exp).toBe(0);
    expect(state.completedActionIds).not.toContain('a-full');
    expect(res.events.some((e) => e.type === 'MINING_STOPPED' && e.reason === 'inventory_full')).toBe(
      true
    );

    // Also blocks starting mining when inventory is already full
    const blockedStart = dispatchGameCommand(state, { type: 'START_MINING', actionId: 'a-full-2' }, 5000);
    expect(blockedStart.ok).toBe(false);
    if (!blockedStart.ok) {
      expect(blockedStart.reason).toContain('inventory_full');
    }
  });

  it('supports Pause, Resume, and Stop without losing charges or EXP', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0 });
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'a-life' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 2000 }, 2000).nextState;
    state = mustDispatch(state, { type: 'PAUSE_MINING', reason: 'user' }, 2000).nextState;
    expect(state.activity.status).toBe('paused');
    expect(state.activity.elapsedMs).toBe(2000);

    // Ticking while paused does not advance mining progress
    state = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 6000).nextState;
    expect(state.activity.status).toBe('paused');
    expect(state.activity.elapsedMs).toBe(2000);

    state = mustDispatch(state, { type: 'RESUME_MINING' }, 6000).nextState;
    expect(state.activity.status).toBe('running');
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1000 }, 7000).nextState;
    expect(state.activity.elapsedMs).toBe(3000);

    state = mustDispatch(state, { type: 'STOP_MINING' }, 7000).nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.activity.actionId).toBeNull();
    expect(state.activity.elapsedMs).toBe(0);
    expect(state.activity.lastStopReason).toBe('user_stopped');
    expect(state.miningNode.charges).toBe(2);
    expect(state.character.exp).toBe(0);
  });

  it('rejects duplicate actionId replay', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0 });
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'dup-1' }, 0).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 5000).nextState;

    const replay = dispatchGameCommand(state, { type: 'START_MINING', actionId: 'dup-1' }, 5000);
    expect(replay.ok).toBe(false);
    if (!replay.ok) {
      expect(replay.reason).toMatch(/duplicate|already completed/i);
    }
  });

  it('levels up Character (L1=50, L2=75) and Mining (L1=25) with overflow retention and cap', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's-lvl', nowMs: 0 });
    expect(state.character.level).toBe(1);
    expect(state.skills.mining.level).toBe(1);

    // 5 completed mines = 50 Char EXP (L1->L2, 0 overflow), 25 Mining EXP (L1->L2, 0 overflow)
    let now = 0;
    for (let i = 1; i <= 5; i += 1) {
      if (state.miningNode.charges === 0) {
        now += 10000;
        state = mustDispatch(state, { type: 'TICK', deltaMs: 10000 }, now).nextState;
      }
      state = mustDispatch(state, { type: 'START_MINING', actionId: `lvl-${i}` }, now).nextState;
      now += 5000;
      const res = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, now);
      state = res.nextState;
      if (i === 5) {
        expect(res.events.some((e) => e.type === 'LEVEL_UP' && e.track === 'character' && e.newLevel === 2)).toBe(true);
        expect(res.events.some((e) => e.type === 'LEVEL_UP' && e.track === 'mining' && e.newLevel === 2)).toBe(true);
      }
    }

    expect(state.character.level).toBe(2);
    expect(state.character.exp).toBe(0);
    expect(state.skills.mining.level).toBe(2);
    expect(state.skills.mining.exp).toBe(0);

    // 8 more mines = 80 Char EXP -> L2->L3 (75) with cap at L3 (exp clamped to 0), Mining stays capped at L2
    for (let i = 6; i <= 13; i += 1) {
      if (state.miningNode.charges === 0) {
        now += 10000;
        state = mustDispatch(state, { type: 'TICK', deltaMs: 10000 }, now).nextState;
      }
      state = mustDispatch(state, { type: 'START_MINING', actionId: `lvl-${i}` }, now).nextState;
      now += 5000;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, now).nextState;
    }

    expect(state.character.level).toBe(3);
    expect(state.character.exp).toBe(0);
    expect(state.skills.mining.level).toBe(2);
    expect(state.skills.mining.exp).toBe(0);
  });

  it('supports manual DISCARD_ITEM to free inventory space and validates quantity/slot', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's-disc', nowMs: 0 });
    state.inventory.slots = [
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
      { itemId: P0_DEFINITIONS.oreItemId, quantity: 10 },
    ];

    // Invalid slot or quantity rejected without mutation
    expect(dispatchGameCommand(state, { type: 'DISCARD_ITEM', slotIndex: 5, quantity: 1 }, 100).ok).toBe(false);
    expect(dispatchGameCommand(state, { type: 'DISCARD_ITEM', slotIndex: 0, quantity: 0 }, 100).ok).toBe(false);
    expect(dispatchGameCommand(state, { type: 'DISCARD_ITEM', slotIndex: 0, quantity: 11 }, 100).ok).toBe(false);

    // Partial discard
    const partial = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: 0, quantity: 4 }, 100);
    state = partial.nextState;
    expect(state.inventory.slots[0]).toEqual({ itemId: P0_DEFINITIONS.oreItemId, quantity: 6 });
    expect(partial.events.some((e) => e.type === 'ITEM_DISCARDED' && e.quantity === 4)).toBe(true);

    // Full slot discard clears slot to null and allows mining again
    state = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: 0, quantity: 6 }, 200).nextState;
    expect(state.inventory.slots[0]).toBeNull();
    expect(dispatchGameCommand(state, { type: 'START_MINING', actionId: 'after-discard' }, 200).ok).toBe(true);
  });
});
