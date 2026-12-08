import { CONTENT, type QuestId } from './content';
import { applyItemDelta, canApplyItemDelta, countItem } from './inventory';
import { applyExpGain, CHARACTER_THRESHOLDS } from './progression';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export function claimQuest(draft: GameState, questId: QuestId, nowMs: number): DomainEvent[] {
  const def = CONTENT.quests[questId];
  if (!def) {
    reject('unknown_target', `unknown quest "${String(questId)}"`);
  }
  const prog = draft.quests[questId];
  if (!prog) {
    reject('unknown_target', `missing progress entry for quest "${questId}"`);
  }
  if (prog.status === 'claimed') {
    reject('duplicate_action', `quest "${questId}" has already been claimed`);
  }

  if (def.turnInItem) {
    // Strictly checks bag (draft.inventory), never Home storage
    const bagCount = countItem(draft.inventory, def.turnInItem.itemId);
    if (bagCount < def.turnInItem.quantity) {
      reject(
        'missing_inputs',
        `need ${def.turnInItem.quantity} ${def.turnInItem.itemId} in bag (have ${bagCount})`
      );
    }
    if (!canApplyItemDelta(draft.inventory, [def.turnInItem], def.rewardItems)) {
      reject('inventory_full', 'not enough bag space to claim quest rewards');
    }
    applyItemDelta(draft.inventory, [def.turnInItem], def.rewardItems);
  } else {
    if (prog.status !== 'ready') {
      reject('requirement_not_met', `quest "${def.title}" is not ready to claim`);
    }
    if (def.rewardItems.length > 0) {
      if (!canApplyItemDelta(draft.inventory, [], def.rewardItems)) {
        reject('inventory_full', 'not enough bag space to claim quest rewards');
      }
      applyItemDelta(draft.inventory, [], def.rewardItems);
    }
  }

  draft.wallet.gold += def.rewardGold;
  const charLevelUps = applyExpGain(draft.character, def.rewardCharExp, CHARACTER_THRESHOLDS);
  prog.progress = def.targetCount;
  prog.status = 'claimed';

  const events: DomainEvent[] = [
    {
      type: 'QUEST_CLAIMED',
      questId,
      goldGained: def.rewardGold,
      charExpGained: def.rewardCharExp,
      timestampMs: nowMs,
    },
  ];
  for (const newLevel of charLevelUps) {
    events.push({ type: 'LEVEL_UP', track: 'character', newLevel, timestampMs: nowMs });
  }
  return events;
}
