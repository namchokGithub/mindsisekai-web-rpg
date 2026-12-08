import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { deliverVictoryItems, resolveRewardTable } from '../../src/core/rewards';
import { createRngState } from '../../src/core/rng';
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

describe('P1 Task 8: Reward Resolver & Pending Loot', () => {
  it('resolves slime and beetle tables deterministically and within weighted distribution bounds', () => {
    const rngA = createRngState(123);
    const rngB = createRngState(123);
    const slimeA = resolveRewardTable(CONTENT.enemies.green_slime.rewards, rngA);
    const slimeB = resolveRewardTable(CONTENT.enemies.green_slime.rewards, rngB);
    expect(slimeA).toEqual(slimeB);
    expect(slimeA.find((i) => i.itemId === 'slime_gel')?.quantity).toBe(1);

    let gelCount = 0;
    let ingotCount = 0;
    const rngDist = createRngState(777);
    for (let i = 0; i < 20000; i += 1) {
      const drops = resolveRewardTable(CONTENT.enemies.cave_beetle.rewards, rngDist);
      expect(drops.find((d) => d.itemId === 'iron_ore')?.quantity).toBe(2);
      if (drops.some((d) => d.itemId === 'slime_gel')) gelCount += 1;
      if (drops.some((d) => d.itemId === 'iron_ingot')) ingotCount += 1;
    }
    expect(gelCount + ingotCount).toBe(20000);
    expect(gelCount / 20000).toBeGreaterThanOrEqual(0.68);
    expect(gelCount / 20000).toBeLessThanOrEqual(0.72);
  });

  it('creates pending loot bundle on full bag, supports Claim Item, Claim All, and Discard', () => {
    let state = createInitialGameState({ characterName: 'Aria', saveId: 's1', nowMs: 0, rngSeed: 1 });
    state.inventory.slots = Array.from({ length: 8 }, () => ({
      kind: 'stack' as const,
      itemId: 'oak_wood' as const,
      quantity: 20,
    }));

    const delivered = deliverVictoryItems(
      state,
      [
        { itemId: 'slime_gel', quantity: 1 },
        { itemId: 'iron_ore', quantity: 2 },
      ],
      'enc-1'
    );
    expect(delivered.toBag).toBe(false);
    expect(state.pendingLoot?.entries).toEqual([
      { entryId: 'enc-1:0', itemId: 'slime_gel', quantity: 1 },
      { entryId: 'enc-1:1', itemId: 'iron_ore', quantity: 2 },
    ]);

    // Claim All fails when bag still full
    const failAll = dispatchGameCommand(state, { type: 'CLAIM_PENDING_LOOT' }, 100);
    expect(failAll.ok).toBe(false);
    if (!failAll.ok) expect(failAll.reason).toContain('inventory_full');

    // Free 1 slot -> Claim Item works for 1 entry, Claim All still fails for 2
    state = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: 0, quantity: 20 }, 100).nextState;
    state = mustDispatch(state, { type: 'CLAIM_PENDING_LOOT', entryId: 'enc-1:0' }, 200).nextState;
    expect(state.inventory.slots[0]).toEqual({ kind: 'stack', itemId: 'slime_gel', quantity: 1 });
    expect(state.pendingLoot?.entries).toHaveLength(1);

    // Discard remaining pending loot clears bundle
    state = mustDispatch(state, { type: 'DISCARD_PENDING_LOOT' }, 300).nextState;
    expect(state.pendingLoot).toBeNull();

    // Claim with no bundle is rejected
    expect(dispatchGameCommand(state, { type: 'CLAIM_PENDING_LOOT' }, 400).ok).toBe(false);

    // Positive Claim All path when bag fits all entries
    const s2 = createInitialGameState({ characterName: 'Aria', saveId: 's2', nowMs: 0, rngSeed: 1 });
    s2.pendingLoot = {
      bundleId: 'b-all',
      sourceEncounterId: 'enc-all',
      entries: [
        { entryId: 'enc-all:0', itemId: 'slime_gel', quantity: 1 },
        { entryId: 'enc-all:1', itemId: 'iron_ore', quantity: 2 },
      ],
    };
    const claimedAll = mustDispatch(s2, { type: 'CLAIM_PENDING_LOOT' }, 500);
    expect(claimedAll.nextState.pendingLoot).toBeNull();
    expect(claimedAll.nextState.inventory.slots[0]).toEqual({
      kind: 'stack',
      itemId: 'slime_gel',
      quantity: 1,
    });
    expect(claimedAll.nextState.inventory.slots[1]).toEqual({
      kind: 'stack',
      itemId: 'iron_ore',
      quantity: 2,
    });
  });
});
