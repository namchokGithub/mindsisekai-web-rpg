import { CONTENT, RULES, type NodeId, type RecipeId } from './content';
import { startGathering } from './gathering';
import { startCraft } from './production';
import { explainStartBlock, reject } from './requirements';
import type { ActivityKind, DomainEvent, GameState, RepeatMode, StopReason } from './types';

function mapRejectionToStopReason(code: string | null): StopReason | null {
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

export function enqueueActivity(
  draft: GameState,
  input: {
    entryId: string;
    kind: ActivityKind;
    targetId: NodeId | RecipeId;
    repeat?: RepeatMode;
    offlineAllowed?: boolean;
  },
  nowMs: number
): DomainEvent[] {
  const entryId = input.entryId.trim();
  if (entryId.length === 0) {
    reject('requirement_not_met', 'queue entryId must be non-empty');
  }
  if (draft.queue.entries.length >= RULES.queueMaxEntries) {
    reject('requirement_not_met', `activity queue is full (max ${RULES.queueMaxEntries})`);
  }
  if (draft.queue.entries.some((e) => e.entryId === entryId)) {
    reject('duplicate_action', `queue entryId "${entryId}" already exists`);
  }
  if (input.kind !== 'gather' && input.kind !== 'craft') {
    reject('unknown_target', `unsupported queue activity kind "${String(input.kind)}"`);
  }
  if (input.kind === 'gather' && !(input.targetId in CONTENT.nodes)) {
    reject('unknown_target', `unknown gather target "${String(input.targetId)}"`);
  }
  if (input.kind === 'craft' && !(input.targetId in CONTENT.recipes)) {
    reject('unknown_target', `unknown craft target "${String(input.targetId)}"`);
  }

  draft.queue.entries.push({
    entryId,
    kind: input.kind,
    targetId: input.targetId,
    repeat: input.repeat ?? 'once',
    offlineAllowed: input.offlineAllowed ?? true,
  });

  return [
    {
      type: 'QUEUE_UPDATED',
      length: draft.queue.entries.length,
      blockedReason: draft.queue.blockedReason,
      timestampMs: nowMs,
    },
  ];
}

export function removeQueueEntry(draft: GameState, entryId: string, nowMs: number): DomainEvent[] {
  const idx = draft.queue.entries.findIndex((e) => e.entryId === entryId);
  if (idx === -1) {
    reject('unknown_target', `queue entry "${entryId}" not found`);
  }
  draft.queue.entries.splice(idx, 1);
  if (idx === 0) {
    draft.queue.blockedReason = null;
  }
  return [
    {
      type: 'QUEUE_UPDATED',
      length: draft.queue.entries.length,
      blockedReason: draft.queue.blockedReason,
      timestampMs: nowMs,
    },
  ];
}

export function tryStartQueueHead(
  draft: GameState,
  nowMs: number,
  options?: { offline?: boolean }
): DomainEvent[] {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    return [];
  }
  if (draft.queue.entries.length === 0) {
    return [];
  }

  const head = draft.queue.entries[0]!;
  if (draft.queue.blockedReason !== null) {
    // Auto-resume a gather head once its depleted node has respawned.
    const respawned =
      draft.queue.blockedReason === 'node_depleted' &&
      head.kind === 'gather' &&
      (draft.nodes[head.targetId as NodeId]?.charges ?? 0) >= RULES.nodeChargeCost;
    if (!respawned) {
      return [];
    }
    draft.queue.blockedReason = null;
  }

  if (options?.offline && !draft.queue.offlineAllowed) {
    return [];
  }
  if (options?.offline && !head.offlineAllowed) {
    return [];
  }

  const block =
    head.kind === 'gather'
      ? explainStartBlock(draft, { kind: 'gather', nodeId: head.targetId as NodeId })
      : explainStartBlock(draft, { kind: 'craft', recipeId: head.targetId as RecipeId });

  if (block !== null) {
    draft.queue.blockedReason = mapRejectionToStopReason(block) ?? 'inventory_full';
    return [
      {
        type: 'QUEUE_UPDATED',
        length: draft.queue.entries.length,
        blockedReason: draft.queue.blockedReason,
        timestampMs: nowMs,
      },
    ];
  }

  draft.queue.entries.shift();
  draft.queue.blockedReason = null;
  const actionId = `q-${head.entryId}`;
  const events: DomainEvent[] =
    head.kind === 'gather'
      ? startGathering(draft, head.targetId as NodeId, actionId, nowMs, head.repeat)
      : startCraft(draft, head.targetId as RecipeId, actionId, nowMs, head.repeat);
  events.push({
    type: 'QUEUE_UPDATED',
    length: draft.queue.entries.length,
    blockedReason: null,
    timestampMs: nowMs,
  });
  return events;
}

export function skipQueueHead(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.queue.entries.length === 0) {
    reject('requirement_not_met', 'queue is empty');
  }
  draft.queue.entries.shift();
  draft.queue.blockedReason = null;
  const events: DomainEvent[] = [
    {
      type: 'QUEUE_UPDATED',
      length: draft.queue.entries.length,
      blockedReason: null,
      timestampMs: nowMs,
    },
  ];
  events.push(...tryStartQueueHead(draft, nowMs));
  return events;
}

export function resumeQueue(draft: GameState, nowMs: number): DomainEvent[] {
  draft.queue.blockedReason = null;
  const events: DomainEvent[] = [];
  events.push(...tryStartQueueHead(draft, nowMs));
  if (events.length === 0) {
    events.push({
      type: 'QUEUE_UPDATED',
      length: draft.queue.entries.length,
      blockedReason: draft.queue.blockedReason,
      timestampMs: nowMs,
    });
  }
  return events;
}

export function setQueueOfflineAllowed(
  draft: GameState,
  allowed: boolean,
  nowMs: number
): DomainEvent[] {
  draft.queue.offlineAllowed = allowed;
  return [
    {
      type: 'SYSTEM_NOTE',
      message: `Offline queue execution ${allowed ? 'enabled' : 'disabled'}`,
      timestampMs: nowMs,
    },
  ];
}
