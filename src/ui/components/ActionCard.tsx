import type { ReactNode } from 'react';
import type { ArtKind } from '../art/art';
import { ArtImage } from '../art/ArtImage';
import type { IconName } from '../pixel/icons';
import { Bar } from './Bar';

export interface ActionCardProgress {
  value: number;
  max: number;
  live: boolean;
  text: string;
}

interface ActionCardProps {
  /** DOM id of the title, used by the buttons' accessible descriptions. */
  titleId: string;
  title: string;
  art: { kind: ArtKind; id: string; icon: IconName };
  /** e.g. "4.0s · +5 XP · +10 Char XP" */
  meta: string;
  /** Charges, inputs or status chips. */
  details?: ReactNode;
  status?: ReactNode;
  active?: boolean;
  progress?: ActionCardProgress | null;
  startLabel: string;
  startAriaLabel?: string;
  disabled: boolean;
  onStart: () => void;
  onRepeat: () => void;
  queue?: { disabled: boolean; onQueue: () => void };
  reason?: string | null;
}

/** One node or recipe on a skill page: big art, numbers, and Start / Repeat / + Queue. */
export function ActionCard({
  titleId,
  title,
  art,
  meta,
  details,
  status,
  active = false,
  progress,
  startLabel,
  startAriaLabel,
  disabled,
  onStart,
  onRepeat,
  queue,
  reason,
}: ActionCardProps) {
  return (
    <article className="action-card" data-active={active} aria-labelledby={titleId}>
      <div className="action-card-art">
        <ArtImage kind={art.kind} id={art.id} fallbackIcon={art.icon} size={96} />
      </div>
      <div className="action-card-head">
        <h3 className="action-card-title" id={titleId}>
          {title}
        </h3>
        {status}
      </div>
      <div className="action-card-meta num">{meta}</div>
      {details && <div className="action-card-details">{details}</div>}
      {progress && (
        <div className="action-card-progress">
          <Bar value={progress.value} max={progress.max} live={progress.live} />
          <span className="num meta">{progress.text}</span>
        </div>
      )}
      {reason && <p className="reason">{reason}</p>}
      <div className="action-card-actions">
        <button
          type="button"
          className="btn-primary"
          aria-label={startAriaLabel}
          disabled={disabled}
          onClick={onStart}
        >
          {startLabel}
        </button>
        <button type="button" aria-describedby={titleId} disabled={disabled} onClick={onRepeat}>
          Repeat
        </button>
        {queue && (
          <button
            type="button"
            className="btn-ghost"
            aria-label={`Queue ${title}`}
            disabled={queue.disabled}
            onClick={queue.onQueue}
          >
            + Queue
          </button>
        )}
      </div>
    </article>
  );
}
