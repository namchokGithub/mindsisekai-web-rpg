import { P0_DEFINITIONS } from '../../core/definitions';
import { canAddItem } from '../../core/inventory';
import type { GameState } from '../../core/types';

interface MiningPanelProps {
  state: GameState;
  disabled?: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

export function MiningPanel({
  state,
  disabled = false,
  onStart,
  onPause,
  onResume,
  onStop,
}: MiningPanelProps) {
  const { activity, miningNode, inventory } = state;
  const progressPct = Math.min(
    100,
    Math.round((activity.elapsedMs / P0_DEFINITIONS.miningDurationMs) * 100)
  );
  const inventoryFull = !canAddItem(
    inventory,
    P0_DEFINITIONS.oreItemId,
    P0_DEFINITIONS.miningYieldQty
  );
  const nodeDepleted = miningNode.charges < P0_DEFINITIONS.nodeChargeCost;

  return (
    <section className="card">
      <h2>Mining — {P0_DEFINITIONS.nodeName}</h2>
      <div className="row-between">
        <span>
          Node Charges: <strong>{miningNode.charges} / {P0_DEFINITIONS.nodeMaxCharges}</strong>
        </span>
        {nodeDepleted && (
          <span>
            Respawning in: <strong>{(miningNode.respawnRemainingMs / 1000).toFixed(1)}s</strong>
          </span>
        )}
      </div>

      <div className="progress-block">
        <div className="row-between">
          <span>Status: {activity.status}</span>
          <span>
            {activity.elapsedMs} / {P0_DEFINITIONS.miningDurationMs} ms
          </span>
        </div>
        <progress value={activity.elapsedMs} max={P0_DEFINITIONS.miningDurationMs} />
        <span className="meta">{progressPct}% (Once — no auto-repeat)</span>
      </div>

      {activity.lastStopReason && (
        <p className="meta">Last stop reason: {activity.lastStopReason}</p>
      )}
      {inventoryFull && (
        <p className="banner banner-warn">Inventory is full (2 slots x 10). Mining is blocked.</p>
      )}

      <div className="button-row">
        {activity.status === 'idle' && (
          <button
            type="button"
            className="btn-primary"
            disabled={disabled || nodeDepleted || inventoryFull}
            onClick={onStart}
          >
            Start Mining
          </button>
        )}
        {activity.status === 'running' && (
          <button type="button" disabled={disabled} onClick={onPause}>
            Pause
          </button>
        )}
        {activity.status === 'paused' && (
          <button
            type="button"
            className="btn-primary"
            disabled={disabled || nodeDepleted || inventoryFull}
            onClick={onResume}
          >
            Resume
          </button>
        )}
        {activity.status !== 'idle' && (
          <button type="button" className="btn-danger" disabled={disabled} onClick={onStop}>
            Stop
          </button>
        )}
      </div>
    </section>
  );
}
