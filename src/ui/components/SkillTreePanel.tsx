import { useState } from 'react';
import { CONTENT, type ClassId, type SkillTreeNodeId } from '../../core/content';
import { getSkillPoints, previewRespecSkillTree } from '../../core/skill-tree';
import type { GameState } from '../../core/types';

interface SkillTreePanelProps {
  state: GameState;
  disabled?: boolean;
  onSelectClass: (classId: ClassId) => void;
  onAllocateNode: (nodeId: SkillTreeNodeId) => void;
  onRespec: () => void;
}

const SELECTABLE_CLASSES: readonly ClassId[] = ['warrior', 'artisan', 'gatherer'];
const TREE_NODES: readonly SkillTreeNodeId[] = [
  'combat_atk',
  'combat_arm',
  'surv_hp',
  'surv_hp2',
  'gath_spd',
  'gath_fish',
  'prod_spd',
  'prod_adv',
];

export function SkillTreePanel({
  state,
  disabled = false,
  onSelectClass,
  onAllocateNode,
  onRespec,
}: SkillTreePanelProps) {
  const [showRespecPreview, setShowRespecPreview] = useState(false);
  const points = getSkillPoints(state);
  const respecPreview = previewRespecSkillTree(state);
  const busy = state.activity.status !== 'idle' || state.encounter !== null;

  return (
    <section className="card">
      <h2>Class &amp; Skill Tree</h2>
      <div className="subcard">
        <div className="row-between">
          <strong>Active Class: {CONTENT.classes[state.character.classId].name}</strong>
          <span className="meta">Requires Character Lv 2</span>
        </div>
        <div className="button-row">
          {SELECTABLE_CLASSES.map((classId) => {
            const def = CONTENT.classes[classId];
            const eligible =
              !disabled &&
              !busy &&
              state.character.level >= def.minCharacterLevel &&
              state.character.classId !== classId;
            return (
              <button
                key={classId}
                type="button"
                disabled={!eligible}
                onClick={() => onSelectClass(classId)}
              >
                {def.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="subcard">
        <div className="row-between">
          <strong>
            Skill Points: {points.available} available ({points.spent} / {points.total} spent)
          </strong>
          <button
            type="button"
            disabled={disabled || !respecPreview.eligible}
            onClick={() => setShowRespecPreview((v) => !v)}
          >
            Respec Preview
          </button>
        </div>

        {showRespecPreview && respecPreview.eligible && (
          <div className="banner banner-warn">
            Refund {respecPreview.refundedPoints} pt(s). MaxHP: {respecPreview.statsBefore.maxHp} →{' '}
            {respecPreview.statsAfter.maxHp}, ATK: {respecPreview.statsBefore.attack} →{' '}
            {respecPreview.statsAfter.attack}
            <div className="button-row">
              <button
                type="button"
                className="btn-danger"
                disabled={disabled}
                onClick={() => {
                  onRespec();
                  setShowRespecPreview(false);
                }}
              >
                Confirm Respec
              </button>
              <button type="button" onClick={() => setShowRespecPreview(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {TREE_NODES.map((nodeId) => {
          const def = CONTENT.skillTree[nodeId];
          const allocated = state.skillTree.allocatedNodeIds.includes(nodeId);
          const parentAllocated =
            def.parentId === null || state.skillTree.allocatedNodeIds.includes(def.parentId);
          const canAlloc = !disabled && !busy && !allocated && parentAllocated && points.available >= def.cost;
          return (
            <div key={nodeId} className="row-between" style={{ marginTop: 6 }}>
              <span>
                <strong>{def.name}</strong> ({def.branch}, {def.cost} pt)
              </span>
              {allocated ? (
                <span className="meta">Allocated</span>
              ) : (
                <button type="button" disabled={!canAlloc} onClick={() => onAllocateNode(nodeId)}>
                  Allocate
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
