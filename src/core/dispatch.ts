import { pauseActivity, resumeActivity, stopActivity, tickActivity } from './activity';
import { sanitizeElapsedMs } from './clock';
import {
  pauseEncounter,
  resumeEncounter,
  retreat,
  startEncounter,
  tickCombat,
  useCombatSkill,
} from './combat';
import { equipFromSlot, unequip } from './equipment';
import { startGathering, tickNodeRespawns } from './gathering';
import { discardItemFromInventory } from './inventory';
import { completeCraft, revalidateCraft, startCraft } from './production';
import { claimPendingLoot, discardPendingLoot } from './rewards';
import { executeTransaction } from './transaction';
import type { DomainEvent, GameCommand, GameState, TransactionResult } from './types';

function handleDiscardItem(
  draft: GameState,
  slotIndex: number,
  quantity: number,
  nowMs: number
): DomainEvent[] {
  const discarded = discardItemFromInventory(draft.inventory, slotIndex, quantity);
  return [
    {
      type: 'ITEM_DISCARDED',
      slotIndex,
      itemId: discarded.itemId,
      quantity: discarded.quantity,
      timestampMs: nowMs,
    },
  ];
}

function handleTick(draft: GameState, rawDeltaMs: number, nowMs: number): DomainEvent[] {
  const deltaMs = sanitizeElapsedMs(rawDeltaMs);
  if (deltaMs === 0) {
    return [];
  }

  const events: DomainEvent[] = [];
  events.push(...tickNodeRespawns(draft, deltaMs, nowMs));
  events.push(...tickCombat(draft, deltaMs, nowMs));
  events.push(...tickActivity(draft, deltaMs, nowMs, completeCraft));
  return events;
}

export function dispatchGameCommand(
  state: GameState,
  command: GameCommand,
  nowMs: number
): TransactionResult {
  return executeTransaction(state, command, nowMs, (draft, cmd, safeNowMs) => {
    switch (cmd.type) {
      case 'START_GATHERING':
        return startGathering(draft, cmd.nodeId, cmd.actionId, safeNowMs);
      case 'START_MINING':
        return startGathering(draft, 'starter_ore_vein', cmd.actionId, safeNowMs);
      case 'START_CRAFT':
        return startCraft(draft, cmd.recipeId, cmd.actionId, safeNowMs);
      case 'PAUSE_ACTIVITY':
      case 'PAUSE_MINING':
        return pauseActivity(draft, cmd.reason ?? 'user', safeNowMs);
      case 'RESUME_ACTIVITY':
      case 'RESUME_MINING':
        return resumeActivity(draft, safeNowMs, revalidateCraft);
      case 'STOP_ACTIVITY':
      case 'STOP_MINING':
        return stopActivity(draft, safeNowMs);
      case 'DISCARD_ITEM':
        return handleDiscardItem(draft, cmd.slotIndex, cmd.quantity, safeNowMs);
      case 'EQUIP_ITEM':
        return equipFromSlot(draft, cmd.slotIndex, safeNowMs);
      case 'UNEQUIP_ITEM':
        return unequip(draft, cmd.equipSlot, safeNowMs);
      case 'CLAIM_PENDING_LOOT':
        return claimPendingLoot(draft, cmd.entryId, safeNowMs);
      case 'DISCARD_PENDING_LOOT':
        return discardPendingLoot(draft, safeNowMs);
      case 'TICK':
        return handleTick(draft, cmd.deltaMs, safeNowMs);
      case 'START_ENCOUNTER':
        return startEncounter(draft, cmd.enemyId, cmd.encounterId, safeNowMs);
      case 'USE_COMBAT_SKILL':
        return useCombatSkill(draft, cmd.skillId, safeNowMs);
      case 'PAUSE_ENCOUNTER':
        return pauseEncounter(draft, cmd.reason ?? 'user', safeNowMs);
      case 'RESUME_ENCOUNTER':
        return resumeEncounter(draft, safeNowMs);
      case 'RETREAT':
        return retreat(draft, safeNowMs);
    }
  });
}
