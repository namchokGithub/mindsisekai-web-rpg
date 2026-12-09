import { RULES, type BagUpgradeDef } from './content';
import { applyItemDelta, countItem } from './inventory';
import { reject } from './requirements';
import type { DomainEvent, GameState, InventoryState } from './types';

/** Current bag tier index into `RULES.bagSlotTiers`, or -1 for an unknown size. */
export function getBagTier(inventory: InventoryState): number {
  return RULES.bagSlotTiers.indexOf(inventory.slots.length);
}

export interface BagUpgradeInfo {
  tier: number;
  slots: number;
  nextSlots: number | null;
  cost: BagUpgradeDef | null;
}

export function getBagUpgradeInfo(state: GameState): BagUpgradeInfo {
  const tier = getBagTier(state.inventory);
  const nextSlots = RULES.bagSlotTiers[tier + 1] ?? null;
  return {
    tier,
    slots: state.inventory.slots.length,
    nextSlots,
    cost: nextSlots === null ? null : (RULES.bagUpgrades[tier] ?? null),
  };
}

export function upgradeBag(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    reject('busy', 'cannot upgrade bag while an activity or encounter is active or paused');
  }
  const info = getBagUpgradeInfo(draft);
  if (info.tier < 0 || info.nextSlots === null || info.cost === null) {
    reject('requirement_not_met', 'bag is already at maximum size');
  }
  const { gold, items } = info.cost;
  if (draft.wallet.gold < gold) {
    reject('requirement_not_met', `insufficient gold (need ${gold}, have ${draft.wallet.gold})`);
  }
  for (const req of items) {
    if (countItem(draft.inventory, req.itemId) < req.quantity) {
      reject('missing_inputs', `need ${req.quantity} ${req.itemId} in bag to upgrade bag`);
    }
  }
  draft.wallet.gold -= gold;
  applyItemDelta(draft.inventory, items, []);
  const added = info.nextSlots - draft.inventory.slots.length;
  for (let i = 0; i < added; i += 1) draft.inventory.slots.push(null);
  return [
    {
      type: 'BAG_UPGRADED',
      newSlotCount: info.nextSlots,
      goldSpent: gold,
      timestampMs: nowMs,
    },
  ];
}
