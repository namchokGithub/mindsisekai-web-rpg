import { CONTENT, RULES } from './content';
import { assertStateInvariants } from './invariants';
import { computeCharacterStats } from './modifiers';
import { createRngState, seedFromString } from './rng';
import type {
  GameState,
  GameStateV1,
  GameStateV2,
  InventoryItem,
  SaveEnvelope,
  SaveEnvelopeV1,
  SaveEnvelopeV2,
} from './types';

function isNonNegativeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isValidV1Envelope(raw: unknown): raw is SaveEnvelopeV1 {
  if (!raw || typeof raw !== 'object') return false;
  const env = raw as Partial<SaveEnvelopeV1>;
  if (
    env.schemaVersion !== 1 ||
    typeof env.saveId !== 'string' ||
    env.saveId.trim().length === 0 ||
    !isNonNegativeInt(env.revision) ||
    !isNonNegativeInt(env.savedAtMs) ||
    !env.state ||
    typeof env.state !== 'object'
  ) {
    return false;
  }

  const s = env.state as Partial<GameStateV1>;
  if (
    s.schemaVersion !== 1 ||
    s.saveId !== env.saveId ||
    s.revision !== env.revision ||
    !isNonNegativeInt(s.createdAtMs) ||
    !isNonNegativeInt(s.lastUpdatedAtMs) ||
    !s.character ||
    typeof s.character.name !== 'string' ||
    s.character.name.trim().length === 0 ||
    s.character.originId !== RULES.originId ||
    !isNonNegativeInt(s.character.exp) ||
    !s.skills?.mining ||
    !isNonNegativeInt(s.skills.mining.exp) ||
    !s.inventory ||
    !Array.isArray(s.inventory.slots) ||
    s.inventory.slots.length !== 2 ||
    !s.miningNode ||
    !isNonNegativeInt(s.miningNode.charges) ||
    s.miningNode.charges > CONTENT.nodes.starter_ore_vein.maxCharges ||
    !isNonNegativeInt(s.miningNode.respawnRemainingMs) ||
    !s.activity ||
    !isNonNegativeInt(s.activity.elapsedMs) ||
    !Array.isArray(s.completedActionIds)
  ) {
    return false;
  }

  const charLevel = s.character.level ?? 1;
  const mineLevel = s.skills.mining.level ?? 1;
  if (
    !Number.isInteger(charLevel) ||
    charLevel < 1 ||
    charLevel > RULES.levelCap ||
    !Number.isInteger(mineLevel) ||
    mineLevel < 1 ||
    mineLevel > RULES.levelCap
  ) {
    return false;
  }

  for (const slot of s.inventory.slots) {
    if (slot === null) continue;
    if (
      !slot ||
      slot.itemId !== 'iron_ore' ||
      !Number.isInteger(slot.quantity) ||
      slot.quantity < 1 ||
      slot.quantity > 10
    ) {
      return false;
    }
  }

  return true;
}

