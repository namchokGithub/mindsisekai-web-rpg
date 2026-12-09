import { CONTENT, type AchievementId, type ItemId } from './content';
import { countItem } from './inventory';
import type { DomainEvent, GameState } from './types';

function recordCollection(draft: GameState, itemId: ItemId): void {
  if (!draft.records.collection.includes(itemId)) {
    draft.records.collection.push(itemId);
  }
}

function unlockAchievement(
  draft: GameState,
  achievementId: AchievementId,
  nowMs: number,
  out: DomainEvent[]
): void {
  if (
    !draft.records.achievements.includes(achievementId) &&
    !draft.records.lifetimeClaimedAchievements.includes(achievementId)
  ) {
    draft.records.achievements.push(achievementId);
    draft.records.lifetimeClaimedAchievements.push(achievementId);
    out.push({
      type: 'ACHIEVEMENT_UNLOCKED',
      achievementId,
      timestampMs: nowMs,
    });
  }
}

export function applyCommittedEventReactions(
  draft: GameState,
  events: readonly DomainEvent[],
  nowMs: number
): DomainEvent[] {
  const extra: DomainEvent[] = [];

  for (const ev of events) {
    switch (ev.type) {
      case 'ENCOUNTER_STARTED': {
        const entry =
          draft.records.bestiary[ev.enemyId] ??
          (draft.records.bestiary[ev.enemyId] = { discovered: false, defeated: 0 });
        entry.discovered = true;
        break;
      }
      case 'ENCOUNTER_ENDED': {
        if (ev.outcome === 'victory') {
          const entry =
            draft.records.bestiary[ev.enemyId] ??
            (draft.records.bestiary[ev.enemyId] = { discovered: false, defeated: 0 });
          entry.discovered = true;
          entry.defeated += 1;
          unlockAchievement(draft, 'first_victory', nowMs, extra);
          if (ev.enemyId === 'ancient_guardian') {
            draft.rebirth.bossClearedThisLife = true;
            unlockAchievement(draft, 'first_boss_clear', nowMs, extra);
          }
          if (!ev.pendingLootCreated) {
            for (const item of ev.itemsGained) {
              recordCollection(draft, item.itemId);
            }
          }
          if (ev.enemyId === 'green_slime' && draft.quests.q_first_victory.status === 'active') {
            draft.quests.q_first_victory.progress = Math.min(
              CONTENT.quests.q_first_victory.targetCount,
              draft.quests.q_first_victory.progress + 1
            );
            if (draft.quests.q_first_victory.progress >= CONTENT.quests.q_first_victory.targetCount) {
              draft.quests.q_first_victory.status = 'ready';
            }
          }
        }
        break;
      }
      case 'ACTIVITY_COMPLETED': {
        for (const item of ev.itemsGained) {
          recordCollection(draft, item.itemId);
        }
        if (ev.kind === 'gather') {
          unlockAchievement(draft, 'first_gather', nowMs, extra);
        } else if (ev.kind === 'craft') {
          unlockAchievement(draft, 'first_craft', nowMs, extra);
          if (
            ev.targetId === 'craft_iron_pickaxe' &&
            draft.quests.q_first_tools.status === 'active'
          ) {
            draft.quests.q_first_tools.progress = Math.min(
              CONTENT.quests.q_first_tools.targetCount,
              draft.quests.q_first_tools.progress + 1
            );
            if (draft.quests.q_first_tools.progress >= CONTENT.quests.q_first_tools.targetCount) {
              draft.quests.q_first_tools.status = 'ready';
            }
          }
        }
        break;
      }
      case 'PENDING_LOOT_CLAIMED': {
        for (const item of ev.itemsClaimed) {
          recordCollection(draft, item.itemId);
        }
        break;
      }
      case 'MERCHANT_TRADE': {
        if (ev.direction === 'buy') {
          recordCollection(draft, ev.itemId);
        }
        break;
      }
      case 'QUEST_CLAIMED': {
        const qDef = CONTENT.quests[ev.questId];
        if (qDef) {
          for (const item of qDef.rewardItems) {
            recordCollection(draft, item.itemId);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  // Sync bag-only turn-in quest readiness (q_first_harvest)
  const harvestQuest = draft.quests.q_first_harvest;
  if (harvestQuest && harvestQuest.status !== 'claimed') {
    const req = CONTENT.quests.q_first_harvest.turnInItem!;
    const hasBagItems = countItem(draft.inventory, req.itemId) >= req.quantity;
    harvestQuest.progress = hasBagItems ? 1 : 0;
    harvestQuest.status = hasBagItems ? 'ready' : 'active';
  }

  return extra;
}
