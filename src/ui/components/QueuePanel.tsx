import { RULES, type NodeId, type RecipeId } from '../../core/content';
import type { ActivityKind, GameState, RepeatMode } from '../../core/types';

interface QueuePanelProps {
  state: GameState;
  disabled?: boolean;
  onEnqueue: (kind: ActivityKind, targetId: NodeId | RecipeId, repeat: RepeatMode) => void;
  onRemove: (entryId: string) => void;
  onSkipHead: () => void;
  onResumeQueue: () => void;
  onToggleOfflineQueue: (allowed: boolean) => void;
}

export function QueuePanel({
  state,
  disabled = false,
  onEnqueue,
  onRemove,
  onSkipHead,
  onResumeQueue,
  onToggleOfflineQueue,
}: QueuePanelProps) {
  const { queue } = state;
  const isFull = queue.entries.length >= RULES.queueMaxEntries;

  return (
    <section className="card">
      <div className="row-between">
        <h2>
          Activity Queue ({queue.entries.length} / {RULES.queueMaxEntries})
        </h2>
        <label className="meta">
          <input
            type="checkbox"
            checked={queue.offlineAllowed}
            disabled={disabled}
            onChange={(e) => onToggleOfflineQueue(e.target.checked)}
          />{' '}
          Allow Offline
        </label>
      </div>

      {queue.blockedReason && (
        <div role="status" className="banner banner-warn">
          Queue head blocked: <strong>{queue.blockedReason}</strong>
          <div className="button-row">
            <button type="button" disabled={disabled} onClick={onResumeQueue}>
              Resume Queue
            </button>
            <button type="button" className="btn-danger" disabled={disabled} onClick={onSkipHead}>
              Skip Head
            </button>
          </div>
        </div>
      )}

      {queue.entries.length === 0 ? (
        <p className="meta">Queue is empty.</p>
      ) : (
        <ol className="event-log">
          {queue.entries.map((entry) => (
            <li key={entry.entryId} className="row-between">
              <span>
                {entry.kind}: {entry.targetId} ({entry.repeat})
              </span>
              <button type="button" disabled={disabled} onClick={() => onRemove(entry.entryId)}>
                Remove
              </button>
            </li>
          ))}
        </ol>
      )}

      <div className="button-row">
        <button
          type="button"
          disabled={disabled || isFull}
          onClick={() => onEnqueue('gather', 'starter_ore_vein', 'repeat_until_stop')}
        >
          + Queue Mining
        </button>
        <button
          type="button"
          disabled={disabled || isFull}
          onClick={() => onEnqueue('gather', 'starter_oak_tree', 'repeat_until_stop')}
        >
          + Queue Woodcutting
        </button>
        <button
          type="button"
          disabled={disabled || isFull}
          onClick={() => onEnqueue('craft', 'smelt_iron_ingot', 'repeat_until_stop')}
        >
          + Queue Smelt
        </button>
      </div>
    </section>
  );
}
