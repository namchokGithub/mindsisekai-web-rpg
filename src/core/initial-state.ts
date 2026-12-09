import { CONTENT, RULES, type OriginId } from './content';
import { computeCharacterStats } from './modifiers';
import { createRngState, seedFromString } from './rng';
import type { GameState } from './types';

export interface CreateInitialGameStateInput {
  characterName: string;
  saveId: string;
  nowMs: number;
  rngSeed?: number;
  originId?: OriginId;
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

  const originId: OriginId = input.originId ?? RULES.originId;
  if (!(originId in CONTENT.origins)) {
    throw new Error(`Invalid originId "${String(originId)}"`);
  }

  const nowMs = Number.isFinite(input.nowMs) && input.nowMs >= 0 ? Math.floor(input.nowMs) : 0;
  const stats = computeCharacterStats(1, [], { originId });
  const seed = input.rngSeed !== undefined ? input.rngSeed : seedFromString(trimmedSaveId);

  return {
    schemaVersion: RULES.schemaVersion,
    saveId: trimmedSaveId,
    revision: 0,
    createdAtMs: nowMs,
    lastUpdatedAtMs: nowMs,
    character: {
      name: trimmedName,
      originId,
      classId: 'unclassified',
      level: 1,
      exp: 0,
      currentHp: stats.maxHp,
    },
    skills: {
      mining: { level: 1, exp: 0 },
      woodcutting: { level: 1, exp: 0 },
      fishing: { level: 1, exp: 0 },
      farming: { level: 1, exp: 0 },
      smithing: { level: 1, exp: 0 },
      crafting: { level: 1, exp: 0 },
      cooking: { level: 1, exp: 0 },
      alchemy: { level: 1, exp: 0 },
      combat: { level: 1, exp: 0 },
    },
    skillTree: {
      allocatedNodeIds: ['root'],
    },
    inventory: {
      slots: Array.from({ length: RULES.inventorySlotCount }, () => null),
    },
    equipment: {
      weapon: null,
      pickaxe: null,
      axe: null,
    },
    home: {
      storage: {
        slots: Array.from({ length: RULES.homeStorageSlotCount }, () => null),
      },
      forgeLevel: 1,
      plots: Array.from({ length: RULES.farmPlotCount }, (_, i) => ({
        plotId: i,
        status: 'empty' as const,
        cropId: null,
        growthRemainingMs: 0,
      })),
    },
    worldTime: {
      elapsedMs: 0,
    },
    wallet: {
      gold: RULES.startingGold,
    },
    world: {
      currentAreaId: 'starting_home',
      discoveredAreaIds: ['starting_home', 'whispering_forest'],
    },
    dungeon: null,
    quests: {
      q_first_tools: { status: 'active', progress: 0 },
      q_first_harvest: { status: 'active', progress: 0 },
      q_first_victory: { status: 'active', progress: 0 },
    },
    records: {
      bestiary: {
        green_slime: { discovered: false, defeated: 0 },
        cave_beetle: { discovered: false, defeated: 0 },
        ancient_guardian: { discovered: false, defeated: 0 },
      },
      collection: [],
      achievements: [],
      lifetimeClaimedAchievements: [],
    },
    rebirth: {
      count: 0,
      lifeId: 'life-1',
      history: [],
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
      starter_pond: {
        charges: CONTENT.nodes.starter_pond.maxCharges,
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
    recentActionIds: [],
    nextEventSeq: 1,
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
