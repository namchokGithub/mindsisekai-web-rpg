import { useState } from 'react';
import { CONTENT, type ClassId, type SkillTreeNodeId } from '../../core/content';
import { computeStatsForState, type CharacterStats } from '../../core/modifiers';
import { getSkillPoints, previewRespecSkillTree } from '../../core/skill-tree';
import type { GameState } from '../../core/types';
import { playerArtId } from '../art/art';
import { ArtImage } from '../art/ArtImage';
import { modifierText, STAT_TEXT, statChangeText } from '../labels';
import { PixelIcon } from '../pixel/PixelIcon';
import type { IconName } from '../pixel/icons';

const STAT_KINDS = [
  ['maxHp', 'flat'],
  ['attack', 'flat'],
  ['armor', 'flat'],
  ['miningSpeed', 'rate'],
  ['woodcuttingSpeed', 'rate'],
  ['fishingSpeed', 'rate'],
  ['productionSpeed', 'rate'],
] as const;

type StatEntry = (typeof STAT_KINDS)[number];

function changedStats(before: CharacterStats, after: CharacterStats): StatEntry[] {
  return STAT_KINDS.filter(([key]) => Math.abs(after[key] - before[key]) >= 1e-9);
}

/** Every stat that changes, as "ATK 14 → 17". The numbers come from the core stat engine. */
function StatPreview({ before, after }: { before: CharacterStats; after: CharacterStats }) {
  const show = (stats: CharacterStats, [key, kind]: StatEntry) =>
    kind === 'rate' ? `×${stats[key].toFixed(2)}` : String(stats[key]);
  return (
    <span className="stat-preview num">
      {changedStats(before, after).map((entry) => (
        <span key={entry[0]}>
          {STAT_TEXT[entry[0]]} {show(before, entry)} → <strong>{show(after, entry)}</strong>
        </span>
      ))}
    </span>
  );
}

const BRANCHES: ReadonlyArray<{ label: string; icon: IconName; nodes: readonly SkillTreeNodeId[] }> = [
  { label: 'Combat', icon: 'iron_sword', nodes: ['combat_atk', 'combat_arm'] },
  { label: 'Survival', icon: 'heart', nodes: ['surv_hp', 'surv_hp2'] },
  { label: 'Gathering', icon: 'iron_pickaxe', nodes: ['gath_spd', 'gath_fish'] },
  { label: 'Production', icon: 'hammer', nodes: ['prod_spd', 'prod_adv'] },
];

const SELECTABLE_CLASSES: readonly ClassId[] = ['warrior', 'artisan', 'gatherer'];

interface SkillTreePanelProps {
  state: GameState;
  disabled?: boolean;
  onSelectClass: (classId: ClassId) => void;
  onAllocateNode: (nodeId: SkillTreeNodeId) => void;
  onRespec: () => void;
  /** Stops the running activity so the class and talents can change. */
  onStopActivity: () => void;
}

export function SkillTreePanel({
  state,
  disabled = false,
  onSelectClass,
  onAllocateNode,
  onRespec,
  onStopActivity,
}: SkillTreePanelProps) {
  const busy = state.activity.status !== 'idle' || state.encounter !== null;
  return (
    <>
      {busy && (
        <div className="banner banner-warn" role="status">
          {state.encounter !== null
            ? 'Finish or retreat from the fight to change your class or spend talent points.'
            : 'Stop your current activity to change your class or spend talent points.'}
          {state.encounter === null && (
            <div className="button-row">
              <button type="button" className="btn-danger" disabled={disabled} onClick={onStopActivity}>
                Stop activity
              </button>
            </div>
          )}
        </div>
      )}
      <ClassPicker state={state} locked={disabled || busy} onSelectClass={onSelectClass} />
      <TalentTree state={state} locked={disabled || busy} onAllocateNode={onAllocateNode} onRespec={onRespec} />
    </>
  );
}