export function migrateV1ToV2(env: SaveEnvelopeV1): SaveEnvelopeV2 {
  const s = env.state;
  const charLevel = s.character.level ?? 1;
  const miningLevel = s.skills.mining.level ?? 1;
  const stats = computeCharacterStats(charLevel, []);

  const slots: Array<InventoryItem | null> = Array.from(
    { length: RULES.inventorySlotCount },
    () => null
  );
  for (let i = 0; i < Math.min(2, s.inventory.slots.length); i += 1) {
    const oldSlot = s.inventory.slots[i];
    if (oldSlot) {
      slots[i] = {
        kind: 'stack',
        itemId: 'iron_ore',
        quantity: oldSlot.quantity,
      };
    }
  }

  const wasActive = s.activity.status === 'running' || s.activity.status === 'paused';
  const activity: GameStateV2['activity'] =
    wasActive && s.activity.actionId
      ? {
          status: 'paused',
          kind: 'gather',
          targetId: 'starter_ore_vein',
          actionId: s.activity.actionId,
          elapsedMs: s.activity.elapsedMs,
          durationMs: CONTENT.nodes.starter_ore_vein.baseDurationMs,
          lastStopReason: 'lifecycle_paused',
        }
      : {
          status: 'idle',
          kind: null,
          targetId: null,
          actionId: null,
          elapsedMs: 0,
          durationMs: 0,
          lastStopReason: s.activity.lastStopReason,
        };

  const state: GameStateV2 = {
    schemaVersion: 2,
    saveId: s.saveId,
    revision: s.revision,
    createdAtMs: s.createdAtMs,
    lastUpdatedAtMs: s.lastUpdatedAtMs,
    character: {
      name: s.character.name.trim(),
      originId: s.character.originId,
      level: charLevel,
      exp: s.character.exp,
      currentHp: stats.maxHp,
    },
    skills: {
      mining: { level: miningLevel, exp: s.skills.mining.exp },
      woodcutting: { level: 1, exp: 0 },
      smithing: { level: 1, exp: 0 },
      crafting: { level: 1, exp: 0 },
      combat: { level: 1, exp: 0 },
    },
    inventory: { slots },
    equipment: {
      weapon: null,
      pickaxe: null,
      axe: null,
    },
    nodes: {
      starter_ore_vein: {
        charges: s.miningNode.charges,
        respawnRemainingMs: s.miningNode.respawnRemainingMs,
      },
      starter_oak_tree: {
        charges: CONTENT.nodes.starter_oak_tree.maxCharges,
        respawnRemainingMs: 0,
      },
    },
    activity,
    encounter: null,
    cooldowns: {
      basic_attack: 0,
      slash: 0,
      guard: 0,
    },
    pendingLoot: null,
    rng: createRngState(seedFromString(s.saveId)),
    nextInstanceSeq: 1,
    completedActionIds: [...s.completedActionIds],
  };

  return {
    schemaVersion: 2,
    saveId: env.saveId,
    revision: env.revision,
    savedAtMs: env.savedAtMs,
    state,
  };
}

export function migrateV2ToV3(env: SaveEnvelopeV2): SaveEnvelope {
  const s = env.state;
  const clonedActivity = structuredClone(s.activity);
  const clonedEncounter = s.encounter ? structuredClone(s.encounter) : null;
  if (clonedActivity.status === 'running') {
    clonedActivity.status = 'paused';
    clonedActivity.lastStopReason = 'lifecycle_paused';
  }
  if (clonedEncounter && clonedEncounter.status === 'running') {
    clonedEncounter.status = 'paused';
  }

  const state: GameState = {
    ...structuredClone(s),
    schemaVersion: 3,
    activity: {
      ...clonedActivity,
      repeat: 'once',
      cycleIndex: 0,
    },
    encounter: clonedEncounter,
    simulationCursor: { wallMs: env.savedAtMs },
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

  assertStateInvariants(state);

  return {
    schemaVersion: 3,
    saveId: env.saveId,
    revision: env.revision,
    savedAtMs: env.savedAtMs,
    state,
  };
}

export function parseSaveEnvelope(
  raw: unknown
): { envelope: SaveEnvelope; migratedFrom: 1 | 2 | null } | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as { schemaVersion?: unknown };
  if (candidate.schemaVersion === 1) {
    if (!isValidV1Envelope(raw)) return null;
    try {
      const v2 = migrateV1ToV2(raw);
      return { envelope: migrateV2ToV3(v2), migratedFrom: 1 };
    } catch {
      return null;
    }
  }
  if (candidate.schemaVersion === 2) {
    const env = raw as Partial<SaveEnvelopeV2>;
    if (
      typeof env.saveId !== 'string' ||
      env.saveId.trim().length === 0 ||
      !isNonNegativeInt(env.revision) ||
      !isNonNegativeInt(env.savedAtMs) ||
      !env.state ||
      env.state.schemaVersion !== 2 ||
      env.state.saveId !== env.saveId ||
      env.state.revision !== env.revision
    ) {
      return null;
    }
    try {
      return { envelope: migrateV2ToV3(env as SaveEnvelopeV2), migratedFrom: 2 };
    } catch {
      return null;
    }
  }
  if (candidate.schemaVersion === 3) {
    const env = raw as Partial<SaveEnvelope>;
    if (
      typeof env.saveId !== 'string' ||
      env.saveId.trim().length === 0 ||
      !isNonNegativeInt(env.revision) ||
      !isNonNegativeInt(env.savedAtMs) ||
      !env.state
    ) {
      return null;
    }
    try {
      assertStateInvariants(env.state);
      if (env.state.saveId !== env.saveId || env.state.revision !== env.revision) {
        return null;
      }
      return { envelope: structuredClone(env as SaveEnvelope), migratedFrom: null };
    } catch {
      return null;
    }
  }
  return null;
}
