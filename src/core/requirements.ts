import { CONTENT, RULES, type EnemyId, type NodeId, type RecipeId } from './content';
import { canApplyItemDelta, countItem } from './inventory';
import type { GameState } from './types';

export type RejectionCode =
  | 'busy'
  | 'pending_loot_unclaimed'
  | 'inventory_full'
  | 'node_depleted'
  | 'missing_inputs'
  | 'unknown_target'
  | 'duplicate_action'
  | 'invalid_slot'
  | 'requirement_not_met';

export function reject(code: RejectionCode, message: string): never {
  throw new Error(`${code}: ${message}`);
}

export function assertCanStartRewardActivity(
  state: GameState,
  options?: { allowDuringDungeon?: boolean }
): void {
  if (state.pendingLoot !== null && state.pendingLoot.entries.length > 0) {
    reject('pending_loot_unclaimed', 'claim or discard pending loot before starting a new activity');
  }
  if (
    state.activity.status !== 'idle' ||
    state.encounter !== null ||
    (!options?.allowDuringDungeon && state.dungeon !== null)
  ) {
    reject('busy', 'another activity, encounter, or dungeon run is already active or paused');
  }
}

export type StartIntent =
  | { kind: 'gather'; nodeId: NodeId }
  | { kind: 'craft'; recipeId: RecipeId }
  | { kind: 'encounter'; enemyId: EnemyId };

export function explainStartBlock(state: GameState, intent: StartIntent): RejectionCode | null {
  if (state.pendingLoot !== null && state.pendingLoot.entries.length > 0) {
    return 'pending_loot_unclaimed';
  }
  if (state.activity.status !== 'idle' || state.encounter !== null || state.dungeon !== null) {
    return 'busy';
  }

  if (intent.kind === 'gather') {
    const def = CONTENT.nodes[intent.nodeId];
    const node = state.nodes[intent.nodeId];
    if (!def || !node) return 'unknown_target';
    if (node.charges < RULES.nodeChargeCost) return 'node_depleted';
    if (!canApplyItemDelta(state.inventory, [], [def.output])) return 'inventory_full';
    return null;
  }

  if (intent.kind === 'craft') {
    const def = CONTENT.recipes[intent.recipeId];
    if (!def) return 'unknown_target';
    for (const input of def.inputs) {
      if (countItem(state.inventory, input.itemId) < input.quantity) {
        return 'missing_inputs';
      }
    }
    if (!canApplyItemDelta(state.inventory, def.inputs, [def.output])) {
      return 'inventory_full';
    }
    return null;
  }

  const enemy = CONTENT.enemies[intent.enemyId];
  if (!enemy) return 'unknown_target';
  return null;
}
