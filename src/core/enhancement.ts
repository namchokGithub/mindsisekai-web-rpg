import { RULES, type AffixId, type EquipSlot, type ItemRarity } from './content';
import { applyItemDelta, countItem } from './inventory';
import { reject } from './requirements';
import { nextFloat, type RngState } from './rng';
import type { DomainEvent, EquipmentInstance, GameState } from './types';

const AFFIX_POOL: readonly AffixId[] = ['sturdy', 'sharp', 'swift'];

export function rollEquipmentMetadata(rng: RngState): {
  rarity: ItemRarity;
  affixId: AffixId | null;
} {
  const r = nextFloat(rng);
  if (r < RULES.uncommonRarityChance) {
    const idx = Math.min(AFFIX_POOL.length - 1, Math.floor(nextFloat(rng) * AFFIX_POOL.length));
    return { rarity: 'uncommon', affixId: AFFIX_POOL[idx]! };
  }
  return { rarity: 'common', affixId: null };
}

export type EnhanceTarget =
  | { location: 'bag'; slotIndex: number }
  | { location: 'equipped'; equipSlot: EquipSlot };

function resolveTargetInstance(state: GameState, target: EnhanceTarget): EquipmentInstance | null {
  if (target.location === 'equipped') {
    return state.equipment[target.equipSlot] ?? null;
  }
  const slot = state.inventory.slots[target.slotIndex];
  return slot && slot.kind === 'equipment' ? slot : null;
}

export interface EnhancementPreview {
  eligible: boolean;
  reason: string | null;
  currentLevel: number;
  nextLevel: number;
  costItemId: 'iron_ingot';
  costQty: number;
  successChance: number;
}

export function previewEnhancement(state: GameState, target: EnhanceTarget): EnhancementPreview {
  const inst = resolveTargetInstance(state, target);
  if (!inst) {
    return {
      eligible: false,
      reason: 'invalid_slot',
      currentLevel: 0,
      nextLevel: 0,
      costItemId: 'iron_ingot',
      costQty: 1,
      successChance: 1,
    };
  }
  const currentLevel = inst.enhancementLevel ?? 0;
  if (currentLevel >= RULES.enhancementMaxLevel) {
    return {
      eligible: false,
      reason: 'max_level',
      currentLevel,
      nextLevel: currentLevel,
      costItemId: 'iron_ingot',
      costQty: 1,
      successChance: 1,
    };
  }
  if (state.activity.status !== 'idle' || state.encounter !== null) {
    return {
      eligible: false,
      reason: 'busy',
      currentLevel,
      nextLevel: currentLevel + 1,
      costItemId: 'iron_ingot',
      costQty: 1,
      successChance: 1,
    };
  }
  const hasIngot = countItem(state.inventory, 'iron_ingot') >= 1;
  return {
    eligible: hasIngot,
    reason: hasIngot ? null : 'missing_inputs',
    currentLevel,
    nextLevel: currentLevel + 1,
    costItemId: 'iron_ingot',
    costQty: 1,
    successChance: 1,
  };
}

export function enhanceItem(
  draft: GameState,
  target: EnhanceTarget,
  nowMs: number
): DomainEvent[] {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    reject('busy', 'cannot enhance equipment while an activity or encounter is active or paused');
  }
  const inst = resolveTargetInstance(draft, target);
  if (!inst) {
    reject('invalid_slot', 'target does not contain an equipment instance');
  }
  const currentLevel = inst.enhancementLevel ?? 0;
  if (currentLevel >= RULES.enhancementMaxLevel) {
    reject('requirement_not_met', `equipment is already at max enhancement (+${RULES.enhancementMaxLevel})`);
  }
  if (countItem(draft.inventory, 'iron_ingot') < 1) {
    reject('missing_inputs', 'need 1 Iron Ingot to enhance equipment');
  }

  applyItemDelta(draft.inventory, [{ itemId: 'iron_ingot', quantity: 1 }], []);
  inst.enhancementLevel = currentLevel + 1;

  return [
    {
      type: 'ITEM_ENHANCED',
      instanceId: inst.instanceId,
      newLevel: inst.enhancementLevel,
      timestampMs: nowMs,
    },
  ];
}