function ClassPicker({
  state,
  locked,
  onSelectClass,
}: {
  state: GameState;
  locked: boolean;
  onSelectClass: (classId: ClassId) => void;
}) {
  const { character } = state;
  const now = computeStatsForState(state);
  return (
    <section className="card">
      <h2>Class</h2>
      <div className="class-grid">
        {SELECTABLE_CLASSES.map((classId) => {
          const def = CONTENT.classes[classId];
          const current = character.classId === classId;
          const levelLocked = character.level < def.minCharacterLevel;
          // Compared with the class worn now, so switching never hides what is lost.
          const next = computeStatsForState({ ...state, character: { ...character, classId } });
          const effects = current
            ? def.modifiers.map((mod) => ({ text: modifierText(mod), loss: false }))
            : changedStats(now, next).map(([key, kind]) => ({
                text: statChangeText(key, next[key] - now[key], kind),
                loss: next[key] < now[key],
              }));
          return (
            <article key={classId} className="class-card" data-active={current} aria-labelledby={`class-${classId}`}>
              <ArtImage kind="actors" id={playerArtId(character.originId, classId)} fallbackIcon="star" size={72} />
              <div className="class-card-main">
                <h3 className="action-card-title" id={`class-${classId}`}>
                  {def.name}
                </h3>
                <ul className="class-effects num">
                  {effects.map((e) => (
                    <li key={e.text} data-loss={e.loss}>
                      {e.text}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="class-card-action">
                {current ? (
                  <span className="chip chip-active">Current class</span>
                ) : levelLocked ? (
                  <span className="reason">Requires character Lv {def.minCharacterLevel}</span>
                ) : (
                  <button type="button" disabled={locked} onClick={() => onSelectClass(classId)}>
                    {character.classId === 'unclassified' ? 'Choose' : 'Switch to'} {def.name}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function TalentTree({
  state,
  locked,
  onAllocateNode,
  onRespec,
}: {
  state: GameState;
  locked: boolean;
  onAllocateNode: (nodeId: SkillTreeNodeId) => void;
  onRespec: () => void;
}) {
  const points = getSkillPoints(state);
  const learned = state.skillTree.allocatedNodeIds;
  const isOpen = (id: SkillTreeNodeId) => {
    const { parentId } = CONTENT.skillTree[id];
    return parentId === null || learned.includes(parentId);
  };
  const [selected, setSelected] = useState<SkillTreeNodeId>(
    () => BRANCHES.flatMap((b) => b.nodes).find((id) => !learned.includes(id) && isOpen(id)) ?? 'combat_atk'
  );
  const [confirmRespec, setConfirmRespec] = useState(false);
  const respec = previewRespecSkillTree(state);

  const def = CONTENT.skillTree[selected];
  const isLearned = learned.includes(selected);
  const before = computeStatsForState(state);
  const after = isLearned
    ? before
    : computeStatsForState({ ...state, skillTree: { ...state.skillTree, allocatedNodeIds: [...learned, selected] } });
  const missingPoints = def.cost - points.available;
  const blocked = isLearned
    ? null
    : !isOpen(selected) && def.parentId
      ? `Needs ${CONTENT.skillTree[def.parentId].name}`
      : missingPoints > 0
        ? `Needs ${missingPoints} more point${missingPoints > 1 ? 's' : ''}`
        : null;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Talents</h2>
        <span className={`chip num${points.available > 0 ? ' chip-gold' : ''}`}>
          {points.available} of {points.total} points free
        </span>
        <button type="button" className="btn-sm" disabled={locked || !respec.eligible} onClick={() => setConfirmRespec(true)}>
          Respec
        </button>
      </div>

      {confirmRespec && respec.eligible && (
        <div className="banner banner-warn">
          Unlearn every talent and get {respec.refundedPoints} point{respec.refundedPoints > 1 ? 's' : ''} back.
          <StatPreview before={respec.statsBefore} after={respec.statsAfter} />
          <div className="button-row">
            <button
              type="button"
              className="btn-danger"
              disabled={locked}
              onClick={() => {
                onRespec();
                setConfirmRespec(false);
              }}
            >
              Confirm Respec
            </button>
            <button type="button" onClick={() => setConfirmRespec(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="talent-tree">
        {BRANCHES.map((branch) => (
          <div key={branch.label} className="talent-branch" role="group" aria-label={branch.label}>
            <span className="talent-branch-name">
              <PixelIcon name={branch.icon} scale={2} />
              {branch.label}
            </span>
            {branch.nodes.map((id) => {
              const node = CONTENT.skillTree[id];
              const status = learned.includes(id) ? 'learned' : isOpen(id) ? 'open' : 'locked';
              return (
                <button
                  key={id}
                  type="button"
                  className="talent-node"
                  data-status={status}
                  aria-pressed={selected === id}
                  onClick={() => setSelected(id)}
                >
                  <span className="talent-node-name">{node.name}</span>
                  {node.modifiers.map((mod) => (
                    <span key={mod.stat} className="num">
                      {modifierText(mod)}
                    </span>
                  ))}
                  <span className="talent-node-status num">
                    {status === 'learned' ? 'Learned' : `${status === 'locked' ? 'Locked · ' : ''}${node.cost} pt`}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="talent-detail" role="status">
        <strong>{def.name}</strong>
        {isLearned ? (
          <span className="num">{def.modifiers.map(modifierText).join(', ')}</span>
        ) : (
          <StatPreview before={before} after={after} />
        )}
        {blocked && <span className="reason">{blocked}</span>}
        <button
          type="button"
          className="btn-primary"
          disabled={locked || isLearned || blocked !== null}
          onClick={() => onAllocateNode(selected)}
        >
          {isLearned ? 'Learned' : `Learn for ${def.cost} pt`}
        </button>
      </div>
    </section>
  );
}
