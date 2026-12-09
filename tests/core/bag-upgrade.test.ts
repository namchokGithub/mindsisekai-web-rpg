import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { assertStateInvariants } from '../../src/core/invariants';
import type { GameState } from '../../src/core/types';

function fresh(): GameState {
  return createInitialGameState({
    characterName: 'Hero',
    saveId: 'bag-upgrade',
    nowMs: 1000,
    rngSeed: 7,
    originId: 'human',
  });
}

function richFor8to12(): GameState {
  const state = fresh();
  state.wallet.gold = 100;
  state.inventory.slots[0] = { kind: 'stack', itemId: 'oak_wood', quantity: 7 };
  state.inventory.slots[1] = { kind: 'stack', itemId: 'iron_ore', quantity: 3 };
  return state;
}

describe('Bag upgrade', () => {
  it('spends gold and bag materials and adds 4 empty slots, keeping existing items', () => {
    const res = dispatchGameCommand(richFor8to12(), { type: 'UPGRADE_BAG' }, 2000);

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const next = res.nextState;
    expect(next.inventory.slots).toHaveLength(12);
    expect(next.wallet.gold).toBe(100 - RULES.bagUpgrades[0]!.gold);
    expect(next.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'oak_wood', quantity: 2 });
    expect(next.inventory.slots[1]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 3 });
    expect(next.inventory.slots.slice(8)).toEqual([null, null, null, null]);
    expect(res.events.map((e) => e.type)).toContain('BAG_UPGRADED');
  });

  it('rejects without changes when gold or materials are short', () => {
    const noGold = richFor8to12();
    noGold.wallet.gold = 39;
    expect(dispatchGameCommand(noGold, { type: 'UPGRADE_BAG' }, 2000).ok).toBe(false);

    const noWood = richFor8to12();
    noWood.inventory.slots[0] = { kind: 'stack', itemId: 'oak_wood', quantity: 4 };
    expect(dispatchGameCommand(noWood, { type: 'UPGRADE_BAG' }, 2000).ok).toBe(false);
  });

  it('rejects once the bag is at the largest tier', () => {
    const state = fresh();
    state.wallet.gold = 10_000;
    state.inventory.slots = Array.from({ length: RULES.bagSlotTiers.at(-1)! }, () => null);

    expect(dispatchGameCommand(state, { type: 'UPGRADE_BAG' }, 2000).ok).toBe(false);
  });

  it('keeps the upgraded bag size (emptied) through rebirth', () => {
    const upgraded = dispatchGameCommand(richFor8to12(), { type: 'UPGRADE_BAG' }, 2000);
    expect(upgraded.ok).toBe(true);
    if (!upgraded.ok) return;
    const life1 = upgraded.nextState;
    life1.character.level = 5;

    const reborn = dispatchGameCommand(
      life1,
      { type: 'CONFIRM_REBIRTH', previewRevision: life1.revision, originId: 'human' },
      3000
    );

    expect(reborn.ok).toBe(true);
    if (!reborn.ok) return;
    expect(reborn.nextState.inventory.slots).toHaveLength(12);
    expect(reborn.nextState.inventory.slots.every((s) => s === null)).toBe(true);
  });

  it('accepts only defined bag tier sizes in saved state', () => {
    const tier = fresh();
    tier.inventory.slots = Array.from({ length: 16 }, () => null);
    expect(() => assertStateInvariants(tier)).not.toThrow();

    const bogus = fresh();
    bogus.inventory.slots = Array.from({ length: 10 }, () => null);
    expect(() => assertStateInvariants(bogus)).toThrow(/inventory/);
  });
});
