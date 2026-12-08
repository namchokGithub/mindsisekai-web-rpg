import { CONTENT, type RecipeId } from './content';
import { rollEquipmentMetadata } from './enhancement';
import { applyItemDelta, canApplyItemDelta, countItem } from './inventory';
import { computeActionDurationMs, computeStatsForState } from './modifiers';
import { applyExpGain, CHARACTER_THRESHOLDS, PROFICIENCY_THRESHOLDS } from './progression';
import { assertCanStartRewardActivity, reject } from './requirements';
import type { DomainEvent, EquipmentInstance, GameState, RepeatMode } from './types';

function hasAllInputs(draft: GameState, recipeId: RecipeId): boolean {
  const def = CONTENT.recipes[recipeId];
  for (const input of def.inputs) {
    if (countItem(draft.inventory, input.itemId) < input.quantity) {
      return false;
    }
  }
  return true;
}

export function revalidateCraft(draft: GameState): void {
  const recipeId = draft.activity.targetId as RecipeId;
  const def = CONTENT.recipes[recipeId];
  if (!def) {
    reject('unknown_target', `unknown recipe "${String(recipeId)}"`);
  }
  if (!hasAllInputs(draft, recipeId)) {
    reject('missing_inputs', `missing required inputs for ${def.name}`);
  }
  if (!canApplyItemDelta(draft.inventory, def.inputs, [def.output])) {
    reject('inventory_full', 'insufficient inventory capacity for recipe output');
  }
}

export function startCraft(
  draft: GameState,
  recipeId: RecipeId,
  actionId: string,
  nowMs: number,
  repeat: RepeatMode = 'once'
): DomainEvent[] {
  const trimmedId = actionId.trim();
  if (trimmedId.length === 0) {
    reject('requirement_not_met', 'actionId must be a non-empty string');
  }
  const firstCycleId = repeat === 'repeat_until_stop' ? `${trimmedId}:0` : trimmedId;
  if (
    draft.completedActionIds.includes(trimmedId) ||
    draft.completedActionIds.includes(firstCycleId)
  ) {
    reject('duplicate_action', `actionId "${trimmedId}" was already completed`);
  }

  assertCanStartRewardActivity(draft);

  const def = CONTENT.recipes[recipeId];
  if (!def) {
    reject('unknown_target', `unknown recipe "${String(recipeId)}"`);
  }
  if (!hasAllInputs(draft, recipeId)) {
    reject('missing_inputs', `missing required inputs for ${def.name}`);
  }
  if (!canApplyItemDelta(draft.inventory, def.inputs, [def.output])) {
    reject('inventory_full', 'insufficient inventory capacity for recipe output');
  }

  const stats = computeStatsForState(draft);
  const durationMs = computeActionDurationMs(def.baseDurationMs, stats.productionSpeed);
  draft.activity = {
    status: 'running',
    kind: 'craft',
    targetId: recipeId,
    actionId: trimmedId,
    repeat,
    cycleIndex: 0,
    elapsedMs: 0,
    durationMs,
    lastStopReason: null,
  };

  return [
    {
      type: 'ACTIVITY_STARTED',
      kind: 'craft',
      targetId: recipeId,
      actionId: trimmedId,
      durationMs,
      timestampMs: nowMs,
    },
  ];
}

export function completeCraft(draft: GameState, nowMs: number): DomainEvent[] {
  const baseActionId = draft.activity.actionId!;
  const isRepeat = draft.activity.repeat === 'repeat_until_stop';
  const actionId = isRepeat ? `${baseActionId}:${draft.activity.cycleIndex}` : baseActionId;
  const recipeId = draft.activity.targetId as RecipeId;
  const def = CONTENT.recipes[recipeId];

  if (draft.completedActionIds.includes(actionId)) {
    reject('duplicate_action', `actionId "${actionId}" was already completed`);
  }

  if (!hasAllInputs(draft, recipeId)) {
    draft.activity = {
      status: 'idle',
      kind: null,
      targetId: null,
      actionId: null,
      repeat: 'once',
      cycleIndex: 0,
      elapsedMs: 0,
      durationMs: 0,
      lastStopReason: 'missing_inputs',
    };
    return [
      {
        type: 'ACTIVITY_STOPPED',
        actionId,
        reason: 'missing_inputs',
        timestampMs: nowMs,
      },
    ];
  }

  if (!canApplyItemDelta(draft.inventory, def.inputs, [def.output])) {
    draft.activity = {
      status: 'idle',
      kind: null,
      targetId: null,
      actionId: null,
      repeat: 'once',
      cycleIndex: 0,
      elapsedMs: 0,
      durationMs: 0,
      lastStopReason: 'inventory_full',
    };
    return [
      {
        type: 'ACTIVITY_STOPPED',
        actionId,
        reason: 'inventory_full',
        timestampMs: nowMs,
      },
    ];
  }

  const outputDef = CONTENT.items[def.output.itemId];
  if (outputDef.kind === 'equipment') {
    const instances: EquipmentInstance[] = [];
    for (let i = 0; i < def.output.quantity; i += 1) {
      const rolled = rollEquipmentMetadata(draft.rng);
      instances.push({
        kind: 'equipment',
        itemId: def.output.itemId,
        instanceId: `eq-${draft.nextInstanceSeq}`,
        rarity: rolled.rarity,
        affixId: rolled.affixId,
        enhancementLevel: 0,
      });
      draft.nextInstanceSeq += 1;
    }
    applyItemDelta(draft.inventory, def.inputs, instances);
  } else {
    applyItemDelta(draft.inventory, def.inputs, [def.output]);
  }

  const charLevelUps = applyExpGain(draft.character, def.characterExp, CHARACTER_THRESHOLDS);
  const skillLevelUps = applyExpGain(draft.skills[def.skill], def.skillExp, PROFICIENCY_THRESHOLDS);

  draft.completedActionIds.push(actionId);
  draft.activity = {
    status: 'idle',
    kind: null,
    targetId: null,
    actionId: null,
    repeat: 'once',
    cycleIndex: 0,
    elapsedMs: 0,
    durationMs: 0,
    lastStopReason: 'completed',
  };

  const events: DomainEvent[] = [
    {
      type: 'ACTIVITY_COMPLETED',
      kind: 'craft',
      targetId: recipeId,
      actionId,
      itemsGained: [{ itemId: def.output.itemId, quantity: def.output.quantity }],
      itemsConsumed: def.inputs.map((i) => ({ itemId: i.itemId, quantity: i.quantity })),
      characterExp: def.characterExp,
      skill: def.skill,
      skillExp: def.skillExp,
      timestampMs: nowMs,
    },
  ];

  for (const newLevel of charLevelUps) {
    events.push({ type: 'LEVEL_UP', track: 'character', newLevel, timestampMs: nowMs });
  }
  for (const newLevel of skillLevelUps) {
    events.push({ type: 'LEVEL_UP', track: def.skill, newLevel, timestampMs: nowMs });
  }

  return events;
}
