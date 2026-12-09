import { useState } from 'react';
import { CONTENT, type ClassId, type SkillTreeNodeId } from '../../core/content';
import { getSkillPoints, previewRespecSkillTree } from '../../core/skill-tree';
import type { GameState } from '../../core/types';
import { PixelIcon } from '../pixel/PixelIcon';
import type { IconName } from '../pixel/icons';

const BRANCH: Record<string, { label: string; icon: IconName }> = {
  combat: { label: 'Combat', icon: 'iron_sword' },
  survival: { label: 'Survival', icon: 'heart' },
  gathering: { label: 'Gathering', icon: 'iron_pickaxe' },
  production: { label: 'Production', icon: 'hammer' },
  root: { label: 'Root', icon: 'star' },
};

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
        <div className="row-between" style={{ marginTop: 0 }}>
          <strong>Class: {CONTENT.classes[state.character.classId].name}</strong>
          <span className="meta">Unlocks at character Lv 2</span>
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
            Skill points{' '}
            <span className="chip chip-gold">{points.available} free</span>{' '}
            <span className="meta num">
              {points.spent} / {points.total} spent
            </span>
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

        <div className="list" style={{ marginTop: 'var(--space-3)' }}>
        {TREE_NODES.map((nodeId) => {
          const def = CONTENT.skillTree[nodeId];
          const allocated = state.skillTree.allocatedNodeIds.includes(nodeId);
          const parentAllocated =
            def.parentId === null || state.skillTree.allocatedNodeIds.includes(def.parentId);
          const canAlloc = !disabled && !busy && !allocated && parentAllocated && points.available >= def.cost;
          const branch = BRANCH[def.branch] ?? { label: def.branch, icon: 'star' as IconName };
          const lockedBy =
            !allocated && !parentAllocated && def.parentId
              ? `Needs ${CONTENT.skillTree[def.parentId]?.name ?? def.parentId}`
              : null;
          return (
            <div key={nodeId} className="row has-icon" data-active={allocated}>
              <span className={allocated || parentAllocated ? undefined : 'silhouette'}>
                <PixelIcon name={branch.icon} scale={2} />
              </span>
              <div>
                <div className="row-title">{def.name}</div>
                <div className="row-sub">
                  <span className="chip">{branch.label}</span>
                  <span className="chip">{def.cost} pt</span>
                  {lockedBy && <span>{lockedBy}</span>}
                </div>
              </div>
              <div className="row-actions">
                {allocated ? (
                  <span className="chip chip-ok">Learned</span>
                ) : (
                  <button type="button" disabled={!canAlloc} onClick={() => onAllocateNode(nodeId)}>
                    Allocate
                  </button>
                )}
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </section>
  );
}
