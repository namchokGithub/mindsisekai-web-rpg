import { RULES } from './content';
import { applyItemDelta, canApplyItemDelta, countItem } from './inventory';
import { reject } from './requirements';
import type { DomainEvent, GameState, InventoryState } from './types';

function transferSlot(
  source: InventoryState,
  dest: InventoryState,
  slotIndex: number,
  requestedQty: number | undefined,
  unlimitedDest = false
): { itemId: GameState['inventory']['slots'][number] extends infer T ? T extends { itemId: infer I } ? I : never : never; quantity: number } {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= source.slots.length) {
    reject('invalid_slot', `invalid slotIndex ${slotIndex}`);
  }
  const item = source.slots[slotIndex];
  if (!item) {
    reject('invalid_slot', `slot ${slotIndex} is empty`);
  }

  if (item.kind === 'equipment') {
    if (requestedQty !== undefined && requestedQty !== 1) {
      reject('invalid_slot', 'equipment transfer quantity must be 1');
    }
    const emptyDest = dest.slots.findIndex((s) => s === null);
    if (emptyDest === -1) {
      if (unlimitedDest) {
        dest.slots.push(item);
      } else {
        reject('inventory_full', 'destination container has no empty slot');
      }
    } else {
      dest.slots[emptyDest] = item;
    }
    source.slots[slotIndex] = null;
    return { itemId: item.itemId, quantity: 1 };
  }

  const qty = requestedQty ?? item.quantity;
  if (!Number.isInteger(qty) || qty < 1 || qty > item.quantity) {
    reject('invalid_slot', `transfer quantity ${qty} must be between 1 and ${item.quantity}`);
  }
  if (unlimitedDest) {
    while (!canApplyItemDelta(dest, [], [{ itemId: item.itemId, quantity: qty }])) {
      dest.slots.push(null);
    }
  } else if (!canApplyItemDelta(dest, [], [{ itemId: item.itemId, quantity: qty }])) {
    reject('inventory_full', 'destination container has insufficient capacity');
  }

  applyItemDelta(dest, [], [{ itemId: item.itemId, quantity: qty }]);
  const nextQty = item.quantity - qty;
  source.slots[slotIndex] = nextQty === 0 ? null : { kind: 'stack', itemId: item.itemId, quantity: nextQty };
  return { itemId: item.itemId, quantity: qty };
}

export function depositToStorage(
  draft: GameState,
  bagSlotIndex: number,
  quantity: number | undefined,
  nowMs: number
): DomainEvent[] {
  const moved = transferSlot(draft.inventory, draft.home.storage, bagSlotIndex, quantity, true);
  return [
    {
      type: 'STORAGE_TRANSFERRED',
      direction: 'deposit',
      itemId: moved.itemId,
      quantity: moved.quantity,
      timestampMs: nowMs,
    },
  ];
}

export function withdrawFromStorage(
  draft: GameState,
  storageSlotIndex: number,
  quantity: number | undefined,
  nowMs: number
): DomainEvent[] {
  const moved = transferSlot(draft.home.storage, draft.inventory, storageSlotIndex, quantity, false);
  // Trim trailing empty slots beyond the base display size so storage stays tidy
  while (
    draft.home.storage.slots.length > RULES.homeStorageSlotCount &&
    draft.home.storage.slots[draft.home.storage.slots.length - 1] === null
  ) {
    draft.home.storage.slots.pop();
  }
  return [
    {
      type: 'STORAGE_TRANSFERRED',
      direction: 'withdraw',
      itemId: moved.itemId,
      quantity: moved.quantity,
      timestampMs: nowMs,
    },
  ];
}

export function upgradeForge(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    reject('busy', 'cannot upgrade forge while an activity or encounter is active or paused');
  }
  if (draft.home.forgeLevel >= RULES.forgeMaxLevel) {
    reject('requirement_not_met', 'forge is already at maximum level');
  }
  const cost = 2;
  if (countItem(draft.inventory, 'iron_ingot') < cost) {
    reject('missing_inputs', `need ${cost} Iron Ingot in bag to upgrade Forge`);
  }
  applyItemDelta(draft.inventory, [{ itemId: 'iron_ingot', quantity: cost }], []);
  draft.home.forgeLevel += 1;
  return [{ type: 'FORGE_UPGRADED', newLevel: draft.home.forgeLevel, timestampMs: nowMs }];
}
