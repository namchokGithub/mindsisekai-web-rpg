import { describe, expect, it } from 'vitest';
import { P0_DEFINITIONS } from '../../src/core/definitions';
import { createInitialGameState } from '../../src/core/initial-state';

describe('P0-01 Foundation', () => {
  it('exposes immutable P0 prototype fixture constants', () => {
    expect(P0_DEFINITIONS.miningDurationMs).toBe(5000);
    expect(P0_DEFINITIONS.miningYieldQty).toBe(1);
    expect(P0_DEFINITIONS.characterExpPerCycle).toBe(10);
    expect(P0_DEFINITIONS.miningExpPerCycle).toBe(5);
    expect(P0_DEFINITIONS.nodeMaxCharges).toBe(2);
    expect(P0_DEFINITIONS.nodeChargeCost).toBe(1);
    expect(P0_DEFINITIONS.nodeRespawnMs).toBe(10000);
    expect(P0_DEFINITIONS.inventorySlotCount).toBe(2);
    expect(P0_DEFINITIONS.inventoryStackLimit).toBe(10);
    expect(Object.isFrozen(P0_DEFINITIONS)).toBe(true);
  });

  it('creates canonical initial state with trimmed name, fixed origin, empty inventory, and full node', () => {
    const state = createInitialGameState({
      characterName: '  Aria  ',
      saveId: 'save-001',
      nowMs: 1000,
    });
    expect(state.saveId).toBe('save-001');
    expect(state.revision).toBe(0);
    expect(state.character.name).toBe('Aria');
    expect(state.character.originId).toBe(P0_DEFINITIONS.originId);
    expect(state.character.exp).toBe(0);
    expect(state.skills.mining.exp).toBe(0);
    expect(state.inventory.slots).toEqual([null, null]);
    expect(state.miningNode.charges).toBe(2);
    expect(state.miningNode.respawnRemainingMs).toBe(0);
    expect(state.activity.status).toBe('idle');
    expect(state.activity.elapsedMs).toBe(0);
    expect(state.completedActionIds).toEqual([]);
  });

  it('rejects empty character name', () => {
    expect(() =>
      createInitialGameState({ characterName: '   ', saveId: 'save-001', nowMs: 1000 })
    ).toThrow(/characterName/i);
  });
});
