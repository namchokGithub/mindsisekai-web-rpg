import { CONTENT, RULES, type NodeId, type RecipeId } from './content';
import { currentStats } from './equipment';
import { completeHarvest, revalidateHarvest } from './farming';
import { completeGathering, revalidateGathering } from './gathering';
import { computeActionDurationMs } from './modifiers';
import { explainStartBlock, reject } from './requirements';
import type { DomainEvent, GameState, RepeatMode, StopReason } from './types';

export type CompleteCraftHook = (draft: GameState, nowMs: number) => DomainEvent[];
export type RevalidateCraftHook = (draft: GameState) => void;

export function setActivityRepeat(
  draft: GameState,
  repeat: RepeatMode,
  nowMs: number
): DomainEvent[] {
  if (draft.activity.status === 'idle') {
    reject('requirement_not_met', 'cannot toggle repeat when no activity is active or paused');
  }
  draft.activity.repeat = repeat;
  return [
    {
      type: 'SYSTEM_NOTE',
      message: `Activity repeat set to ${repeat}`,
      timestampMs: nowMs,
    },
  ];
}

/**
 * D6 (amended 2026-12-09): a running repeat gather whose node is depleted waits for the respawn.
 * While waiting it makes no progress; the cycle starts counting again once the node has charges.
 */
export function isWaitingForRespawn(state: GameState): boolean {
  if (state.activity.status !== 'running' || state.activity.kind !== 'gather') {
    return false;
  }
  const node = state.nodes[state.activity.targetId as NodeId];
  return node !== undefined && node.charges < RULES.nodeChargeCost;
}

export function pauseActivity(
  draft: GameState,
  reason: 'user' | 'lifecycle',
  nowMs: number
): DomainEvent[] {
  if (draft.activity.status !== 'running' || draft.activity.actionId === null) {
    reject('requirement_not_met', 'cannot pause activity when it is not running');
  }
  draft.activity.status = 'paused';
  if (reason === 'lifecycle') {
    draft.activity.lastStopReason = 'lifecycle_paused';
  }
  return [
    {
      type: 'ACTIVITY_PAUSED',
      actionId: draft.activity.actionId,
      reason,
      timestampMs: nowMs,
    },
  ];
}

export function resumeActivity(
  draft: GameState,
  nowMs: number,
  revalidateCraft?: RevalidateCraftHook
): DomainEvent[] {
  if (draft.activity.status !== 'paused' || draft.activity.actionId === null) {
    reject('requirement_not_met', 'cannot resume activity when it is not paused');
  }
  if (draft.pendingLoot !== null && draft.pendingLoot.entries.length > 0) {
    reject('pending_loot_unclaimed', 'claim or discard pending loot before resuming');
  }

  if (draft.activity.kind === 'gather') {
    // A repeat gather may be resumed while its node is depleted: it waits for the respawn (D6).
    revalidateGathering(draft, draft.activity.targetId as NodeId, {
      allowDepleted: draft.activity.repeat === 'repeat_until_stop',
    });
  } else if (draft.activity.kind === 'craft' && revalidateCraft) {
    revalidateCraft(draft);
  } else if (draft.activity.kind === 'harvest') {
    revalidateHarvest(draft);
  }

  draft.activity.status = 'running';
  draft.activity.lastStopReason = null;
  return [
    {
      type: 'ACTIVITY_RESUMED',
      actionId: draft.activity.actionId,
      timestampMs: nowMs,
    },
  ];
}

export function stopActivity(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.activity.status === 'idle') {
    reject('requirement_not_met', 'cannot stop activity when it is already idle');
  }
  const previousActionId = draft.activity.actionId;
  draft.activity = {
    status: 'idle',
    kind: null,
    targetId: null,
    actionId: null,
    repeat: 'once',
    cycleIndex: 0,
    elapsedMs: 0,
    durationMs: 0,
    lastStopReason: 'user_stopped',
  };
  return [
    {
      type: 'ACTIVITY_STOPPED',
      actionId: previousActionId,
      reason: 'user_stopped',
      timestampMs: nowMs,
    },
  ];
}

function mapBlockToStopReason(code: string | null): StopReason | null {
  if (
    code === 'node_depleted' ||
    code === 'inventory_full' ||
    code === 'missing_inputs' ||
    code === 'pending_loot_unclaimed'
  ) {
    return code;
  }
  return null;
}

export function tickActivity(
  draft: GameState,
  deltaMs: number,
  nowMs: number,
  completeCraft?: CompleteCraftHook
): DomainEvent[] {
  const events: DomainEvent[] = [];
  let remaining = deltaMs;

  while (remaining > 0 && draft.activity.status === 'running' && draft.activity.actionId !== null) {
    if (isWaitingForRespawn(draft)) {
      // Waiting time earns no progress (D6); advanceSimulation resumes the cycle after the respawn.
      break;
    }
    const needed = Math.max(0, draft.activity.durationMs - draft.activity.elapsedMs);
    if (remaining < needed) {
      draft.activity.elapsedMs += remaining;
      remaining = 0;
      break;
    }

    remaining -= needed;
    draft.activity.elapsedMs = draft.activity.durationMs;

    const wasRepeat = draft.activity.repeat === 'repeat_until_stop';
    const sessionActionId = draft.activity.actionId;
    const kind = draft.activity.kind;
    const targetId = draft.activity.targetId;
    const nextCycleIndex = draft.activity.cycleIndex + 1;

    if (kind === 'gather') {
      events.push(...completeGathering(draft, nowMs));
    } else if (kind === 'craft' && completeCraft) {
      events.push(...completeCraft(draft, nowMs));
    } else if (kind === 'harvest') {
      events.push(...completeHarvest(draft, nowMs));
    } else {
      break;
    }

    if (!wasRepeat || draft.activity.lastStopReason !== 'completed' || !kind || !targetId) {
      break;
    }

    // Check if the next repeat cycle is eligible (D6: Stop on depleted/full/missing inputs)
    const block =
      kind === 'gather'
        ? explainStartBlock(draft, { kind: 'gather', nodeId: targetId as NodeId })
        : explainStartBlock(draft, { kind: 'craft', recipeId: targetId as RecipeId });

    // D6 (amended 2026-12-09): repeat gathering waits on a depleted node instead of stopping.
    const waitForRespawn = kind === 'gather' && block === 'node_depleted';
    if (block !== null && !waitForRespawn) {
      const stopReason = mapBlockToStopReason(block) ?? 'completed';
      draft.activity.lastStopReason = stopReason;
      events.push({
        type: 'ACTIVITY_STOPPED',
        actionId: `${sessionActionId}:${nextCycleIndex}`,
        reason: stopReason,
        timestampMs: nowMs,
      });
      break;
    }

    const durationMs =
      kind === 'gather'
        ? computeActionDurationMs(
            CONTENT.nodes[targetId as NodeId].baseDurationMs,
            currentStats(draft)[CONTENT.nodes[targetId as NodeId].speedStat]
          )
        : computeActionDurationMs(
            CONTENT.recipes[targetId as RecipeId].baseDurationMs,
            currentStats(draft).productionSpeed
          );

    draft.activity = {
      status: 'running',
      kind,
      targetId,
      actionId: sessionActionId,
      repeat: 'repeat_until_stop',
      cycleIndex: nextCycleIndex,
      elapsedMs: 0,
      durationMs,
      lastStopReason: null,
    };
  }

  return events;
}
