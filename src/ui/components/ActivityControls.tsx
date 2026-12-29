import type { GameState, RepeatMode } from '../../core/types';

export interface ActivityControlHandlers {
  onToggleRepeat: (repeat: RepeatMode) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

/** Repeat / Pause / Stop for the current activity: on the Stage of its own page, in the Now bar elsewhere. */
export function ActivityControls({
  state,
  disabled = false,
  onToggleRepeat,
  onPause,
  onResume,
  onStop,
}: ActivityControlHandlers & { state: GameState; disabled?: boolean }) {
  const { activity } = state;
  const repeating = activity.repeat === 'repeat_until_stop';
  return (
    <div className="now-actions">
      <button
        type="button"
        className="btn-toggle"
        data-on={repeating}
        disabled={disabled}
        onClick={() => onToggleRepeat(repeating ? 'once' : 'repeat_until_stop')}
      >
        {repeating ? 'Repeat on' : 'Repeat off'}
      </button>
      {activity.status === 'running' ? (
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
  );
}
