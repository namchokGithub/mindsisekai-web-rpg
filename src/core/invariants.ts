import { P0_DEFINITIONS } from './definitions';
import type { GameState } from './types';

function assertNonNegativeInteger(value: unknown, field: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`Invariant violation: ${field} must be a non-negative integer`);
  }
}

export function assertStateInvariants(state: GameState): void {
  if (!state || typeof state !== 'object') {
    throw new Error('Invariant violation: state must be an object');
  }
  if (state.schemaVersion !== P0_DEFINITIONS.schemaVersion) {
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
  if (state.character.originId !== P0_DEFINITIONS.originId) {
    throw new Error('Invariant violation: invalid P0 character.originId');
  }
  assertNonNegativeInteger(state.character.level, 'character.level');
  if (
    state.character.level < 1 ||
    state.character.level > P0_DEFINITIONS.characterLevelThresholds.length + 1
  ) {
    throw new Error('Invariant violation: character.level out of bounds');
  }
  assertNonNegativeInteger(state.character.exp, 'character.exp');

  if (!state.skills || !state.skills.mining) {
    throw new Error('Invariant violation: skills.mining must exist');
  }
  assertNonNegativeInteger(state.skills.mining.level, 'skills.mining.level');
  if (
    state.skills.mining.level < 1 ||
    state.skills.mining.level > P0_DEFINITIONS.miningLevelThresholds.length + 1
  ) {
    throw new Error('Invariant violation: skills.mining.level out of bounds');
  }
  assertNonNegativeInteger(state.skills.mining.exp, 'skills.mining.exp');

  if (!state.inventory || !Array.isArray(state.inventory.slots)) {
    throw new Error('Invariant violation: inventory.slots must be an array');
  }
  if (state.inventory.slots.length !== P0_DEFINITIONS.inventorySlotCount) {
    throw new Error(
      `Invariant violation: inventory must have exactly ${P0_DEFINITIONS.inventorySlotCount} slots`
    );
  }
  for (let i = 0; i < state.inventory.slots.length; i += 1) {
    const slot = state.inventory.slots[i];
    if (slot === null) {
      continue;
    }
    if (!slot || typeof slot.itemId !== 'string' || slot.itemId.trim().length === 0) {
      throw new Error(`Invariant violation: inventory slot ${i} has invalid itemId`);
    }
    if (
      !Number.isInteger(slot.quantity) ||
      slot.quantity < 1 ||
      slot.quantity > P0_DEFINITIONS.inventoryStackLimit
    ) {
      throw new Error(
        `Invariant violation: inventory slot ${i} stack quantity must be between 1 and ${P0_DEFINITIONS.inventoryStackLimit}`
      );
    }
  }

  if (!state.miningNode) {
    throw new Error('Invariant violation: miningNode must exist');
  }
  assertNonNegativeInteger(state.miningNode.charges, 'miningNode.charges');
  if (state.miningNode.charges > P0_DEFINITIONS.nodeMaxCharges) {
    throw new Error(
      `Invariant violation: miningNode.charges cannot exceed ${P0_DEFINITIONS.nodeMaxCharges}`
    );
  }
  assertNonNegativeInteger(state.miningNode.respawnRemainingMs, 'miningNode.respawnRemainingMs');
  if (state.miningNode.charges === 0 && state.miningNode.respawnRemainingMs === 0) {
    throw new Error('Invariant violation: depleted miningNode must have positive respawnRemainingMs');
  }
  if (state.miningNode.charges > 0 && state.miningNode.respawnRemainingMs > 0) {
    throw new Error('Invariant violation: non-depleted miningNode cannot have respawnRemainingMs');
  }

  if (!state.activity) {
    throw new Error('Invariant violation: activity must exist');
  }
  assertNonNegativeInteger(state.activity.elapsedMs, 'activity.elapsedMs');
  if (state.activity.status === 'idle') {
    if (state.activity.actionId !== null || state.activity.elapsedMs !== 0) {
      throw new Error('Invariant violation: idle activity must have null actionId and 0 elapsedMs');
    }
  } else if (state.activity.status === 'running' || state.activity.status === 'paused') {
    if (typeof state.activity.actionId !== 'string' || state.activity.actionId.trim().length === 0) {
      throw new Error('Invariant violation: active/paused activity must have a non-empty actionId');
    }
  } else {
    throw new Error(`Invariant violation: unknown activity status ${String(state.activity.status)}`);
  }

  if (!Array.isArray(state.completedActionIds)) {
    throw new Error('Invariant violation: completedActionIds must be an array');
  }
}
