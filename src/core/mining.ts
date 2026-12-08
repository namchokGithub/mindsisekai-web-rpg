import { sanitizeElapsedMs } from './clock';
import { P0_DEFINITIONS } from './definitions';
import { addItemToInventory, canAddItem, discardItemFromInventory } from './inventory';
import { applyExpGain } from './progression';
import { executeTransaction } from './transaction';
import type { DomainEvent, GameCommand, GameState, TransactionResult } from './types';

function handleStartMining(draft: GameState, actionId: string, nowMs: number): DomainEvent[] {
  const trimmedId = actionId.trim();
  if (trimmedId.length === 0) {
    throw new Error('actionId must be a non-empty string');
  }
  if (draft.completedActionIds.includes(trimmedId)) {
    throw new Error(`actionId "${trimmedId}" was already completed (duplicate action)`);
  }
  if (draft.activity.status !== 'idle') {
    throw new Error(`cannot start mining while activity is ${draft.activity.status}`);
  }
  if (draft.miningNode.charges < P0_DEFINITIONS.nodeChargeCost) {
    throw new Error('node_depleted: no charges remaining on mining node');
  }
  if (!canAddItem(draft.inventory, P0_DEFINITIONS.oreItemId, P0_DEFINITIONS.miningYieldQty)) {
    throw new Error('inventory_full: cannot start mining when inventory is full');
  }

  draft.activity = {
    status: 'running',
    actionId: trimmedId,
    elapsedMs: 0,
    lastStopReason: null,
  };

  return [{ type: 'MINING_STARTED', actionId: trimmedId, timestampMs: nowMs }];
}

function handlePauseMining(
  draft: GameState,
  reason: 'user' | 'lifecycle',
  nowMs: number
): DomainEvent[] {
  if (draft.activity.status !== 'running' || draft.activity.actionId === null) {
    throw new Error('cannot pause mining when activity is not running');
  }
  draft.activity.status = 'paused';
  if (reason === 'lifecycle') {
    draft.activity.lastStopReason = 'lifecycle_paused';
  }
  return [
    {
      type: 'MINING_PAUSED',
      actionId: draft.activity.actionId,
      reason,
      timestampMs: nowMs,
    },
  ];
}

function handleResumeMining(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.activity.status !== 'paused' || draft.activity.actionId === null) {
    throw new Error('cannot resume mining when activity is not paused');
  }
  if (draft.miningNode.charges < P0_DEFINITIONS.nodeChargeCost) {
    throw new Error('node_depleted: cannot resume mining on depleted node');
  }
  if (!canAddItem(draft.inventory, P0_DEFINITIONS.oreItemId, P0_DEFINITIONS.miningYieldQty)) {
    throw new Error('inventory_full: cannot resume mining when inventory is full');
  }

  draft.activity.status = 'running';
  draft.activity.lastStopReason = null;
  return [{ type: 'MINING_RESUMED', actionId: draft.activity.actionId, timestampMs: nowMs }];
}

