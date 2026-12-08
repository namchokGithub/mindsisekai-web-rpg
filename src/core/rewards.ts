import { RULES, type ItemId, type ItemQty, type RewardTable } from './content';
import { applyItemDelta, canApplyItemDelta } from './inventory';
import { reject } from './requirements';
import { nextFloat, type RngState } from './rng';
import type { DomainEvent, GameState } from './types';

function mergeItems(raw: ItemQty[]): ItemQty[] {
  const merged: Array<{ itemId: ItemId; quantity: number }> = [];
  for (const item of raw) {
    const existing = merged.find((m) => m.itemId === item.itemId);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      merged.push({ itemId: item.itemId, quantity: item.quantity });
    }
  }
  return merged;
}

export function resolveRewardTable(table: RewardTable, rng: RngState): ItemQty[] {
  const dropped: ItemQty[] = [];

  for (const entry of table.guaranteed) {
    dropped.push({ itemId: entry.itemId, quantity: entry.quantity });
  }

  for (const entry of table.independent) {
    const u = nextFloat(rng);
    if (u < entry.chance) {
      dropped.push({ itemId: entry.itemId, quantity: entry.quantity });
    }
  }

  for (const pool of table.weighted) {
    const totalWeight = pool.entries.reduce((sum, e) => sum + e.weight, 0);
    if (totalWeight <= 0) continue;
    for (let d = 0; d < pool.draws; d += 1) {
      let target = nextFloat(rng) * totalWeight;
      let picked = pool.entries[pool.entries.length - 1]!;
      for (const entry of pool.entries) {
        if (target < entry.weight) {
          picked = entry;
          break;
        }
        target -= entry.weight;
      }
      dropped.push({ itemId: picked.itemId, quantity: picked.quantity });
    }
  }

  return mergeItems(dropped);
}

export function deliverVictoryItems(
  draft: GameState,
  items: readonly ItemQty[],
  encounterId: string
): { toBag: boolean } {
  if (items.length === 0) {
    return { toBag: true };
  }

  if (canApplyItemDelta(draft.inventory, [], items)) {
    applyItemDelta(draft.inventory, [], items);
    return { toBag: true };
  }

  const bounded = items.slice(0, RULES.pendingLootMaxEntries);
  draft.pendingLoot = {
    bundleId: `bundle-${encounterId}`,
    sourceEncounterId: encounterId,
    entries: bounded.map((item, idx) => ({
      entryId: `${encounterId}:${idx}`,
      itemId: item.itemId,
      quantity: item.quantity,
    })),
  };
  return { toBag: false };
}

export function claimPendingLoot(
  draft: GameState,
  entryId: string | undefined,
  nowMs: number
): DomainEvent[] {
  const bundle = draft.pendingLoot;
  if (!bundle || bundle.entries.length === 0) {
    reject('requirement_not_met', 'no pending loot to claim');
  }

  if (entryId === undefined) {
    const allItems: ItemQty[] = bundle.entries.map((e) => ({
      itemId: e.itemId,
      quantity: e.quantity,
    }));
    if (!canApplyItemDelta(draft.inventory, [], allItems)) {
      reject('inventory_full', 'insufficient inventory capacity to claim all pending loot');
    }
    applyItemDelta(draft.inventory, [], allItems);
    const claimedIds = bundle.entries.map((e) => e.entryId);
    draft.pendingLoot = null;
    return [
      {
        type: 'PENDING_LOOT_CLAIMED',
        entryIds: claimedIds,
        itemsClaimed: allItems,
        timestampMs: nowMs,
      },
    ];
  }

  const idx = bundle.entries.findIndex((e) => e.entryId === entryId);
  if (idx === -1) {
    reject('unknown_target', `pending loot entry "${entryId}" not found`);
  }
  const entry = bundle.entries[idx]!;
  if (!canApplyItemDelta(draft.inventory, [], [{ itemId: entry.itemId, quantity: entry.quantity }])) {
    reject('inventory_full', 'insufficient inventory capacity to claim pending loot item');
  }

  applyItemDelta(draft.inventory, [], [{ itemId: entry.itemId, quantity: entry.quantity }]);
  bundle.entries.splice(idx, 1);
  if (bundle.entries.length === 0) {
    draft.pendingLoot = null;
  }
  return [
    {
      type: 'PENDING_LOOT_CLAIMED',
      entryIds: [entryId],
      itemsClaimed: [{ itemId: entry.itemId, quantity: entry.quantity }],
      timestampMs: nowMs,
    },
  ];
}

export function discardPendingLoot(draft: GameState, nowMs: number): DomainEvent[] {
  const bundle = draft.pendingLoot;
  if (!bundle || bundle.entries.length === 0) {
    reject('requirement_not_met', 'no pending loot to discard');
  }
  const discardedIds = bundle.entries.map((e) => e.entryId);
  draft.pendingLoot = null;
  return [{ type: 'PENDING_LOOT_DISCARDED', entryIds: discardedIds, timestampMs: nowMs }];
}
