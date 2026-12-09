import { CONTENT, RULES, type OriginId } from './content';
import {
  applyContentMigrations,
  validateStateContentRefs,
  type ContentMigrationStep,
} from './content-refs';
import { assertStateInvariants } from './invariants';
import { computeCharacterStats } from './modifiers';
import { createRngState, seedFromString } from './rng';
import type {
  GameState,
  GameStateV1,
  GameStateV2,
  GameStateV3,
  GameStateV4,
  GameStateV5,
  GameStateV6,
  InventoryItem,
  SaveEnvelope,
  SaveEnvelopeV1,
  SaveEnvelopeV2,
  SaveEnvelopeV3,
  SaveEnvelopeV4,
  SaveEnvelopeV5,
  SaveEnvelopeV6,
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

export function migrateV2ToV3(env: SaveEnvelopeV2): SaveEnvelopeV3 {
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

  const state: GameStateV3 = {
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

  return {
    schemaVersion: 3,
    saveId: env.saveId,
    revision: env.revision,
    savedAtMs: env.savedAtMs,
    state,
  };
}

export function migrateV3ToV4(env: SaveEnvelopeV3): SaveEnvelopeV4 {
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

  const originId: OriginId =
    s.character.originId in CONTENT.origins ? (s.character.originId as OriginId) : 'wanderer';

  const state: GameStateV4 = {
    schemaVersion: 4,
    saveId: s.saveId,
    revision: s.revision,
    createdAtMs: s.createdAtMs,
    lastUpdatedAtMs: s.lastUpdatedAtMs,
    character: {
      name: s.character.name,
      originId,
      classId: 'unclassified',
      level: s.character.level,
      exp: s.character.exp,
      currentHp: s.character.currentHp,
    },
    skills: {
      mining: structuredClone(s.skills.mining),
      woodcutting: structuredClone(s.skills.woodcutting),
      fishing: { level: 1, exp: 0 },
      farming: { level: 1, exp: 0 },
      smithing: structuredClone(s.skills.smithing),
      crafting: structuredClone(s.skills.crafting),
      cooking: { level: 1, exp: 0 },
      alchemy: { level: 1, exp: 0 },
      combat: structuredClone(s.skills.combat),
    },
    skillTree: {
      allocatedNodeIds: ['root'],
    },
    inventory: structuredClone(s.inventory),
    equipment: structuredClone(s.equipment),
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
    worldTime: { elapsedMs: 0 },
    nodes: {
      starter_ore_vein: structuredClone(s.nodes.starter_ore_vein),
      starter_oak_tree: structuredClone(s.nodes.starter_oak_tree),
      starter_pond: {
        charges: CONTENT.nodes.starter_pond.maxCharges,
        respawnRemainingMs: 0,
      },
    },
    activity: clonedActivity,
    encounter: clonedEncounter,
    cooldowns: structuredClone(s.cooldowns),
    pendingLoot: structuredClone(s.pendingLoot),
    rng: structuredClone(s.rng),
    nextInstanceSeq: s.nextInstanceSeq,
    completedActionIds: [...s.completedActionIds],
    simulationCursor: structuredClone(s.simulationCursor),
    offlineConsent: s.offlineConsent,
    queue: structuredClone(s.queue),
    autoCombat: structuredClone(s.autoCombat),
    reconciliation: structuredClone(s.reconciliation),
  };

  return {
    schemaVersion: 4,
    saveId: env.saveId,
    revision: env.revision,
    savedAtMs: env.savedAtMs,
    state,
  };
}

export function migrateV4ToV5(env: SaveEnvelopeV4): SaveEnvelopeV5 {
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

  const state: GameStateV5 = {
    ...structuredClone(s),
    schemaVersion: 5,
    activity: clonedActivity,
    encounter: clonedEncounter,
    wallet: { gold: RULES.startingGold },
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
    },
  };

  return {
    schemaVersion: 5,
    saveId: env.saveId,
    revision: env.revision,
    savedAtMs: env.savedAtMs,
    state,
  };
}

export function migrateV5ToV6(env: SaveEnvelopeV5): SaveEnvelopeV6 {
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

  const state: GameStateV6 = {
    ...structuredClone(s),
    schemaVersion: 6,
    activity: clonedActivity,
    encounter: clonedEncounter,
    records: {
      bestiary: structuredClone(s.records.bestiary),
      collection: [...s.records.collection],
      achievements: [...s.records.achievements],
      lifetimeClaimedAchievements: [...s.records.achievements],
    },
    rebirth: {
      count: 0,
      lifeId: 'life-1',
      history: [],
    },
  };

  return {
    schemaVersion: 6,
    saveId: env.saveId,
    revision: env.revision,
    savedAtMs: env.savedAtMs,
    state,
  };
}

function parseToV6(
  raw: unknown
): { envelope: SaveEnvelopeV6; migratedFrom: 1 | 2 | 3 | 4 | 5 | null } | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as { schemaVersion?: unknown };
  if (candidate.schemaVersion === 1) {
    if (!isValidV1Envelope(raw)) return null;
    try {
      const v2 = migrateV1ToV2(raw);
      const v3 = migrateV2ToV3(v2);
      const v4 = migrateV3ToV4(v3);
      const v5 = migrateV4ToV5(v4);
      return { envelope: migrateV5ToV6(v5), migratedFrom: 1 };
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
      const v3 = migrateV2ToV3(env as SaveEnvelopeV2);
      const v4 = migrateV3ToV4(v3);
      const v5 = migrateV4ToV5(v4);
      return { envelope: migrateV5ToV6(v5), migratedFrom: 2 };
    } catch {
      return null;
    }
  }
  if (candidate.schemaVersion === 3) {
    const env = raw as Partial<SaveEnvelopeV3>;
    if (
      typeof env.saveId !== 'string' ||
      env.saveId.trim().length === 0 ||
      !isNonNegativeInt(env.revision) ||
      !isNonNegativeInt(env.savedAtMs) ||
      !env.state ||
      env.state.schemaVersion !== 3 ||
      env.state.saveId !== env.saveId ||
      env.state.revision !== env.revision
    ) {
      return null;
    }
    try {
      const v4 = migrateV3ToV4(env as SaveEnvelopeV3);
      const v5 = migrateV4ToV5(v4);
      return { envelope: migrateV5ToV6(v5), migratedFrom: 3 };
    } catch {
      return null;
    }
  }
  if (candidate.schemaVersion === 4) {
    const env = raw as Partial<SaveEnvelopeV4>;
    if (
      typeof env.saveId !== 'string' ||
      env.saveId.trim().length === 0 ||
      !isNonNegativeInt(env.revision) ||
      !isNonNegativeInt(env.savedAtMs) ||
      !env.state ||
      env.state.schemaVersion !== 4 ||
      env.state.saveId !== env.saveId ||
      env.state.revision !== env.revision
    ) {
      return null;
    }
    try {
      const v5 = migrateV4ToV5(env as SaveEnvelopeV4);
      return { envelope: migrateV5ToV6(v5), migratedFrom: 4 };
    } catch {
      return null;
    }
  }
  if (candidate.schemaVersion === 5) {
    const env = raw as Partial<SaveEnvelopeV5>;
    if (
      typeof env.saveId !== 'string' ||
      env.saveId.trim().length === 0 ||
      !isNonNegativeInt(env.revision) ||
      !isNonNegativeInt(env.savedAtMs) ||
      !env.state ||
      env.state.schemaVersion !== 5 ||
      env.state.saveId !== env.saveId ||
      env.state.revision !== env.revision
    ) {
      return null;
    }
    try {
      return { envelope: migrateV5ToV6(env as SaveEnvelopeV5), migratedFrom: 5 };
    } catch {
      return null;
    }
  }
  if (candidate.schemaVersion === 6) {
    const env = raw as Partial<SaveEnvelopeV6>;
    if (
      typeof env.saveId !== 'string' ||
      env.saveId.trim().length === 0 ||
      !isNonNegativeInt(env.revision) ||
      !isNonNegativeInt(env.savedAtMs) ||
      !env.state ||
      env.state.schemaVersion !== 6 ||
      !Array.isArray(env.state.completedActionIds) ||
      env.state.saveId !== env.saveId ||
      env.state.revision !== env.revision
    ) {
      return null;
    }
    return { envelope: structuredClone(env as SaveEnvelopeV6), migratedFrom: null };
  }
  return null;
}

