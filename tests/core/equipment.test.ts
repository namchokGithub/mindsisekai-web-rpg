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

describe('P1 Task 7: Equipment (Equip / Unequip / Swap)', () => {
  it('equip pickaxe frees its bag slot and next mining lasts 4,000 ms', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [
      { kind: 'equipment', itemId: 'iron_pickaxe', instanceId: 'eq-1' },
    ]);

    state = mustDispatch(state, { type: 'EQUIP_ITEM', slotIndex: 0 }, 100).nextState;
    expect(state.inventory.slots[0]).toBeNull();
    expect(state.equipment.pickaxe).toEqual({
      kind: 'equipment',
      itemId: 'iron_pickaxe',
      instanceId: 'eq-1',
    });

    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'm-fast' },
      100
    ).nextState;
    expect(state.activity.durationMs).toBe(4000);
  });

  it('swap axe keeps bag slot count unchanged', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [
      { kind: 'equipment', itemId: 'iron_axe', instanceId: 'eq-1' },
      { kind: 'equipment', itemId: 'iron_axe', instanceId: 'eq-2' },
    ]);
    state = mustDispatch(state, { type: 'EQUIP_ITEM', slotIndex: 0 }, 100).nextState;
    state = mustDispatch(state, { type: 'EQUIP_ITEM', slotIndex: 1 }, 200).nextState;
    expect(state.equipment.axe?.instanceId).toBe('eq-2');
    expect(state.inventory.slots[1]).toEqual({
      kind: 'equipment',
      itemId: 'iron_axe',
      instanceId: 'eq-1',
    });
  });

  it('unequip with full bag rejected inventory_full and state unchanged', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    state.equipment.weapon = { kind: 'equipment', itemId: 'iron_sword', instanceId: 'eq-1' };
    state.inventory.slots = Array.from({ length: 8 }, () => ({
      kind: 'stack' as const,
      itemId: 'iron_ore' as const,
      quantity: 20,
    }));

    const res = dispatchGameCommand(state, { type: 'UNEQUIP_ITEM', equipSlot: 'weapon' }, 100);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('inventory_full');
    expect(state.equipment.weapon?.instanceId).toBe('eq-1');
  });

  it('equip rejected busy while gathering paused or encounter exists, and rejects material slot', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    applyItemDelta(state.inventory, [], [
      { kind: 'equipment', itemId: 'iron_pickaxe', instanceId: 'eq-1' },
      { itemId: 'iron_ore', quantity: 1 },
    ]);

    const matRes = dispatchGameCommand(state, { type: 'EQUIP_ITEM', slotIndex: 1 }, 0);
    expect(matRes.ok).toBe(false);
    if (!matRes.ok) expect(matRes.reason).toContain('invalid_slot');

    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g1' },
      0
    ).nextState;
    state = mustDispatch(state, { type: 'PAUSE_ACTIVITY' }, 1000).nextState;

    const busyRes = dispatchGameCommand(state, { type: 'EQUIP_ITEM', slotIndex: 0 }, 1000);
    expect(busyRes.ok).toBe(false);
    if (!busyRes.ok) expect(busyRes.reason).toContain('busy');
  });

  it('currentHp never increases on equip/unequip', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    state.character.currentHp = 25;
    applyItemDelta(state.inventory, [], [
      { kind: 'equipment', itemId: 'iron_sword', instanceId: 'eq-1' },
    ]);
    state = mustDispatch(state, { type: 'EQUIP_ITEM', slotIndex: 0 }, 100).nextState;
    expect(state.character.currentHp).toBe(25);
    state = mustDispatch(state, { type: 'UNEQUIP_ITEM', equipSlot: 'weapon' }, 200).nextState;
    expect(state.character.currentHp).toBe(25);
  });
});
