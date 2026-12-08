import { CONTENT, type EquipSlot, type ItemId } from './content';
import { computeCharacterStats, type CharacterStats } from './modifiers';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export function equippedItemIds(state: GameState): ItemId[] {
  const ids: ItemId[] = [];
  if (state.equipment.weapon) ids.push(state.equipment.weapon.itemId);
  if (state.equipment.pickaxe) ids.push(state.equipment.pickaxe.itemId);
  if (state.equipment.axe) ids.push(state.equipment.axe.itemId);
  return ids;
}

export function currentStats(state: GameState): CharacterStats {
  return computeCharacterStats(state.character.level, equippedItemIds(state));
}

function assertCanChangeEquipment(draft: GameState): void {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    reject('busy', 'cannot change equipment while an activity or encounter is active or paused');
  }
}

export function equipFromSlot(draft: GameState, slotIndex: number, nowMs: number): DomainEvent[] {
  assertCanChangeEquipment(draft);

  if (
    !Number.isInteger(slotIndex) ||
    slotIndex < 0 ||
    slotIndex >= draft.inventory.slots.length
  ) {
    reject('invalid_slot', `invalid inventory slotIndex ${slotIndex}`);
  }

  const slotItem = draft.inventory.slots[slotIndex];
  if (!slotItem || slotItem.kind !== 'equipment') {
    reject('invalid_slot', `inventory slot ${slotIndex} does not contain equipment`);
  }

  const def = CONTENT.items[slotItem.itemId];
  if (!def || def.kind !== 'equipment' || !def.equipSlot) {
    reject('invalid_slot', `item "${slotItem.itemId}" is not equippable`);
  }

  const equipSlot = def.equipSlot;
  const previouslyEquipped = draft.equipment[equipSlot];

  // Atomic equip / swap
  draft.equipment[equipSlot] = slotItem;
  draft.inventory.slots[slotIndex] = previouslyEquipped;

  // Clamp currentHp to maxHp without ever healing
  const stats = currentStats(draft);
  draft.character.currentHp = Math.min(draft.character.currentHp, stats.maxHp);

  const events: DomainEvent[] = [];
  if (previouslyEquipped) {
    events.push({
      type: 'ITEM_UNEQUIPPED',
      equipSlot,
      instanceId: previouslyEquipped.instanceId,
      timestampMs: nowMs,
    });
  }
  events.push({
    type: 'ITEM_EQUIPPED',
    equipSlot,
    instanceId: slotItem.instanceId,
    timestampMs: nowMs,
  });
  return events;
}

export function unequip(draft: GameState, equipSlot: EquipSlot, nowMs: number): DomainEvent[] {
  assertCanChangeEquipment(draft);

  const equipped = draft.equipment[equipSlot];
  if (!equipped) {
    reject('invalid_slot', `equipment slot "${equipSlot}" is empty`);
  }

  const emptyIndex = draft.inventory.slots.findIndex((s) => s === null);
  if (emptyIndex === -1) {
    reject('inventory_full', 'no free inventory slot to unequip item');
  }

  draft.inventory.slots[emptyIndex] = equipped;
  draft.equipment[equipSlot] = null;

  const stats = currentStats(draft);
  draft.character.currentHp = Math.min(draft.character.currentHp, stats.maxHp);

  return [
    {
      type: 'ITEM_UNEQUIPPED',
      equipSlot,
      instanceId: equipped.instanceId,
      timestampMs: nowMs,
    },
  ];
}