function handleStopMining(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.activity.status === 'idle') {
    throw new Error('cannot stop mining when activity is already idle');
  }
  const previousActionId = draft.activity.actionId;
  draft.activity = {
    status: 'idle',
    actionId: null,
    elapsedMs: 0,
    lastStopReason: 'user_stopped',
  };
  return [
    {
      type: 'MINING_STOPPED',
      actionId: previousActionId,
      reason: 'user_stopped',
      timestampMs: nowMs,
    },
  ];
}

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

  // Advance node respawn timer when depleted (never grants rewards)
  if (draft.miningNode.charges === 0 && draft.miningNode.respawnRemainingMs > 0) {
    const nextRemaining = Math.max(0, draft.miningNode.respawnRemainingMs - deltaMs);
    if (nextRemaining === 0) {
      draft.miningNode.charges = P0_DEFINITIONS.nodeMaxCharges;
      draft.miningNode.respawnRemainingMs = 0;
      events.push({
        type: 'NODE_RESPAWNED',
        nodeId: draft.miningNode.nodeId,
        charges: draft.miningNode.charges,
        timestampMs: nowMs,
      });
    } else {
      draft.miningNode.respawnRemainingMs = nextRemaining;
    }
  }

  // Advance active foreground mining session (Once only; no auto-repeat)
  if (draft.activity.status === 'running' && draft.activity.actionId !== null) {
    const nextElapsed = draft.activity.elapsedMs + deltaMs;
    if (nextElapsed < P0_DEFINITIONS.miningDurationMs) {
      draft.activity.elapsedMs = nextElapsed;
    } else {
      const actionId = draft.activity.actionId;

      if (draft.completedActionIds.includes(actionId)) {
        throw new Error(`actionId "${actionId}" was already completed (duplicate action)`);
      }

      if (draft.miningNode.charges < P0_DEFINITIONS.nodeChargeCost) {
        draft.activity = {
          status: 'idle',
          actionId: null,
          elapsedMs: 0,
          lastStopReason: 'node_depleted',
        };
        events.push({
          type: 'MINING_STOPPED',
          actionId,
          reason: 'node_depleted',
          timestampMs: nowMs,
        });
        return events;
      }

      if (!canAddItem(draft.inventory, P0_DEFINITIONS.oreItemId, P0_DEFINITIONS.miningYieldQty)) {
        draft.activity = {
          status: 'idle',
          actionId: null,
          elapsedMs: 0,
          lastStopReason: 'inventory_full',
        };
        events.push({
          type: 'MINING_STOPPED',
          actionId,
          reason: 'inventory_full',
          timestampMs: nowMs,
        });
        return events;
      }

      // Atomic completion commit: inventory, EXP/levels, node charges, actionId, activity reset
      addItemToInventory(draft.inventory, P0_DEFINITIONS.oreItemId, P0_DEFINITIONS.miningYieldQty);
      const charLevelUps = applyExpGain(
        draft.character,
        P0_DEFINITIONS.characterExpPerCycle,
        P0_DEFINITIONS.characterLevelThresholds
      );
      const miningLevelUps = applyExpGain(
        draft.skills.mining,
        P0_DEFINITIONS.miningExpPerCycle,
        P0_DEFINITIONS.miningLevelThresholds
      );
      draft.miningNode.charges -= P0_DEFINITIONS.nodeChargeCost;
      if (draft.miningNode.charges === 0) {
        draft.miningNode.respawnRemainingMs = P0_DEFINITIONS.nodeRespawnMs;
      }
      draft.completedActionIds.push(actionId);
      draft.activity = {
        status: 'idle',
        actionId: null,
        elapsedMs: 0,
        lastStopReason: 'completed',
      };

      events.push({
        type: 'MINING_COMPLETED',
        actionId,
        itemId: P0_DEFINITIONS.oreItemId,
        quantity: P0_DEFINITIONS.miningYieldQty,
        characterExp: P0_DEFINITIONS.characterExpPerCycle,
        miningExp: P0_DEFINITIONS.miningExpPerCycle,
        remainingCharges: draft.miningNode.charges,
        timestampMs: nowMs,
      });
      for (const newLevel of charLevelUps) {
        events.push({ type: 'LEVEL_UP', track: 'character', newLevel, timestampMs: nowMs });
      }
      for (const newLevel of miningLevelUps) {
        events.push({ type: 'LEVEL_UP', track: 'mining', newLevel, timestampMs: nowMs });
      }
    }
  }

  return events;
}

export function dispatchGameCommand(
  state: GameState,
  command: GameCommand,
  nowMs: number
): TransactionResult {
  return executeTransaction(state, command, nowMs, (draft, cmd, safeNowMs) => {
    switch (cmd.type) {
      case 'START_MINING':
        return handleStartMining(draft, cmd.actionId, safeNowMs);
      case 'PAUSE_MINING':
        return handlePauseMining(draft, cmd.reason ?? 'user', safeNowMs);
      case 'RESUME_MINING':
        return handleResumeMining(draft, safeNowMs);
      case 'STOP_MINING':
        return handleStopMining(draft, safeNowMs);
      case 'DISCARD_ITEM':
        return handleDiscardItem(draft, cmd.slotIndex, cmd.quantity, safeNowMs);
      case 'TICK':
        return handleTick(draft, cmd.deltaMs, safeNowMs);
    }
  });
}
