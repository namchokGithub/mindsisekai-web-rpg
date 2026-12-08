import {
  CONTENT,
  RULES,
  type CombatSkillId,
  type EquipSlot,
  type ItemId,
  type NodeId,
  type SkillTrack,
} from './content';
import { computeCharacterStats } from './modifiers';
import type { GameState } from './types';

function assertNonNegativeInteger(value: unknown, field: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`Invariant violation: ${field} must be a non-negative integer`);
  }
}

const SKILL_TRACKS: readonly SkillTrack[] = [
  'mining',
  'woodcutting',
  'smithing',
  'crafting',
  'combat',
];
const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'pickaxe', 'axe'];
const NODE_IDS: readonly NodeId[] = ['starter_ore_vein', 'starter_oak_tree'];
const COMBAT_SKILLS: readonly CombatSkillId[] = ['basic_attack', 'slash', 'guard'];

export function assertStateInvariants(state: GameState): void {
  if (!state || typeof state !== 'object') {
    throw new Error('Invariant violation: state must be an object');
  }
  if (state.schemaVersion !== RULES.schemaVersion) {
    throw new Error(`Invariant violation: unsupported schemaVersion ${String(state.schemaVersion)}`);
  }
  if (typeof state.saveId !== 'string' || state.saveId.trim().length === 0) {
    throw new Error('Invariant violation: saveId must be non-empty');
  }
  assertNonNegativeInteger(state.revision, 'revision');
  assertNonNegativeInteger(state.createdAtMs, 'createdAtMs');
  assertNonNegativeInteger(state.lastUpdatedAtMs, 'lastUpdatedAtMs');

  if (!state.character || typeof state.character.name !== 'string' || state.character.name.trim().length === 0) {
    throw new Error('Invariant violation: character.name must be non-empty');
  }
  if (state.character.originId !== RULES.originId) {
    throw new Error('Invariant violation: invalid character.originId');
  }
  assertNonNegativeInteger(state.character.level, 'character.level');
  if (state.character.level < 1 || state.character.level > RULES.levelCap) {
    throw new Error('Invariant violation: character.level out of bounds');
  }
  assertNonNegativeInteger(state.character.exp, 'character.exp');

  if (!state.skills) {
    throw new Error('Invariant violation: skills must exist');
  }
  for (const track of SKILL_TRACKS) {
    const t = state.skills[track];
    if (!t) {
      throw new Error(`Invariant violation: skills.${track} must exist`);
    }
    assertNonNegativeInteger(t.level, `skills.${track}.level`);
    if (t.level < 1 || t.level > RULES.levelCap) {
      throw new Error(`Invariant violation: skills.${track}.level out of bounds`);
    }
    assertNonNegativeInteger(t.exp, `skills.${track}.exp`);
  }

  // Equipment & uniqueness tracking
  const seenInstanceIds = new Set<string>();
  const equippedItemIds: ItemId[] = [];
  if (!state.equipment) {
    throw new Error('Invariant violation: equipment must exist');
  }
  for (const slotName of EQUIP_SLOTS) {
    const eq = state.equipment[slotName];
    if (eq === null) continue;
    if (!eq || eq.kind !== 'equipment') {
      throw new Error(`Invariant violation: equipment.${slotName} must be an equipment instance`);
    }
    const def = CONTENT.items[eq.itemId];
    if (!def || def.kind !== 'equipment' || def.equipSlot !== slotName) {
      throw new Error(`Invariant violation: equipment.${slotName} holds mismatched item "${eq.itemId}"`);
    }
    if (typeof eq.instanceId !== 'string' || eq.instanceId.trim().length === 0) {
      throw new Error(`Invariant violation: equipment.${slotName} missing instanceId`);
    }
    if (seenInstanceIds.has(eq.instanceId)) {
      throw new Error(`Invariant violation: duplicate equipment instanceId "${eq.instanceId}"`);
    }
    seenInstanceIds.add(eq.instanceId);
    equippedItemIds.push(eq.itemId);
  }

  // Character HP bounds
  const stats = computeCharacterStats(state.character.level, equippedItemIds);
  assertNonNegativeInteger(state.character.currentHp, 'character.currentHp');
  if (state.character.currentHp < 1 || state.character.currentHp > stats.maxHp) {
    throw new Error('Invariant violation: character.currentHp must be between 1 and maxHp');
  }

  // Inventory
  if (!state.inventory || !Array.isArray(state.inventory.slots)) {
    throw new Error('Invariant violation: inventory.slots must be an array');
  }
  if (state.inventory.slots.length !== RULES.inventorySlotCount) {
    throw new Error(
      `Invariant violation: inventory must have exactly ${RULES.inventorySlotCount} slots`
    );
  }
  for (let i = 0; i < state.inventory.slots.length; i += 1) {
    const slot = state.inventory.slots[i];
    if (slot === null) continue;
    if (!slot || typeof slot !== 'object') {
      throw new Error(`Invariant violation: inventory slot ${i} is invalid`);
    }
    const def = CONTENT.items[slot.itemId];
    if (!def) {
      throw new Error(`Invariant violation: inventory slot ${i} has unknown itemId "${String(slot.itemId)}"`);
    }
    if (slot.kind === 'stack') {
      if (def.kind !== 'material') {
        throw new Error(`Invariant violation: inventory slot ${i} stack holds non-material "${slot.itemId}"`);
      }
      if (
        !Number.isInteger(slot.quantity) ||
        slot.quantity < 1 ||
        slot.quantity > RULES.materialStackLimit
      ) {
        throw new Error(
          `Invariant violation: inventory slot ${i} stack quantity must be between 1 and ${RULES.materialStackLimit}`
        );
      }
    } else if (slot.kind === 'equipment') {
      if (def.kind !== 'equipment') {
        throw new Error(`Invariant violation: inventory slot ${i} equipment holds non-equipment "${slot.itemId}"`);
      }
      if (typeof slot.instanceId !== 'string' || slot.instanceId.trim().length === 0) {
        throw new Error(`Invariant violation: inventory slot ${i} equipment missing instanceId`);
      }
      if (seenInstanceIds.has(slot.instanceId)) {
        throw new Error(`Invariant violation: duplicate equipment instanceId "${slot.instanceId}"`);
      }
      seenInstanceIds.add(slot.instanceId);
    } else {
      throw new Error(`Invariant violation: inventory slot ${i} has unknown kind`);
    }
  }

  // Nodes
  if (!state.nodes) {
    throw new Error('Invariant violation: nodes must exist');
  }
  for (const nodeId of NODE_IDS) {
    const node = state.nodes[nodeId];
    const def = CONTENT.nodes[nodeId];
    if (!node) {
      throw new Error(`Invariant violation: nodes.${nodeId} must exist`);
    }
    assertNonNegativeInteger(node.charges, `nodes.${nodeId}.charges`);
    if (node.charges > def.maxCharges) {
      throw new Error(`Invariant violation: nodes.${nodeId}.charges cannot exceed ${def.maxCharges}`);
    }
    assertNonNegativeInteger(node.respawnRemainingMs, `nodes.${nodeId}.respawnRemainingMs`);
    if (node.charges === 0 && node.respawnRemainingMs === 0) {
      throw new Error(`Invariant violation: depleted node ${nodeId} must have positive respawnRemainingMs`);
    }
    if (node.charges > 0 && node.respawnRemainingMs > 0) {
      throw new Error(`Invariant violation: non-depleted node ${nodeId} cannot have respawnRemainingMs`);
    }
  }

  // Activity
  if (!state.activity) {
    throw new Error('Invariant violation: activity must exist');
  }
  assertNonNegativeInteger(state.activity.elapsedMs, 'activity.elapsedMs');
  assertNonNegativeInteger(state.activity.durationMs, 'activity.durationMs');
  assertNonNegativeInteger(state.activity.cycleIndex, 'activity.cycleIndex');
  if (state.activity.repeat !== 'once' && state.activity.repeat !== 'repeat_until_stop') {
    throw new Error('Invariant violation: activity.repeat is invalid');
  }
  if (state.activity.status === 'idle') {
    if (
      state.activity.actionId !== null ||
      state.activity.kind !== null ||
      state.activity.targetId !== null ||
      state.activity.elapsedMs !== 0 ||
      state.activity.durationMs !== 0
    ) {
      throw new Error('Invariant violation: idle activity must have cleared fields');
    }
  } else if (state.activity.status === 'running' || state.activity.status === 'paused') {
    if (typeof state.activity.actionId !== 'string' || state.activity.actionId.trim().length === 0) {
      throw new Error('Invariant violation: active/paused activity must have a non-empty actionId');
    }
    if (state.activity.kind === 'gather') {
      if (!state.activity.targetId || !(state.activity.targetId in CONTENT.nodes)) {
        throw new Error(
          `Invariant violation: invalid gather activity targetId "${String(state.activity.targetId)}"`
        );
      }
    } else if (state.activity.kind === 'craft') {
      if (!state.activity.targetId || !(state.activity.targetId in CONTENT.recipes)) {
        throw new Error(
          `Invariant violation: invalid craft activity targetId "${String(state.activity.targetId)}"`
        );
      }
    } else {
      throw new Error('Invariant violation: active/paused activity must have a valid kind');
    }
    if (state.activity.durationMs < RULES.minActionDurationMs) {
      throw new Error(
        `Invariant violation: active/paused activity durationMs must be >= ${RULES.minActionDurationMs}`
      );
    }
    if (state.activity.elapsedMs > state.activity.durationMs) {
      throw new Error('Invariant violation: activity.elapsedMs cannot exceed durationMs');
    }
  } else {
    throw new Error(`Invariant violation: unknown activity status ${String(state.activity.status)}`);
  }

  // Mutual exclusion: activity non-idle vs encounter
  if (state.activity.status !== 'idle' && state.encounter !== null) {
    throw new Error('Invariant violation: cannot have both an active/paused activity and an encounter');
  }

  // Encounter
  if (state.encounter !== null) {
    const enc = state.encounter;
    if (typeof enc.encounterId !== 'string' || enc.encounterId.trim().length === 0) {
      throw new Error('Invariant violation: encounter.encounterId must be non-empty');
    }
    const enemyDef = CONTENT.enemies[enc.enemyId];
    if (!enemyDef) {
      throw new Error(`Invariant violation: encounter unknown enemyId "${String(enc.enemyId)}"`);
    }
    if (enc.status !== 'running' && enc.status !== 'paused') {
      throw new Error(`Invariant violation: encounter invalid status "${String(enc.status)}"`);
    }
    assertNonNegativeInteger(enc.enemyHp, 'encounter.enemyHp');
    if (enc.enemyHp < 1 || enc.enemyHp > enemyDef.maxHp) {
      throw new Error('Invariant violation: encounter.enemyHp out of bounds');
    }
    if (
      !enc.enemyAction ||
      (enc.enemyAction.skillId !== 'enemy_attack' && enc.enemyAction.skillId !== 'shell_bash')
    ) {
      throw new Error('Invariant violation: encounter.enemyAction is invalid');
    }
    assertNonNegativeInteger(enc.enemyAction.remainingMs, 'encounter.enemyAction.remainingMs');
    if (enc.playerAction !== null) {
      if (!enc.playerAction || !(enc.playerAction.skillId in CONTENT.combatSkills)) {
        throw new Error('Invariant violation: encounter.playerAction is invalid');
      }
      assertNonNegativeInteger(enc.playerAction.remainingMs, 'encounter.playerAction.remainingMs');
    }
    assertNonNegativeInteger(enc.enemyCooldownMs, 'encounter.enemyCooldownMs');
    assertNonNegativeInteger(enc.guardedRemainingMs, 'encounter.guardedRemainingMs');
  }

  // Cooldowns
  if (!state.cooldowns) {
    throw new Error('Invariant violation: cooldowns must exist');
  }
  for (const skillId of COMBAT_SKILLS) {
    assertNonNegativeInteger(state.cooldowns[skillId], `cooldowns.${skillId}`);
  }

  // Pending Loot
  if (state.pendingLoot !== null) {
    if (!Array.isArray(state.pendingLoot.entries) || state.pendingLoot.entries.length === 0) {
      throw new Error('Invariant violation: pendingLoot.entries must be a non-empty array');
    }
    if (state.pendingLoot.entries.length > RULES.pendingLootMaxEntries) {
      throw new Error(
        `Invariant violation: pendingLoot.entries cannot exceed ${RULES.pendingLootMaxEntries}`
      );
    }
    const seenEntryIds = new Set<string>();
    for (const entry of state.pendingLoot.entries) {
      if (!CONTENT.items[entry.itemId]) {
        throw new Error(`Invariant violation: pendingLoot entry unknown item "${String(entry.itemId)}"`);
      }
      if (!Number.isInteger(entry.quantity) || entry.quantity < 1) {
        throw new Error('Invariant violation: pendingLoot entry quantity must be positive integer');
      }
      if (seenEntryIds.has(entry.entryId)) {
        throw new Error(`Invariant violation: duplicate pendingLoot entryId "${entry.entryId}"`);
      }
      seenEntryIds.add(entry.entryId);
    }
  }

  // RNG
  if (
    !state.rng ||
    state.rng.algorithm !== 'mulberry32' ||
    state.rng.version !== 1 ||
    !Number.isInteger(state.rng.state) ||
    state.rng.state < 0 ||
    state.rng.state > 0xffffffff
  ) {
    throw new Error('Invariant violation: rng must be a valid mulberry32 uint32 state');
  }

  assertNonNegativeInteger(state.nextInstanceSeq, 'nextInstanceSeq');
  if (state.nextInstanceSeq < 1) {
    throw new Error('Invariant violation: nextInstanceSeq must be >= 1');
  }

  if (!Array.isArray(state.completedActionIds)) {
    throw new Error('Invariant violation: completedActionIds must be an array');
  }

  // P2 fields
  if (!state.simulationCursor) {
    throw new Error('Invariant violation: simulationCursor must exist');
  }
  assertNonNegativeInteger(state.simulationCursor.wallMs, 'simulationCursor.wallMs');

  if (typeof state.offlineConsent !== 'boolean') {
    throw new Error('Invariant violation: offlineConsent must be boolean');
  }

  if (!state.queue || !Array.isArray(state.queue.entries)) {
    throw new Error('Invariant violation: queue must exist');
  }
  if (typeof state.queue.offlineAllowed !== 'boolean') {
    throw new Error('Invariant violation: queue.offlineAllowed must be boolean');
  }
  if (state.queue.entries.length > RULES.queueMaxEntries) {
    throw new Error(`Invariant violation: queue cannot exceed ${RULES.queueMaxEntries} entries`);
  }
  const seenQueueIds = new Set<string>();
  for (const entry of state.queue.entries) {
    if (!entry || typeof entry.entryId !== 'string' || entry.entryId.trim().length === 0) {
      throw new Error('Invariant violation: queue entryId must be non-empty');
    }
    if (seenQueueIds.has(entry.entryId)) {
      throw new Error(`Invariant violation: duplicate queue entryId "${entry.entryId}"`);
    }
    seenQueueIds.add(entry.entryId);
    if (entry.kind !== 'gather' && entry.kind !== 'craft') {
      throw new Error(`Invariant violation: invalid queue entry kind "${String(entry.kind)}"`);
    }
    if (entry.repeat !== 'once' && entry.repeat !== 'repeat_until_stop') {
      throw new Error(`Invariant violation: invalid queue entry repeat "${String(entry.repeat)}"`);
    }
    if (typeof entry.offlineAllowed !== 'boolean') {
      throw new Error('Invariant violation: queue entry offlineAllowed must be boolean');
    }
    if (entry.kind === 'gather' && !(entry.targetId in CONTENT.nodes)) {
      throw new Error(`Invariant violation: invalid queue gather target "${String(entry.targetId)}"`);
    }
    if (entry.kind === 'craft' && !(entry.targetId in CONTENT.recipes)) {
      throw new Error(`Invariant violation: invalid queue craft target "${String(entry.targetId)}"`);
    }
  }

  if (state.reconciliation !== null) {
    if (
      typeof state.reconciliation.id !== 'string' ||
      state.reconciliation.id.trim().length === 0
    ) {
      throw new Error('Invariant violation: reconciliation.id must be non-empty');
    }
    assertNonNegativeInteger(state.reconciliation.targetWallMs, 'reconciliation.targetWallMs');
    assertNonNegativeInteger(state.reconciliation.eligibleEndMs, 'reconciliation.eligibleEndMs');
    assertNonNegativeInteger(state.reconciliation.processedMs, 'reconciliation.processedMs');
  }

  if (!state.autoCombat || !state.autoCombat.stopRules) {
    throw new Error('Invariant violation: autoCombat must exist');
  }
  if (
    typeof state.autoCombat.stopRules.minHpRatio !== 'number' ||
    state.autoCombat.stopRules.minHpRatio < 0 ||
    state.autoCombat.stopRules.minHpRatio > 1
  ) {
    throw new Error('Invariant violation: autoCombat.stopRules.minHpRatio must be in [0, 1]');
  }
  assertNonNegativeInteger(state.autoCombat.killsCompleted, 'autoCombat.killsCompleted');
}
