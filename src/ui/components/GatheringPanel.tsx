import { CONTENT, type NodeId } from '../../core/content';
import { explainStartBlock } from '../../core/requirements';
import type { GameState, RepeatMode } from '../../core/types';
import { liveSeconds, reasonText, skillText } from '../labels';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { nodeIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface GatheringPanelProps {
  state: GameState;
  disabled?: boolean;
  onStart: (nodeId: NodeId, repeat: RepeatMode) => void;
  /** Show only this skill's nodes (skill pages); omit for all. */
  skill?: 'mining' | 'woodcutting' | 'fishing';
}

const NODE_IDS: readonly NodeId[] = ['starter_ore_vein', 'starter_oak_tree', 'starter_pond'];

const START_LABEL: Record<string, string> = {
  starter_ore_vein: 'Start Mining',
  starter_oak_tree: 'Start Woodcutting',
  starter_pond: 'Start Fishing',
};

export function GatheringPanel({ state, disabled = false, onStart, skill }: GatheringPanelProps) {
  const { activity } = state;
  const nodeIds = skill ? NODE_IDS.filter((id) => CONTENT.nodes[id].skill === skill) : NODE_IDS;
  const respawning = nodeIds.some((id) => state.nodes[id].charges === 0 && state.nodes[id].respawnRemainingMs > 0);
  // Display-only interpolation between 1s commits; committed state and logs are unchanged.
  const sinceCommit = useSinceCommit(state, respawning);

  return (
    <section className="card">
      <div className="card-head">
        <h2>{skill ? skillText(skill) : 'Gathering'}</h2>
        <span className="meta">Repeat keeps going until you stop it</span>
      </div>
      <div className="list">
        {nodeIds.map((nodeId) => {
          const def = CONTENT.nodes[nodeId];
          const node = state.nodes[nodeId];
          const blockReason = explainStartBlock(state, { kind: 'gather', nodeId });
          const isActive =
            activity.kind === 'gather' && activity.status !== 'idle' && activity.targetId === nodeId;
          const startDisabled = disabled || blockReason !== null;

          return (
            <div key={nodeId} className="row has-icon" data-active={isActive}>
              <PixelIcon name={nodeIcon(nodeId) ?? 'ore_vein'} scale={3} />
              <div>
                <div className="row-title" id={`node-${nodeId}`}>
                  {def.name}
                </div>
                <div className="row-sub">
                  <span className="chip">{skillText(def.skill)}</span>
                  <span className="pips" aria-hidden="true">
                    {Array.from({ length: def.maxCharges }, (_, i) => (
                      <span key={i} className="pip" data-full={i < node.charges} />
                    ))}
                  </span>
                  <span className="num">
                    {node.charges} / {def.maxCharges}
                  </span>
                  {node.charges === 0 && (
                    <span>Respawns in {liveSeconds(node.respawnRemainingMs - sinceCommit)}</span>
                  )}
                  {isActive && <span className="chip chip-active">Active</span>}
                </div>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={startDisabled}
                  onClick={() => onStart(nodeId, 'once')}
                >
                  {START_LABEL[nodeId]}
                </button>
                <button
                  type="button"
                  aria-describedby={`node-${nodeId}`}
                  disabled={startDisabled}
                  onClick={() => onStart(nodeId, 'repeat_until_stop')}
                >
                  Repeat
                </button>
              </div>
              {blockReason && blockReason !== 'busy' && (
                <p className="reason">{reasonText(blockReason)}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
