import { CONTENT } from '../../core/content';
import type { OfflineSummary } from '../../core/types';

interface OfflineSummaryBannerProps {
  summary: OfflineSummary | null;
  onDismiss: () => void;
}

export function OfflineSummaryBanner({ summary, onDismiss }: OfflineSummaryBannerProps) {
  if (!summary) return null;

  const skillEntries = Object.entries(summary.skillExp).filter(([, v]) => (v ?? 0) > 0);

  return (
    <section
      role="status"
      className={`card ${summary.clockAnomaly ? 'banner-error' : 'banner-warn'}`}
      style={{ marginBottom: '16px' }}
    >
      <div className="row-between">
        <h2>{summary.clockAnomaly ? 'Clock Anomaly Detected' : 'Offline Progress Summary'}</h2>
        <button type="button" onClick={onDismiss}>
          Dismiss
        </button>
      </div>
      {summary.clockAnomaly ? (
        <p>System clock moved backwards since last save. Offline rewards were skipped (0 gained).</p>
      ) : (
        <div>
          <p className="meta">
            Elapsed: {Math.round(summary.rawElapsedMs / 1000)}s · Eligible:{' '}
            {Math.round(summary.eligibleMs / 1000)}s · Excluded:{' '}
            {Math.round(summary.excludedMs / 1000)}s
          </p>
          <p>
            Completed Actions: <strong>{summary.completedActions}</strong> · Character EXP:{' '}
            <strong>+{summary.characterExp}</strong>
            {summary.stopReason ? ` · Stop Reason: ${summary.stopReason}` : ''}
          </p>
          {skillEntries.length > 0 && (
            <p className="meta">
              Skill EXP: {skillEntries.map(([track, xp]) => `+${xp} ${track}`).join(', ')}
            </p>
          )}
          {summary.itemsGained.length > 0 && (
            <p className="meta">
              Items Gained:{' '}
              {summary.itemsGained
                .map((i) => `+${i.quantity} ${CONTENT.items[i.itemId]?.name ?? i.itemId}`)
                .join(', ')}
            </p>
          )}
          {summary.itemsConsumed.length > 0 && (
            <p className="meta">
              Costs:{' '}
              {summary.itemsConsumed
                .map((i) => `-${i.quantity} ${CONTENT.items[i.itemId]?.name ?? i.itemId}`)
                .join(', ')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
