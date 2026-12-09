import { CONTENT, RULES } from './content';
import type { GameState, InventoryState } from './types';

/** One content migration step: renames/removes content IDs inside a parsed v7 state. */
export interface ContentMigrationStep {
  from: number;
  to: number;
  apply(state: GameState): void;
}

/** Registered content migrations, ordered by `from`. Add a step whenever content IDs change. */
export const CONTENT_MIGRATIONS: readonly ContentMigrationStep[] = [];

export function applyContentMigrations(
  state: GameState,
  fromVersion: number,
  steps: readonly ContentMigrationStep[] = CONTENT_MIGRATIONS
): void {
  let version = fromVersion;
  while (version < RULES.contentVersion) {
    const step = steps.find((s) => s.from === version);
    if (!step || step.to <= version) {
      throw new Error(`missing content migration from contentVersion ${version}`);
    }
    step.apply(state);
    version = step.to;
  }
}

function has(table: object, id: unknown): boolean {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(table, id);
}

function checkInventory(errors: string[], path: string, inventory: InventoryState | undefined): void {
  inventory?.slots.forEach((slot, i) => {
    if (!slot) return;
    if (!has(CONTENT.items, slot.itemId)) errors.push(`${path}[${i}]: ${String(slot.itemId)}`);
    if (slot.kind === 'equipment' && slot.affixId != null && !has(CONTENT.affixes, slot.affixId)) {
      errors.push(`${path}[${i}].affixId: ${String(slot.affixId)}`);
    }
  });
}

/** Returns `"<path>: <id>"` for every content ID in state that the current registry does not define. */
export function validateStateContentRefs(state: GameState): string[] {
  const errors: string[] = [];
  const check = (path: string, table: object, id: unknown) => {
    if (!has(table, id)) errors.push(`${path}: ${String(id)}`);
  };

  check('character.originId', CONTENT.origins, state.character.originId);
  check('character.classId', CONTENT.classes, state.character.classId);
  state.skillTree.allocatedNodeIds.forEach((id, i) => check(`skillTree.allocatedNodeIds[${i}]`, CONTENT.skillTree, id));

  checkInventory(errors, 'inventory.slots', state.inventory);
  checkInventory(errors, 'home.storage.slots', state.home.storage);
  for (const [slot, inst] of Object.entries(state.equipment)) {
    if (!inst) continue;
    check(`equipment.${slot}`, CONTENT.items, inst.itemId);
    if (inst.affixId != null) check(`equipment.${slot}.affixId`, CONTENT.affixes, inst.affixId);
  }
  state.home.plots.forEach((plot, i) => {
    if (plot.cropId !== null) check(`home.plots[${i}].cropId`, CONTENT.items, plot.cropId);
  });
  state.pendingLoot?.entries.forEach((entry, i) => check(`pendingLoot.entries[${i}]`, CONTENT.items, entry.itemId));

  for (const nodeId of Object.keys(state.nodes)) check('nodes', CONTENT.nodes, nodeId);
  for (const skillId of Object.keys(state.cooldowns)) check('cooldowns', CONTENT.combatSkills, skillId);

  const activity = state.activity;
  if (activity.targetId !== null) {
    if (activity.kind === 'gather') check('activity.targetId', CONTENT.nodes, activity.targetId);
    if (activity.kind === 'craft') check('activity.targetId', CONTENT.recipes, activity.targetId);
  }
  if (state.encounter) check('encounter.enemyId', CONTENT.enemies, state.encounter.enemyId);
  if (state.dungeon) check('dungeon.dungeonId', CONTENT.dungeons, state.dungeon.dungeonId);
  state.queue.entries.forEach((entry, i) =>
    check(`queue.entries[${i}].targetId`, entry.kind === 'gather' ? CONTENT.nodes : CONTENT.recipes, entry.targetId)
  );

  check('world.currentAreaId', CONTENT.areas, state.world.currentAreaId);
  state.world.discoveredAreaIds.forEach((id, i) => check(`world.discoveredAreaIds[${i}]`, CONTENT.areas, id));
  for (const questId of Object.keys(state.quests)) check('quests', CONTENT.quests, questId);

  for (const enemyId of Object.keys(state.records.bestiary)) check('records.bestiary', CONTENT.enemies, enemyId);
  state.records.collection.forEach((id, i) => check(`records.collection[${i}]`, CONTENT.items, id));
  state.records.achievements.forEach((id, i) => check(`records.achievements[${i}]`, CONTENT.achievements, id));
  state.records.lifetimeClaimedAchievements.forEach((id, i) =>
    check(`records.lifetimeClaimedAchievements[${i}]`, CONTENT.achievements, id)
  );
  state.rebirth.history.forEach((entry, i) => check(`rebirth.history[${i}].originId`, CONTENT.origins, entry.originId));

  return errors;
}
