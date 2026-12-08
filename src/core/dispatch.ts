import { pauseActivity, resumeActivity, setActivityRepeat, stopActivity } from './activity';
import { setAutoCombat } from './auto-combat';
import { selectClass } from './character';
import { sanitizeElapsedMs } from './clock';
import {
  pauseEncounter,
  resumeEncounter,
  retreat,
  startEncounter,
  useCombatSkill,
} from './combat';
import { useConsumableItem } from './consumables';
import { enhanceItem } from './enhancement';
import { equipFromSlot, unequip } from './equipment';
import { plantSeed, startHarvest } from './farming';
import { startGathering } from './gathering';
import { depositToStorage, upgradeForge, withdrawFromStorage } from './home';
import { discardItemFromInventory } from './inventory';
import { revalidateCraft, startCraft } from './production';
import {
  enqueueActivity,
  removeQueueEntry,
  resumeQueue,
  setQueueOfflineAllowed,
  skipQueueHead,
} from './queue';
import { claimPendingLoot, discardPendingLoot } from './rewards';
import { advanceSimulation } from './simulation';
import { allocateSkillNode, respecSkillTree } from './skill-tree';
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
  return advanceSimulation(draft, deltaMs, nowMs);
}

export function dispatchGameCommand(
  state: GameState,
  command: GameCommand,
  nowMs: number
): TransactionResult {
  return executeTransaction(state, command, nowMs, (draft, cmd, safeNowMs) => {
    switch (cmd.type) {
      case 'START_GATHERING':
        return startGathering(draft, cmd.nodeId, cmd.actionId, safeNowMs, cmd.repeat ?? 'once');
      case 'START_MINING':
        return startGathering(
          draft,
          'starter_ore_vein',
          cmd.actionId,
          safeNowMs,
          cmd.repeat ?? 'once'
        );
      case 'START_CRAFT':
        return startCraft(draft, cmd.recipeId, cmd.actionId, safeNowMs, cmd.repeat ?? 'once');
      case 'SET_ACTIVITY_REPEAT':
        return setActivityRepeat(draft, cmd.repeat, safeNowMs);
      case 'SET_AUTO_COMBAT':
        return setAutoCombat(draft, cmd.enabled, cmd.stopRules, safeNowMs);
      case 'SET_OFFLINE_CONSENT':
        draft.offlineConsent = cmd.enabled;
        return [
          {
            type: 'SYSTEM_NOTE',
            message: `Offline progression consent ${cmd.enabled ? 'enabled' : 'disabled'}`,
            timestampMs: safeNowMs,
          },
        ];
      case 'ENQUEUE_ACTIVITY':
        return enqueueActivity(draft, cmd, safeNowMs);
      case 'REMOVE_QUEUE_ENTRY':
        return removeQueueEntry(draft, cmd.entryId, safeNowMs);
      case 'SKIP_QUEUE_HEAD':
        return skipQueueHead(draft, safeNowMs);
      case 'RESUME_QUEUE':
        return resumeQueue(draft, safeNowMs);
      case 'SET_QUEUE_OFFLINE_ALLOWED':
        return setQueueOfflineAllowed(draft, cmd.allowed, safeNowMs);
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
      case 'USE_ITEM':
        return useConsumableItem(draft, cmd.slotIndex, safeNowMs);
      case 'EQUIP_ITEM':
        return equipFromSlot(draft, cmd.slotIndex, safeNowMs);
      case 'UNEQUIP_ITEM':
        return unequip(draft, cmd.equipSlot, safeNowMs);
      case 'ENHANCE_ITEM':
        return enhanceItem(draft, cmd.target, safeNowMs);
      case 'SELECT_CLASS':
        return selectClass(draft, cmd.classId, safeNowMs);
      case 'ALLOCATE_SKILL_NODE':
        return allocateSkillNode(draft, cmd.nodeId, safeNowMs);
      case 'RESPEC_SKILL_TREE':
        return respecSkillTree(draft, safeNowMs);
      case 'PLANT_SEED':
        return plantSeed(draft, cmd.plotId, safeNowMs);
      case 'START_HARVEST':
        return startHarvest(draft, cmd.plotId, cmd.actionId, safeNowMs);
      case 'DEPOSIT_TO_STORAGE':
        return depositToStorage(draft, cmd.bagSlotIndex, cmd.quantity, safeNowMs);
      case 'WITHDRAW_FROM_STORAGE':
        return withdrawFromStorage(draft, cmd.storageSlotIndex, cmd.quantity, safeNowMs);
      case 'UPGRADE_FORGE':
        return upgradeForge(draft, safeNowMs);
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
