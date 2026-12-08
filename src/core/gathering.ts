import { CONTENT, RULES, type ItemQty, type NodeId } from './content';
import { applyItemDelta, canApplyItemDelta } from './inventory';
import { computeActionDurationMs, computeStatsForState } from './modifiers';
import { applyExpGain, CHARACTER_THRESHOLDS, PROFICIENCY_THRESHOLDS } from './progression';
import { assertCanStartRewardActivity, reject } from './requirements';
import { nextFloat } from './rng';
import type { DomainEvent, GameState, RepeatMode } from './types';

export function startGathering(
  draft: GameState,
  nodeId: NodeId,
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

  const def = CONTENT.nodes[nodeId];
  const node = draft.nodes[nodeId];
  if (!def || !node) {
    reject('unknown_target', `unknown gathering node "${String(nodeId)}"`);
  }
  if (node.charges < RULES.nodeChargeCost) {
    reject('node_depleted', `no charges remaining on ${def.name}`);
  }
  if (!canApplyItemDelta(draft.inventory, [], [def.output])) {
    reject('inventory_full', 'cannot start gathering when inventory is full');
  }

  const stats = computeStatsForState(draft);
  const speed = stats[def.speedStat];
  const durationMs = computeActionDurationMs(def.baseDurationMs, speed);

  draft.activity = {
    status: 'running',
    kind: 'gather',
    targetId: nodeId,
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
      kind: 'gather',
      targetId: nodeId,
      actionId: trimmedId,
      durationMs,
      timestampMs: nowMs,
    },
  ];
}

export function revalidateGathering(draft: GameState, nodeId: NodeId): void {
  const def = CONTENT.nodes[nodeId];
  const node = draft.nodes[nodeId];
  if (!def || !node) {
    reject('unknown_target', `unknown gathering node "${String(nodeId)}"`);
  }
  if (node.charges < RULES.nodeChargeCost) {
    reject('node_depleted', `no charges remaining on ${def.name}`);
  }
  if (!canApplyItemDelta(draft.inventory, [], [def.output])) {
    reject('inventory_full', 'inventory is full');
  }
}

export function completeGathering(draft: GameState, nowMs: number): DomainEvent[] {
  const baseActionId = draft.activity.actionId!;
  const isRepeat = draft.activity.repeat === 'repeat_until_stop';
  const actionId = isRepeat ? `${baseActionId}:${draft.activity.cycleIndex}` : baseActionId;
  const nodeId = draft.activity.targetId as NodeId;
  const def = CONTENT.nodes[nodeId];
  const node = draft.nodes[nodeId];

  if (draft.completedActionIds.includes(actionId)) {
    reject('duplicate_action', `actionId "${actionId}" was already completed`);
  }

  if (node.charges < RULES.nodeChargeCost) {
    draft.activity = {
      status: 'idle',
      kind: null,
      targetId: null,
      actionId: null,
      repeat: 'once',
      cycleIndex: 0,
      elapsedMs: 0,
      durationMs: 0,
      lastStopReason: 'node_depleted',
    };
    return [
      {
        type: 'ACTIVITY_STOPPED',
        actionId,
        reason: 'node_depleted',
        timestampMs: nowMs,
      },
    ];
  }

  let output: ItemQty = def.output;
  if (def.weightedOutputs && def.weightedOutputs.length > 0) {
    const totalWeight = def.weightedOutputs.reduce((sum, e) => sum + e.weight, 0);
    let target = nextFloat(draft.rng) * totalWeight;
    let picked = def.weightedOutputs[def.weightedOutputs.length - 1]!;
    for (const entry of def.weightedOutputs) {
      if (target < entry.weight) {
        picked = entry;
        break;
      }
      target -= entry.weight;
    }
    output = { itemId: picked.itemId, quantity: picked.quantity };
  }

  if (!canApplyItemDelta(draft.inventory, [], [output])) {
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

  applyItemDelta(draft.inventory, [], [output]);
  const charLevelUps = applyExpGain(draft.character, def.characterExp, CHARACTER_THRESHOLDS);
  const skillLevelUps = applyExpGain(draft.skills[def.skill], def.skillExp, PROFICIENCY_THRESHOLDS);

  node.charges -= RULES.nodeChargeCost;
  if (node.charges === 0) {
    node.respawnRemainingMs = def.respawnMs;
  }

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
      kind: 'gather',
      targetId: nodeId,
      actionId,
      itemsGained: [{ itemId: output.itemId, quantity: output.quantity }],
      itemsConsumed: [],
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

export function tickNodeRespawns(draft: GameState, deltaMs: number, nowMs: number): DomainEvent[] {
  const events: DomainEvent[] = [];
  for (const nodeId of Object.keys(draft.nodes) as NodeId[]) {
    const node = draft.nodes[nodeId];
    const def = CONTENT.nodes[nodeId];
    if (node.charges === 0 && node.respawnRemainingMs > 0) {
      const nextRemaining = Math.max(0, node.respawnRemainingMs - deltaMs);
      if (nextRemaining === 0) {
        node.charges = def.maxCharges;
        node.respawnRemainingMs = 0;
        events.push({
          type: 'NODE_RESPAWNED',
          nodeId,
          charges: node.charges,
          timestampMs: nowMs,
        });
      } else {
        node.respawnRemainingMs = nextRemaining;
      }
    }
  }
  return events;
}
