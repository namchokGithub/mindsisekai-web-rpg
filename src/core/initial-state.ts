import { CONTENT, RULES } from './content';
import { computeCharacterStats } from './modifiers';
import { createRngState, seedFromString } from './rng';
import type { GameState } from './types';

export interface CreateInitialGameStateInput {
  characterName: string;
  saveId: string;
  nowMs: number;
  rngSeed?: number;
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
  const stats = computeCharacterStats(1, []);
  const seed = input.rngSeed !== undefined ? input.rngSeed : seedFromString(trimmedSaveId);

  return {
    schemaVersion: RULES.schemaVersion,
    saveId: trimmedSaveId,
    revision: 0,
    createdAtMs: nowMs,
    lastUpdatedAtMs: nowMs,
    character: {
      name: trimmedName,
      originId: RULES.originId,
      level: 1,
      exp: 0,
      currentHp: stats.maxHp,
    },
    skills: {
      mining: { level: 1, exp: 0 },
      woodcutting: { level: 1, exp: 0 },
      smithing: { level: 1, exp: 0 },
      crafting: { level: 1, exp: 0 },
      combat: { level: 1, exp: 0 },
    },
    inventory: {
      slots: Array.from({ length: RULES.inventorySlotCount }, () => null),
    },
    equipment: {
      weapon: null,
      pickaxe: null,
      axe: null,
    },
    nodes: {
      starter_ore_vein: {
        charges: CONTENT.nodes.starter_ore_vein.maxCharges,
        respawnRemainingMs: 0,
      },
      starter_oak_tree: {
        charges: CONTENT.nodes.starter_oak_tree.maxCharges,
        respawnRemainingMs: 0,
      },
    },
    activity: {
      status: 'idle',
      kind: null,
      targetId: null,
      actionId: null,
      repeat: 'once',
      cycleIndex: 0,
      elapsedMs: 0,
      durationMs: 0,
      lastStopReason: null,
    },
    encounter: null,
    cooldowns: {
      basic_attack: 0,
      slash: 0,
      guard: 0,
    },
    pendingLoot: null,
    rng: createRngState(seed),
    nextInstanceSeq: 1,
    completedActionIds: [],
    simulationCursor: { wallMs: nowMs },
    offlineConsent: false,
    queue: {
      entries: [],
      offlineAllowed: false,
      blockedReason: null,
    },
    autoCombat: {
      enabled: false,
      stopRules: {
        minHpRatio: RULES.defaultAutoCombatStopHpRatio,
        stopOnPendingLoot: true,
        killGoal: null,
      },
      killsCompleted: 0,
      lastStopReason: null,
    },
    reconciliation: null,
  };
}
