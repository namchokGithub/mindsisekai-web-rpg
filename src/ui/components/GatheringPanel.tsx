import { CONTENT, type NodeId } from '../../core/content';
import { explainStartBlock } from '../../core/requirements';
import type { GameState, RepeatMode } from '../../core/types';

interface GatheringPanelProps {
  state: GameState;
  disabled?: boolean;
  onStart: (nodeId: NodeId, repeat: RepeatMode) => void;
  onToggleRepeat: (repeat: RepeatMode) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

const NODE_IDS: readonly NodeId[] = ['starter_ore_vein', 'starter_oak_tree', 'starter_pond'];

export function GatheringPanel({
  state,
  disabled = false,
  onStart,
  onToggleRepeat,
  onPause,
  onResume,
  onStop,
}: GatheringPanelProps) {
  const { activity } = state;
  const isGathering = activity.kind === 'gather' && activity.status !== 'idle';
  const durationMs = isGathering ? activity.durationMs : 0;
  const progressPct =
    durationMs > 0 ? Math.min(100, Math.round((activity.elapsedMs / durationMs) * 100)) : 0;

  return (
    <section className="card">
      <h2>Gathering</h2>
      {NODE_IDS.map((nodeId) => {
        const def = CONTENT.nodes[nodeId];
        const node = state.nodes[nodeId];
        const blockReason = explainStartBlock(state, { kind: 'gather', nodeId });
        const startLabel =
          nodeId === 'starter_ore_vein'
            ? 'Start Mining'
            : nodeId === 'starter_oak_tree'
              ? 'Start Woodcutting'
              : 'Start Fishing';

        return (
          <div key={nodeId} className="subcard">
            <div className="row-between">
              <strong>{def.name}</strong>
              <span>
                Charges: <strong>{node.charges} / {def.maxCharges}</strong>
              </span>
            </div>
            {node.charges === 0 && (
              <p className="meta">
                Respawning in: {(node.respawnRemainingMs / 1000).toFixed(1)}s
              </p>
            )}
            <div className="button-row">
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || blockReason !== null}
                onClick={() => onStart(nodeId, 'once')}
              >
                {startLabel}
              </button>
              <button
                type="button"
                disabled={disabled || blockReason !== null}
                onClick={() => onStart(nodeId, 'repeat_until_stop')}
              >
                Repeat
              </button>
              {blockReason && <span className="meta">({blockReason})</span>}
            </div>
          </div>
        );
      })}

      {isGathering && (
        <div className="progress-block">
          <div className="row-between">
            <span>
              Active: {activity.targetId} ({activity.status})
            </span>
            <span>
              {activity.elapsedMs} / {durationMs} ms
            </span>
          </div>
          <progress value={activity.elapsedMs} max={durationMs} />
          <span className="meta">
            {progressPct}% ({activity.repeat === 'repeat_until_stop' ? `Repeat #${activity.cycleIndex + 1}` : 'Once'})
          </span>
          <div className="button-row">
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                onToggleRepeat(activity.repeat === 'once' ? 'repeat_until_stop' : 'once')
              }
            >
              {activity.repeat === 'once' ? 'Enable Repeat' : 'Switch to Once'}
            </button>
            {activity.status === 'running' && (
              <button type="button" disabled={disabled} onClick={onPause}>
                Pause
              </button>
            )}
            {activity.status === 'paused' && (
              <button type="button" className="btn-primary" disabled={disabled} onClick={onResume}>
                Resume
              </button>
            )}
            <button type="button" className="btn-danger" disabled={disabled} onClick={onStop}>
              Stop
            </button>
          </div>
        </div>
      )}

      {activity.lastStopReason && (
        <p className="meta">Last stop reason: {activity.lastStopReason}</p>
      )}
    </section>
  );
}
