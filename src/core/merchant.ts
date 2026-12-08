import { CONTENT, type ItemId } from './content';
import { applyItemDelta, canApplyItemDelta } from './inventory';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export function buyItem(
  draft: GameState,
  itemId: ItemId,
  quantity: number,
  nowMs: number
): DomainEvent[] {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    reject('requirement_not_met', 'buy quantity must be a positive integer');
  }
  const unitPrice = CONTENT.merchantBuyPrices[itemId];
  if (unitPrice === undefined) {
    reject('unknown_target', `item "${itemId}" is not sold by the merchant`);
  }
  const totalCost = unitPrice * quantity;
  if (draft.wallet.gold < totalCost) {
    reject('requirement_not_met', `insufficient gold (need ${totalCost}, have ${draft.wallet.gold})`);
  }
  if (!canApplyItemDelta(draft.inventory, [], [{ itemId, quantity }])) {
    reject('inventory_full', 'not enough inventory space to buy item');
  }

  draft.wallet.gold -= totalCost;
  applyItemDelta(draft.inventory, [], [{ itemId, quantity }]);

  return [
    {
      type: 'MERCHANT_TRADE',
      direction: 'buy',
      itemId,
      quantity,
      goldDelta: -totalCost,
      timestampMs: nowMs,
    },
  ];
}

export function sellItem(
  draft: GameState,
  slotIndex: number,
  quantity: number,
  nowMs: number
): DomainEvent[] {
  if (
    !Number.isInteger(slotIndex) ||
    slotIndex < 0 ||
    slotIndex >= draft.inventory.slots.length
  ) {
    reject('invalid_slot', `invalid bag slot index ${slotIndex}`);
  }
  const slot = draft.inventory.slots[slotIndex];
  if (!slot) {
    reject('invalid_slot', `bag slot ${slotIndex} is empty`);
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    reject('requirement_not_met', 'sell quantity must be a positive integer');
  }
  const unitPrice = CONTENT.merchantSellPrices[slot.itemId];
  if (unitPrice === undefined) {
    reject('unknown_target', `item "${slot.itemId}" cannot be sold`);
  }

  const soldItemId = slot.itemId;
  if (slot.kind === 'equipment') {
    if (quantity !== 1) {
      reject('requirement_not_met', 'equipment can only be sold one at a time');
    }
    draft.inventory.slots[slotIndex] = null;
  } else {
    if (quantity > slot.quantity) {
      reject('missing_inputs', `cannot sell ${quantity}, only ${slot.quantity} in slot`);
    }
    slot.quantity -= quantity;
    if (slot.quantity === 0) {
      draft.inventory.slots[slotIndex] = null;
    }
  }

  const totalGold = unitPrice * quantity;
  draft.wallet.gold += totalGold;

  return [
    {
      type: 'MERCHANT_TRADE',
      direction: 'sell',
      itemId: soldItemId,
      quantity,
      goldDelta: totalGold,
      timestampMs: nowMs,
    },
  ];
}
