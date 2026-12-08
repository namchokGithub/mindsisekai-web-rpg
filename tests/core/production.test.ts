import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { applyItemDelta } from '../../src/core/inventory';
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

describe('P1 Task 6: Production (Shared Recipe Engine)', () => {
  it('smelt consumes 2 iron_ore only at completion (3,000 ms) and gives 1 iron_ingot, +8 char, +6 smithing', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 2 }]);

    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'c1' },
      0
    ).nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 2 });

    state = mustDispatch(state, { type: 'TICK', deltaMs: 2999 }, 2999).nextState;
    expect(state.activity.status).toBe('running');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 2 });

    const done = mustDispatch(state, { type: 'TICK', deltaMs: 1 }, 3000);
    state = done.nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ingot', quantity: 1 });
    expect(state.character.exp).toBe(8);
    expect(state.skills.smithing.exp).toBe(6);
    expect(done.events.some((e) => e.type === 'ACTIVITY_COMPLETED')).toBe(true);
  });

  it('stop before completion consumes nothing and gives nothing', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 2 }]);
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'c-stop' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 1500 }, 1500).nextState;
    state = mustDispatch(state, { type: 'STOP_ACTIVITY' }, 1500).nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 2 });
    expect(state.character.exp).toBe(0);
    expect(state.skills.smithing.exp).toBe(0);
  });

  it('craft_iron_sword gives +10 crafting EXP and equipment instances eq-1, eq-2', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [
      { itemId: 'iron_ingot', quantity: 4 },
      { itemId: 'oak_wood', quantity: 2 },
    ]);

    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'craft_iron_sword', actionId: 'sw-1' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 4000).nextState;
    expect(state.skills.crafting.exp).toBe(10);
    expect(
      state.inventory.slots.some(
        (s) => s?.kind === 'equipment' && s.itemId === 'iron_sword' && s.instanceId === 'eq-1'
      )
    ).toBe(true);

    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'craft_iron_sword', actionId: 'sw-2' },
      4000
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 8000).nextState;
    expect(
      state.inventory.slots.some(
        (s) => s?.kind === 'equipment' && s.itemId === 'iron_sword' && s.instanceId === 'eq-2'
      )
    ).toBe(true);
  });

  it('start rejected with missing_inputs when inputs are short', () => {
    const state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    const res = dispatchGameCommand(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'short' },
      0
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('missing_inputs');
  });

  it('Review Focus #1: completion stops with inventory_full and keeps inputs when output no longer fits', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [
      { itemId: 'iron_ingot', quantity: 4 },
      { itemId: 'oak_wood', quantity: 2 },
    ]);
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'craft_iron_pickaxe', actionId: 'full-craft' },
      0
    ).nextState;
    // Fill remaining 6 slots so after consuming 2 ingots + 1 wood, both stacks still remain (no free slot for pickaxe)
    for (let i = 2; i < 8; i += 1) {
      state.inventory.slots[i] = { kind: 'stack', itemId: 'slime_gel', quantity: 20 };
    }
    const res = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 4000);
    state = res.nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.activity.lastStopReason).toBe('inventory_full');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ingot', quantity: 4 });
    expect(state.inventory.slots[1]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 2 });
    expect(state.character.exp).toBe(0);
  });

  it('Review Focus #2: discarding an input mid-craft stops with missing_inputs at completion', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 2 }]);
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'disc-mid' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: 0, quantity: 1 }, 1000).nextState;
    const res = mustDispatch(state, { type: 'TICK', deltaMs: 3000 }, 4000);
    state = res.nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.activity.lastStopReason).toBe('missing_inputs');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 1 });
    expect(state.character.exp).toBe(0);
  });

  it('oversized TICK completes exactly one craft', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [{ itemId: 'iron_ore', quantity: 10 }]);
    state = mustDispatch(
      state,
      { type: 'START_CRAFT', recipeId: 'smelt_iron_ingot', actionId: 'once-craft' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'TICK', deltaMs: 20000 }, 20000).nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 8 });
    expect(state.inventory.slots[1]).toEqual({ kind: 'stack', itemId: 'iron_ingot', quantity: 1 });
  });
});