/** Strips the `:<cycleIndex>` suffix of v6 repeat-cycle IDs and keeps the last N unique session IDs. */
function toRecentSessionIds(completedActionIds: readonly string[]): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (let i = completedActionIds.length - 1; i >= 0; i -= 1) {
    const raw = completedActionIds[i];
    if (typeof raw !== 'string') continue;
    const sessionId = raw.replace(/:\d+$/, '').trim();
    if (sessionId.length === 0 || seen.has(sessionId)) continue;
    seen.add(sessionId);
    ordered.push(sessionId);
    if (ordered.length >= RULES.recentActionIdLimit) break;
  }
  return ordered.reverse();
}

export function migrateV6ToV7(env: SaveEnvelopeV6): SaveEnvelope {
  const { completedActionIds, ...rest } = structuredClone(env.state);
  // Like every earlier step: a migrated save never resumes on its own (P0 reload rule).
  if (rest.activity.status === 'running') {
    rest.activity.status = 'paused';
    rest.activity.lastStopReason = 'lifecycle_paused';
  }
  if (rest.encounter && rest.encounter.status === 'running') {
    rest.encounter.status = 'paused';
  }
  const state: GameState = {
    ...rest,
    schemaVersion: 7,
    recentActionIds: toRecentSessionIds(completedActionIds),
    nextEventSeq: 1,
  };

  return {
    schemaVersion: 7,
    contentVersion: 1,
    saveId: env.saveId,
    revision: env.revision,
    savedAtMs: env.savedAtMs,
    state,
  };
}

