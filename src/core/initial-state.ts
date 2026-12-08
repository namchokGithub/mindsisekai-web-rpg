import { P0_DEFINITIONS } from './definitions';
import type { GameState } from './types';

export interface CreateInitialGameStateInput {
  characterName: string;
  saveId: string;
  nowMs: number;
}

export function createInitialGameState(input: CreateInitialGameStateInput): GameState {
  const trimmedName = input.characterName.trim();
  if (trimmedName.length === 0) {
    throw new Error('characterName must be a non-empty string');
  }

  const trimmedSaveId = input.saveId.trim();
  if (trimmedSaveId.length === 0) {
    throw new Error('saveId must be a non-empty string');
  }

  const nowMs = Number.isFinite(input.nowMs) && input.nowMs >= 0 ? Math.floor(input.nowMs) : 0;

  return {
    schemaVersion: P0_DEFINITIONS.schemaVersion,
    saveId: trimmedSaveId,
    revision: 0,
    createdAtMs: nowMs,
    lastUpdatedAtMs: nowMs,
    character: {
      name: trimmedName,
      originId: P0_DEFINITIONS.originId,
      level: 1,
      exp: 0,
    },
    skills: {
      mining: {
        level: 1,
        exp: 0,
      },
    },
    inventory: {
      slots: Array.from({ length: P0_DEFINITIONS.inventorySlotCount }, () => null),
    },
    miningNode: {
      nodeId: P0_DEFINITIONS.nodeId,
      charges: P0_DEFINITIONS.nodeMaxCharges,
      respawnRemainingMs: 0,
    },
    activity: {
      status: 'idle',
      actionId: null,
      elapsedMs: 0,
      lastStopReason: null,
    },
    completedActionIds: [],
  };
}
