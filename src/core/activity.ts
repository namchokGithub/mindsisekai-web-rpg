import type { NodeId } from './content';
import { completeGathering, revalidateGathering } from './gathering';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export type CompleteCraftHook = (draft: GameState, nowMs: number) => DomainEvent[];
export type RevalidateCraftHook = (draft: GameState) => void;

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
    revalidateGathering(draft, draft.activity.targetId as NodeId);
  } else if (draft.activity.kind === 'craft' && revalidateCraft) {
    revalidateCraft(draft);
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

export function tickActivity(
  draft: GameState,
  deltaMs: number,
  nowMs: number,
  completeCraft?: CompleteCraftHook
): DomainEvent[] {
  if (draft.activity.status !== 'running' || draft.activity.actionId === null) {
    return [];
  }

  const nextElapsed = draft.activity.elapsedMs + deltaMs;
  if (nextElapsed < draft.activity.durationMs) {
    draft.activity.elapsedMs = nextElapsed;
    return [];
  }

  if (draft.activity.kind === 'gather') {
    return completeGathering(draft, nowMs);
  }
  if (draft.activity.kind === 'craft' && completeCraft) {
    return completeCraft(draft, nowMs);
  }
  return [];
}
