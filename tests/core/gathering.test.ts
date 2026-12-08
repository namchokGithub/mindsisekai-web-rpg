import { describe, expect, it } from 'vitest';
import { CONTENT, RULES } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { applyItemDelta, canApplyItemDelta } from '../../src/core/inventory';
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

describe('P1 Task 4: Schema v2, Inventory v2 & Shared Gathering Engine', () => {
  it('stacks oak_wood to 20 per slot across 8 slots and rejects when full', () => {
    const state = createInitialGameState({
      characterName: 'Aria',
      saveId: 's1',
      nowMs: 0,
      rngSeed: 1,
    });
    expect(state.inventory.slots).toHaveLength(RULES.inventorySlotCount);
    expect(canApplyItemDelta(state.inventory, [], [{ itemId: 'oak_wood', quantity: 160 }])).toBe(
      true
    );
    applyItemDelta(state.inventory, [], [{ itemId: 'oak_wood', quantity: 160 }]);
    expect(state.inventory.slots.every((s) => s?.kind === 'stack' && s.quantity === 20)).toBe(true);
    expect(canApplyItemDelta(state.inventory, [], [{ itemId: 'oak_wood', quantity: 1 }])).toBe(
      false
    );
  });

  it('equipment instance occupies a full slot and never stacks', () => {
    const state = createInitialGameState({
      characterName: 'Aria',
      saveId: 's1',
      nowMs: 0,
      rngSeed: 1,
    });
    applyItemDelta(state.inventory, [], [
      { kind: 'equipment', itemId: 'iron_sword', instanceId: 'eq-1' },
      { kind: 'equipment', itemId: 'iron_sword', instanceId: 'eq-2' },
    ]);
    expect(state.inventory.slots[0]).toEqual({
      kind: 'equipment',
      itemId: 'iron_sword',
      instanceId: 'eq-1',
    });
    expect(state.inventory.slots[1]).toEqual({
      kind: 'equipment',
      itemId: 'iron_sword',
      instanceId: 'eq-2',
    });
  });

  it('woodcutting completes at 4,000 ms on the shared engine', () => {
    let state = createInitialGameState({
      characterName: 'Aria',
      saveId: 's1',
      nowMs: 1000,
      rngSeed: 1,
    });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'oak-1' },
      1000
    ).nextState;
    expect(state.activity.kind).toBe('gather');
    expect(state.activity.targetId).toBe('starter_oak_tree');
    expect(state.activity.durationMs).toBe(4000);

    state = mustDispatch(state, { type: 'TICK', deltaMs: 3999 }, 4999).nextState;
    expect(state.activity.status).toBe('running');
    expect(state.inventory.slots[0]).toBeNull();

    const completed = mustDispatch(state, { type: 'TICK', deltaMs: 1 }, 5000);
    state = completed.nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 1 });
    expect(state.character.exp).toBe(10);
    expect(state.skills.woodcutting.exp).toBe(5);
    expect(state.nodes.starter_oak_tree.charges).toBe(2);
    expect(completed.events.some((e) => e.type === 'ACTIVITY_COMPLETED')).toBe(true);
  });

  it('snapshots duration at start using equipped pickaxe (+25% speed -> 4,000 ms)', () => {
    let state = createInitialGameState({
      characterName: 'Aria',
      saveId: 's1',
      nowMs: 0,
      rngSeed: 1,
    });
    state.equipment.pickaxe = {
      kind: 'equipment',
      itemId: 'iron_pickaxe',
      instanceId: 'eq-1',
    };
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'mine-fast' },
      0
    ).nextState;
    expect(state.activity.durationMs).toBe(4000);
    state = mustDispatch(state, { type: 'TICK', deltaMs: 4000 }, 4000).nextState;
    expect(state.activity.status).toBe('idle');
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 1 });
  });

  it('rejects START_GATHERING with pending_loot_unclaimed when a bundle exists', () => {
    const state = createInitialGameState({
      characterName: 'Aria',
      saveId: 's1',
      nowMs: 0,
      rngSeed: 1,
    });
    state.pendingLoot = {
      bundleId: 'b1',
      sourceEncounterId: 'enc-1',
      entries: [{ entryId: 'enc-1:0', itemId: 'slime_gel', quantity: 1 }],
    };
    const res = dispatchGameCommand(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'a1' },
      0
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('pending_loot_unclaimed');
  });

  it('rejects START_GATHERING with busy while another activity is paused', () => {
    let state = createInitialGameState({
      characterName: 'Aria',
      saveId: 's1',
      nowMs: 0,
      rngSeed: 1,
    });
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'a1' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'PAUSE_ACTIVITY', reason: 'user' }, 1000).nextState;

    const res = dispatchGameCommand(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: 'a2' },
      1000
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('busy');
  });

  it('START_MINING alias behaves identically to START_GATHERING starter_ore_vein', () => {
    let state = createInitialGameState({
      characterName: 'Aria',
      saveId: 's1',
      nowMs: 0,
      rngSeed: 1,
    });
    state = mustDispatch(state, { type: 'START_MINING', actionId: 'm1' }, 0).nextState;
    expect(state.activity.kind).toBe('gather');
    expect(state.activity.targetId).toBe('starter_ore_vein');
    expect(state.activity.durationMs).toBe(CONTENT.nodes.starter_ore_vein.baseDurationMs);
    state = mustDispatch(state, { type: 'TICK', deltaMs: 5000 }, 5000).nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 1 });
  });
});
