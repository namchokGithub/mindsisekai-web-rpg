import { CONTENT } from './content';
import { computeStatsForState } from './modifiers';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export function useConsumableItem(
  draft: GameState,
  slotIndex: number,
  nowMs: number
): DomainEvent[] {
  if (draft.encounter !== null) {
    reject('busy', 'consumables can only be used out of combat in P3');
  }
  if (
    !Number.isInteger(slotIndex) ||
    slotIndex < 0 ||
    slotIndex >= draft.inventory.slots.length
  ) {
    reject('invalid_slot', `invalid inventory slotIndex ${slotIndex}`);
  }
  const slot = draft.inventory.slots[slotIndex];
  if (!slot || slot.kind !== 'stack') {
    reject('invalid_slot', `slot ${slotIndex} does not contain a consumable item`);
  }
  const def = CONTENT.items[slot.itemId];
  if (!def || def.kind !== 'consumable' || !def.healAmount) {
    reject('invalid_slot', `item "${slot.itemId}" is not usable`);
  }
  if (draft.character.currentHp <= 0) {
    reject('requirement_not_met', 'cannot revive with normal healing');
  }

  const stats = computeStatsForState(draft);
  const missing = stats.maxHp - draft.character.currentHp;
  if (missing <= 0) {
    reject('requirement_not_met', 'HP is already full');
  }

  const actualHeal = Math.min(def.healAmount, missing);
  draft.character.currentHp += actualHeal;

  const nextQty = slot.quantity - 1;
  draft.inventory.slots[slotIndex] =
    nextQty === 0 ? null : { kind: 'stack', itemId: slot.itemId, quantity: nextQty };

  return [
    {
      type: 'ITEM_USED',
      itemId: slot.itemId,
      healedAmount: actualHeal,
      currentHp: draft.character.currentHp,
      timestampMs: nowMs,
    },
  ];
}
