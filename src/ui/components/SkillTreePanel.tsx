import { useState } from 'react';
import { CONTENT, type ClassId, type SkillTreeNodeId } from '../../core/content';
import { computeStatsForState, type CharacterStats } from '../../core/modifiers';
import { getSkillPoints, previewRespecSkillTree } from '../../core/skill-tree';
import type { GameState } from '../../core/types';
import { PixelIcon } from '../pixel/PixelIcon';
import type { IconName } from '../pixel/icons';

const STAT_LABEL: Array<[keyof CharacterStats, string, 'flat' | 'rate']> = [
  ['maxHp', 'Max HP', 'flat'],
  ['attack', 'ATK', 'flat'],
  ['armor', 'ARM', 'flat'],
  ['miningSpeed', 'Mining speed', 'rate'],
  ['woodcuttingSpeed', 'Woodcutting speed', 'rate'],
  ['fishingSpeed', 'Fishing speed', 'rate'],
  ['productionSpeed', 'Crafting speed', 'rate'],
];

/** What switching to `classId` would change, versus the current build. */
function classDiff(state: GameState, classId: ClassId): string[] {
  const now = computeStatsForState(state);
  const next = computeStatsForState({ ...state, character: { ...state.character, classId } });
  return STAT_LABEL.flatMap(([key, label, kind]) => {
    const delta = next[key] - now[key];
    if (Math.abs(delta) < 1e-9) return [];
    const sign = delta > 0 ? '+' : '−';
    const value = kind === 'rate' ? `${Math.round(Math.abs(delta) * 100)}%` : `${Math.abs(delta)}`;
    return [`${label} ${sign}${value}`];
  });
}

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
  /** Stops the running activity so the class and talents can change. */
  onStopActivity: () => void;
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
  onStopActivity,
}: SkillTreePanelProps) {
  const [showRespecPreview, setShowRespecPreview] = useState(false);
  const points = getSkillPoints(state);
  const respecPreview = previewRespecSkillTree(state);
  const busy = state.activity.status !== 'idle' || state.encounter !== null;

  return (
    <section className="card">
      <h2>Class &amp; Skill Tree</h2>
      {busy && (
        <div className="banner banner-warn" role="status">
          {state.encounter !== null
            ? 'Finish or retreat from the fight to change your class or spend skill points.'
            : 'Stop your current activity to change your class or spend skill points.'}
          {state.encounter === null && (
            <div className="button-row">
              <button type="button" className="btn-danger" disabled={disabled} onClick={onStopActivity}>
                Stop activity
              </button>
            </div>
          )}
        </div>
      )}
      <div className="subcard">
        <div className="row-between" style={{ marginTop: 0 }}>
          <strong>
            Skill points{' '}
            <span className="chip chip-gold">{points.available} free</span>{' '}
            <span className="meta num">
              {points.spent} / {points.total} spent
            </span>
            <span className="meta"> · +1 per character level</span>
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
      <div className="subcard">
        <div className="row-between" style={{ marginTop: 0 }}>
          <strong>Class: {CONTENT.classes[state.character.classId].name}</strong>
          {state.character.level < CONTENT.classes.warrior.minCharacterLevel && (
            <span className="meta">Unlocks at character Lv {CONTENT.classes.warrior.minCharacterLevel}</span>
          )}
        </div>
        <div className="list" style={{ marginTop: 'var(--space-2)' }}>
          {SELECTABLE_CLASSES.map((classId) => {
            const def = CONTENT.classes[classId];
            const isCurrent = state.character.classId === classId;
            const eligible =
              !disabled && !busy && state.character.level >= def.minCharacterLevel && !isCurrent;
            const diff = isCurrent ? [] : classDiff(state, classId);
            return (
              <div key={classId} className="row" data-active={isCurrent}>
                <div>
                  <div className="row-title">{def.name}</div>
                  <div className="row-sub">
                    {isCurrent ? (
                      <span className="chip chip-active">Current class</span>
                    ) : diff.length === 0 ? (
                      <span>No stat change</span>
                    ) : (
                      diff.map((d) => (
                        <span key={d} className={`chip ${d.includes('−') ? 'chip-missing' : 'chip-ok'}`}>
                          {d}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <div className="row-actions">
                  <button type="button" disabled={!eligible} onClick={() => onSelectClass(classId)}>
                    {isCurrent ? 'Selected' : `Switch to ${def.name}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