export interface ParsedSaveEnvelope {
  envelope: SaveEnvelope;
  migratedFrom: 1 | 2 | 3 | 4 | 5 | 6 | null;
  contentMigratedFrom: number | null;
}

export interface ParseSaveOptions {
  /** Test hook: content migration steps to use instead of CONTENT_MIGRATIONS. */
  contentSteps?: readonly ContentMigrationStep[];
}

export type ParseSaveResult = ({ ok: true } & ParsedSaveEnvelope) | { ok: false; reason: string };

function parseV7Shape(raw: unknown): SaveEnvelope | null {
  const env = raw as Partial<SaveEnvelope>;
  if (
    typeof env.saveId !== 'string' ||
    env.saveId.trim().length === 0 ||
    !isNonNegativeInt(env.revision) ||
    !isNonNegativeInt(env.savedAtMs) ||
    !isNonNegativeInt(env.contentVersion) ||
    !env.state ||
    typeof env.state !== 'object' ||
    env.state.saveId !== env.saveId ||
    env.state.revision !== env.revision
  ) {
    return null;
  }
  return structuredClone(env as SaveEnvelope);
}

/**
 * Parses any supported save envelope: schema migrations -> content version check ->
 * content migrations -> content reference validation -> state invariants.
 */
export function parseSaveEnvelopeResult(raw: unknown, options?: ParseSaveOptions): ParseSaveResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, reason: 'Save payload must be an object.' };
  }
  const schemaVersion = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (typeof schemaVersion === 'number' && schemaVersion > RULES.schemaVersion) {
    return { ok: false, reason: `Unsupported future schemaVersion ${schemaVersion}.` };
  }

  let envelope: SaveEnvelope | null;
  let migratedFrom: ParsedSaveEnvelope['migratedFrom'] = null;
  if (schemaVersion === RULES.schemaVersion) {
    envelope = parseV7Shape(raw);
  } else {
    const v6 = parseToV6(raw);
    envelope = null;
    if (v6) {
      try {
        envelope = migrateV6ToV7(v6.envelope);
        migratedFrom = v6.migratedFrom ?? 6;
      } catch {
        envelope = null;
      }
    }
  }
  if (!envelope) {
    return { ok: false, reason: 'Save failed schema validation.' };
  }

  if (envelope.contentVersion > RULES.contentVersion) {
    return { ok: false, reason: `Unsupported future contentVersion ${envelope.contentVersion}.` };
  }
  let contentMigratedFrom: number | null = null;
  if (envelope.contentVersion < RULES.contentVersion) {
    try {
      applyContentMigrations(envelope.state, envelope.contentVersion, options?.contentSteps);
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : String(error) };
    }
    contentMigratedFrom = envelope.contentVersion;
    envelope.contentVersion = RULES.contentVersion;
  }

  let missing: string[];
  try {
    missing = validateStateContentRefs(envelope.state);
  } catch {
    return { ok: false, reason: 'Save failed schema validation.' };
  }
  if (missing.length > 0) {
    return { ok: false, reason: `Save references unknown content: ${missing.join(', ')}` };
  }

  try {
    assertStateInvariants(envelope.state);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  return { ok: true, envelope, migratedFrom, contentMigratedFrom };
}

export function parseSaveEnvelope(raw: unknown, options?: ParseSaveOptions): ParsedSaveEnvelope | null {
  const result = parseSaveEnvelopeResult(raw, options);
  if (!result.ok) return null;
  return {
    envelope: result.envelope,
    migratedFrom: result.migratedFrom,
    contentMigratedFrom: result.contentMigratedFrom,
  };
}
