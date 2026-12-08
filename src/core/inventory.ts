import { CONTENT, RULES, type ItemId, type ItemQty } from './content';
import type { EquipmentInstance, InventoryState } from './types';

export function countItem(inventory: InventoryState, itemId: ItemId): number {
  let total = 0;
  for (const slot of inventory.slots) {
    if (!slot || slot.itemId !== itemId) continue;
    total += slot.kind === 'stack' ? slot.quantity : 1;
  }
  return total;
}

function isEquipmentInstance(entry: ItemQty | EquipmentInstance): entry is EquipmentInstance {
  return 'kind' in entry && entry.kind === 'equipment';
}

export function applyItemDelta(
  inventory: InventoryState,
  remove: readonly ItemQty[],
  add: readonly (ItemQty | EquipmentInstance)[]
): void {
  // 1. Validate & remove inputs
  for (const req of remove) {
    if (!Number.isInteger(req.quantity) || req.quantity <= 0) {
      throw new Error(`missing_inputs: invalid remove quantity ${req.quantity}`);
    }
    if (countItem(inventory, req.itemId) < req.quantity) {
      throw new Error(`missing_inputs: insufficient ${req.itemId}`);
    }
  }

  for (const req of remove) {
    let remaining = req.quantity;
    for (let i = inventory.slots.length - 1; i >= 0 && remaining > 0; i -= 1) {
      const slot = inventory.slots[i];
      if (!slot || slot.itemId !== req.itemId) continue;
      if (slot.kind === 'stack') {
        const take = Math.min(slot.quantity, remaining);
        slot.quantity -= take;
        remaining -= take;
        if (slot.quantity === 0) {
          inventory.slots[i] = null;
        }
      } else {
        inventory.slots[i] = null;
        remaining -= 1;
      }
    }
  }

  // 2. Add outputs
  for (const entry of add) {
    if (isEquipmentInstance(entry)) {
      const emptyIdx = inventory.slots.findIndex((s) => s === null);
      if (emptyIdx === -1) {
        throw new Error('inventory_full: no empty slot for equipment instance');
      }
      inventory.slots[emptyIdx] = {
        kind: 'equipment',
        itemId: entry.itemId,
        instanceId: entry.instanceId,
        rarity: entry.rarity,
        affixId: entry.affixId,
        enhancementLevel: entry.enhancementLevel,
      };
      continue;
    }

    const def = CONTENT.items[entry.itemId];
    if (!def) {
      throw new Error(`unknown_target: unknown item "${entry.itemId}"`);
    }
    if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) {
      throw new Error(`invalid_quantity: quantity must be positive integer`);
    }
    if (def.kind === 'equipment') {
      // Capacity simulation placeholder for equipment output
      for (let q = 0; q < entry.quantity; q += 1) {
        const emptyIdx = inventory.slots.findIndex((s) => s === null);
        if (emptyIdx === -1) {
          throw new Error('inventory_full: no empty slot for equipment');
        }
        inventory.slots[emptyIdx] = {
          kind: 'equipment',
          itemId: entry.itemId,
          instanceId: `sim-${emptyIdx}-${q}`,
        };
      }
      continue;
    }

    let remaining = entry.quantity;
    for (const slot of inventory.slots) {
      if (remaining <= 0) break;
      if (
        slot !== null &&
        slot.kind === 'stack' &&
        slot.itemId === entry.itemId &&
        slot.quantity < RULES.materialStackLimit
      ) {
        const space = RULES.materialStackLimit - slot.quantity;
        const toAdd = Math.min(space, remaining);
        slot.quantity += toAdd;
        remaining -= toAdd;
      }
    }
    for (let i = 0; i < inventory.slots.length && remaining > 0; i += 1) {
      if (inventory.slots[i] === null) {
        const toAdd = Math.min(RULES.materialStackLimit, remaining);
        inventory.slots[i] = { kind: 'stack', itemId: entry.itemId, quantity: toAdd };
        remaining -= toAdd;
      }
    }
    if (remaining > 0) {
      throw new Error('inventory_full: insufficient inventory capacity');
    }
  }
}

export function canApplyItemDelta(
  inventory: InventoryState,
  remove: readonly ItemQty[],
  add: readonly (ItemQty | EquipmentInstance)[]
): boolean {
  const clone = structuredClone(inventory);
  try {
    applyItemDelta(clone, remove, add);
    return true;
  } catch {
    return false;
  }
}

export function discardItemFromInventory(
  inventory: InventoryState,
  slotIndex: number,
  quantity: number
): { itemId: ItemId; quantity: number } {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= inventory.slots.length) {
    throw new Error(`invalid_slot: invalid inventory slotIndex ${slotIndex}`);
  }
  const slot = inventory.slots[slotIndex];
  if (!slot) {
    throw new Error(`invalid_slot: inventory slot ${slotIndex} is empty`);
  }
  if (slot.kind === 'equipment') {
    if (quantity !== 1) {
      throw new Error('invalid_slot: equipment discard quantity must be 1');
    }
    inventory.slots[slotIndex] = null;
    return { itemId: slot.itemId, quantity: 1 };
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > slot.quantity) {
    throw new Error(
      `invalid_slot: discard quantity ${quantity} must be between 1 and ${slot.quantity}`
    );
  }
  const nextQuantity = slot.quantity - quantity;
  inventory.slots[slotIndex] =
    nextQuantity === 0 ? null : { kind: 'stack', itemId: slot.itemId, quantity: nextQuantity };
  return { itemId: slot.itemId, quantity };
}
