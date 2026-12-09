import { RULES, type NodeId, type RecipeId } from '../../core/content';
import type { GameState, RepeatMode } from '../../core/types';
import { reasonText, targetText } from '../labels';

interface QueuePanelProps {
  state: GameState;
  disabled?: boolean;
  onEnqueue: (kind: 'gather' | 'craft', targetId: NodeId | RecipeId, repeat: RepeatMode) => void;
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
  const head = queue.entries[0];

  return (
    <section className="card">
      <div className="card-head">
        <h2>
          Queue{' '}
          <span className="num meta">
            {queue.entries.length}/{RULES.queueMaxEntries}
          </span>
        </h2>
        <label className="meta">
          <input
            type="checkbox"
            checked={queue.offlineAllowed}
            disabled={disabled}
            onChange={(e) => onToggleOfflineQueue(e.target.checked)}
          />{' '}
          Queue may run offline
        </label>
      </div>
      <p className="meta" style={{ margin: 0 }}>
        Queued steps start automatically, one after another, when nothing else is running.
      </p>

      {queue.blockedReason && (
        <div role="status" className="banner banner-warn">
          <strong>Queue paused:</strong> {reasonText(queue.blockedReason)}
          {head ? ` (${targetText(head.kind, head.targetId)})` : ''}
          <div className="button-row">
            <button type="button" className="btn-primary btn-sm" disabled={disabled} onClick={onResumeQueue}>
              Retry
            </button>
            <button type="button" className="btn-sm" disabled={disabled} onClick={onSkipHead}>
              Skip Step
            </button>
          </div>
        </div>
      )}

      {queue.entries.length > 0 && (
        <ol className="queue-list" style={{ marginTop: 'var(--space-3)' }}>
          {queue.entries.map((entry, index) => {
            const name = targetText(entry.kind, entry.targetId);
            return (
              <li key={entry.entryId}>
                <span>
                  <span className="num meta">{index + 1}.</span> {name}{' '}
                  <span className="chip">{entry.repeat === 'once' ? 'Once' : 'Repeat'}</span>
                </span>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  aria-label={`Remove ${name} from queue`}
                  disabled={disabled}
                  onClick={() => onRemove(entry.entryId)}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <div className="button-row">
        <button
          type="button"
          className="btn-sm"
          disabled={disabled || isFull}
          onClick={() => onEnqueue('gather', 'starter_ore_vein', 'repeat_until_stop')}
        >
          + Queue Mining
        </button>
        <button
          type="button"
          className="btn-sm"
          disabled={disabled || isFull}
          onClick={() => onEnqueue('gather', 'starter_oak_tree', 'repeat_until_stop')}
        >
          + Queue Woodcutting
        </button>
        <button
          type="button"
          className="btn-sm"
          disabled={disabled || isFull}
          onClick={() => onEnqueue('craft', 'smelt_iron_ingot', 'repeat_until_stop')}
        >
          + Queue Smelt
        </button>
      </div>
    </section>
  );
}
