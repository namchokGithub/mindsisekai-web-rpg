import { isWaitingForRespawn } from '../../core/activity';
import { CONTENT, RULES, type NodeId } from '../../core/content';
import type { GameState, RepeatMode } from '../../core/types';
import { liveSeconds, reasonText, targetText } from '../labels';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { Bar } from './Bar';

interface NowBarProps {
  state: GameState;
  disabled?: boolean;
  onToggleRepeat: (repeat: RepeatMode) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onStartGather?: (nodeId: NodeId) => void;
  onViewFight: () => void;
}

const KIND_VERB: Record<string, string> = {
  gather: 'Gathering',
  craft: 'Crafting',
  harvest: 'Harvesting',
};

/** The single place that shows and controls the current activity, on every tab. */
export function NowBar({
  state,
  disabled = false,
  onToggleRepeat,
  onPause,
  onResume,
  onStop,
  onStartGather,
  onViewFight,
}: NowBarProps) {
  const { activity, encounter, queue } = state;
  const activityRunning = activity.status === 'running';
  const respawning = Object.values(state.nodes).some((n) => n.charges === 0 && n.respawnRemainingMs > 0);
  // Display-only interpolation between 1s commits; committed state and logs are unchanged.
  const sinceCommit = useSinceCommit(state, activityRunning || respawning);
  const queued = queue.entries.length;
  const queueChip =
    queued > 0 ? (
      <span className="chip">
        Queue {queued}/{RULES.queueMaxEntries}
      </span>
    ) : null;

  if (activity.status !== 'idle' && activity.kind) {
    const running = activityRunning;
    // Repeat gathering on a depleted node waits for the respawn and makes no progress meanwhile.
    const waiting = isWaitingForRespawn(state);
    const waitNode = waiting ? state.nodes[activity.targetId as NodeId] : undefined;
    const liveElapsed =
      running && !waiting
        ? Math.min(activity.durationMs, activity.elapsedMs + sinceCommit)
        : activity.elapsedMs;
    const mode =
      activity.repeat === 'repeat_until_stop' ? `Repeat · cycle ${activity.cycleIndex + 1}` : 'Once';
    return (
      <section className="now-bar" data-state={activity.status} aria-label="Current activity">
        <div>
          <div className="now-head">
            <span className="now-label">{KIND_VERB[activity.kind] ?? 'Activity'}</span>
            <span className="now-title">{targetText(activity.kind, activity.targetId)}</span>
            <span className={`chip${running && !waiting ? ' chip-active' : ' chip-gold'}`}>
              {waiting ? 'Waiting' : running ? 'Running' : 'Paused'}
            </span>
            <span className="chip">{mode}</span>
            {queueChip}
          </div>
          <div className="now-progress">
            <Bar
              value={liveElapsed}
              max={activity.durationMs}
              size="lg"
              label="Activity progress"
              live={running && !waiting}
            />
            <span className="num meta">
              {waitNode
                ? `Node respawns in ${liveSeconds(waitNode.respawnRemainingMs - sinceCommit)}`
                : `${liveSeconds(liveElapsed, 'elapsed')} / ${liveSeconds(activity.durationMs, 'elapsed')}`}
            </span>
          </div>
          {!running && activity.lastStopReason && (
            <p className="meta" style={{ margin: '4px 0 0' }}>
              {reasonText(activity.lastStopReason)}
            </p>
          )}
        </div>
        <div className="now-actions">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onToggleRepeat(activity.repeat === 'once' ? 'repeat_until_stop' : 'once')}
          >
            {activity.repeat === 'once' ? 'Enable Repeat' : 'Switch to Once'}
          </button>
          {running ? (
            <button type="button" disabled={disabled} onClick={onPause}>
              Pause
            </button>
          ) : (
            <button type="button" className="btn-primary" disabled={disabled} onClick={onResume}>
              Resume
            </button>
          )}
          <button type="button" className="btn-danger" disabled={disabled} onClick={onStop}>
            Stop
          </button>
        </div>
      </section>
    );
  }

  if (encounter) {
    const enemy = CONTENT.enemies[encounter.enemyId];
    return (
      <section className="now-bar" data-state={encounter.status} aria-label="Current activity">
        <div>
          <div className="now-head">
            <span className="now-label">Fighting</span>
            <span className="now-title">{enemy?.name ?? encounter.enemyId}</span>
            <span className={`chip${encounter.status === 'running' ? ' chip-active' : ' chip-gold'}`}>
              {encounter.status === 'running' ? 'Running' : 'Paused'}
            </span>
            {queueChip}
          </div>
          <div className="now-progress">
            <Bar value={encounter.enemyHp} max={enemy?.maxHp ?? 1} tone="hp" size="lg" label="Enemy health" />
            <span className="num meta">
              {encounter.enemyHp}/{enemy?.maxHp ?? '?'} HP
            </span>
          </div>
        </div>
        <div className="now-actions">
          <button type="button" className="btn-primary" onClick={onViewFight}>
            View fight
          </button>
        </div>
      </section>
    );
  }

  const nodeIds = Object.keys(state.nodes) as NodeId[];
  const depleted = nodeIds.filter((id) => state.nodes[id].charges === 0);
  const available = nodeIds.filter((id) => state.nodes[id].charges > 0);

  return (
    <section className="now-bar" data-state="idle" aria-label="Current activity">
      <div>
        <div className="now-head">
          <span className="now-label">Idle</span>
          <span className="now-title">Pick an activity</span>
          {queueChip}
        </div>
        {activity.lastStopReason && (
          <p className="meta" style={{ margin: '4px 0 0' }}>
            Last activity: {reasonText(activity.lastStopReason)}
          </p>
        )}
        {depleted.length > 0 && (
          <div className="row-sub">
            {depleted.map((id) => (
              <span key={id} className="chip chip-missing">
                {CONTENT.nodes[id].name} back in {liveSeconds(state.nodes[id].respawnRemainingMs - sinceCommit)}
              </span>
            ))}
          </div>
        )}
      </div>
      {depleted.length > 0 && onStartGather && available.length > 0 && (
        <div className="now-actions">
          {available.map((id) => (
            <button
              key={id}
              type="button"
              className="btn-sm"
              disabled={disabled || state.pendingLoot !== null}
              onClick={() => onStartGather(id)}
            >
              Gather at {CONTENT.nodes[id].name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
