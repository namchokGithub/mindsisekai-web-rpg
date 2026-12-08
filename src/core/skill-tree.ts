import { CONTENT, type SkillTreeNodeId } from './content';
import { computeStatsForState, type CharacterStats } from './modifiers';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export interface SkillPointsSummary {
  total: number;
  spent: number;
  available: number;
}

export function getSkillPoints(state: GameState): SkillPointsSummary {
  const total = Math.max(0, state.character.level - 1);
  let spent = 0;
  for (const nodeId of state.skillTree.allocatedNodeIds) {
    spent += CONTENT.skillTree[nodeId]?.cost ?? 0;
  }
  return {
    total,
    spent,
    available: Math.max(0, total - spent),
  };
}

export interface RespecPreview {
  eligible: boolean;
  reason: string | null;
  refundedPoints: number;
  statsBefore: CharacterStats;
  statsAfter: CharacterStats;
}

export function previewRespecSkillTree(state: GameState): RespecPreview {
  const statsBefore = computeStatsForState(state);
  const points = getSkillPoints(state);
  if (state.activity.status !== 'idle' || state.encounter !== null) {
    return {
      eligible: false,
      reason: 'busy',
      refundedPoints: 0,
      statsBefore,
      statsAfter: statsBefore,
    };
  }
  if (points.spent === 0) {
    return {
      eligible: false,
      reason: 'no_nodes_allocated',
      refundedPoints: 0,
      statsBefore,
      statsAfter: statsBefore,
    };
  }
  const cloned = structuredClone(state);
  cloned.skillTree.allocatedNodeIds = ['root'];
  const statsAfter = computeStatsForState(cloned);
  return {
    eligible: true,
    reason: null,
    refundedPoints: points.spent,
    statsBefore,
    statsAfter,
  };
}

export function allocateSkillNode(
  draft: GameState,
  nodeId: SkillTreeNodeId,
  nowMs: number
): DomainEvent[] {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    reject('busy', 'cannot allocate skill nodes while an activity or encounter is active or paused');
  }
  const def = CONTENT.skillTree[nodeId];
  if (!def) {
    reject('unknown_target', `unknown skill tree node "${String(nodeId)}"`);
  }
  if (draft.skillTree.allocatedNodeIds.includes(nodeId)) {
    reject('requirement_not_met', `skill node "${nodeId}" is already allocated`);
  }
  if (def.parentId !== null && !draft.skillTree.allocatedNodeIds.includes(def.parentId)) {
    reject('requirement_not_met', `skill node "${nodeId}" requires parent "${def.parentId}"`);
  }

  const points = getSkillPoints(draft);
  if (points.available < def.cost) {
    reject(
      'requirement_not_met',
      `need ${def.cost} skill point(s), only ${points.available} available`
    );
  }

  draft.skillTree.allocatedNodeIds.push(nodeId);
  const stats = computeStatsForState(draft);
  draft.character.currentHp = Math.min(draft.character.currentHp, stats.maxHp);

  return [{ type: 'SKILL_NODE_ALLOCATED', nodeId, timestampMs: nowMs }];
}

export function respecSkillTree(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    reject('busy', 'cannot respec skill tree while an activity or encounter is active or paused');
  }
  const points = getSkillPoints(draft);
  if (points.spent === 0) {
    reject('requirement_not_met', 'no skill points allocated to respec');
  }

  draft.skillTree.allocatedNodeIds = ['root'];
  const stats = computeStatsForState(draft);
  draft.character.currentHp = Math.min(draft.character.currentHp, stats.maxHp);

  return [{ type: 'SKILL_TREE_RESPECED', refundedPoints: points.spent, timestampMs: nowMs }];
}
