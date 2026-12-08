import { P0_DEFINITIONS } from './definitions';
import type { InventoryState } from './types';

export function canAddItem(inventory: InventoryState, itemId: string, quantity: number): boolean {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return false;
  }
  let remaining = quantity;
  for (const slot of inventory.slots) {
    if (slot === null) {
      remaining -= P0_DEFINITIONS.inventoryStackLimit;
    } else if (slot.itemId === itemId && slot.quantity < P0_DEFINITIONS.inventoryStackLimit) {
      remaining -= P0_DEFINITIONS.inventoryStackLimit - slot.quantity;
    }
    if (remaining <= 0) {
      return true;
    }
  }
  return false;
}

export function addItemToInventory(
  inventory: InventoryState,
  itemId: string,
  quantity: number
): void {
  if (!canAddItem(inventory, itemId, quantity)) {
    throw new Error('inventory_full: insufficient inventory capacity');
  }

  let remaining = quantity;

  // Stack onto existing partial stacks first
  for (const slot of inventory.slots) {
    if (remaining <= 0) break;
    if (slot !== null && slot.itemId === itemId && slot.quantity < P0_DEFINITIONS.inventoryStackLimit) {
      const space = P0_DEFINITIONS.inventoryStackLimit - slot.quantity;
      const toAdd = Math.min(space, remaining);
      slot.quantity += toAdd;
      remaining -= toAdd;
    }
  }

  // Fill empty slots next
  for (let i = 0; i < inventory.slots.length; i += 1) {
    if (remaining <= 0) break;
    if (inventory.slots[i] === null) {
      const toAdd = Math.min(P0_DEFINITIONS.inventoryStackLimit, remaining);
      inventory.slots[i] = { itemId, quantity: toAdd };
      remaining -= toAdd;
    }
  }
}
